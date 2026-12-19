use anyhow::Result;
use chrono::{DateTime, Duration, Timelike, Utc};
use polars::prelude::*;
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;

use crate::models::{
    DemandForecast, ForecastEvaluation, ForecastResponse, HistoricalVsPredictedPoint,
};

#[derive(Debug, Clone)]
struct ObsPoint {
    ts: DateTime<Utc>,
    val: f64,
}

/// Runs demand forecasting using Polars rolling-average baseline and Ridge linear regression
/// with cyclic diurnal harmonics + autoregressive lag features, evaluated on withheld observations.
pub async fn run_demand_forecasting(pool: &SqlitePool) -> Result<ForecastResponse> {
    let zones_rows = sqlx::query("SELECT id, name FROM zones ORDER BY id ASC")
        .fetch_all(pool)
        .await?;

    let mut zone_list: Vec<(String, String)> = Vec::with_capacity(zones_rows.len());
    for r in zones_rows {
        zone_list.push((r.get("id"), r.get("name")));
    }

    let readings_rows = sqlx::query(
        r#"
        SELECT s.zone_id, fr.flow_rate, fr.timestamp
        FROM flow_readings fr
        JOIN sensors s ON s.id = fr.sensor_id
        WHERE s.sensor_type = 'zone_consumption'
        ORDER BY fr.timestamp ASC, fr.id ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut by_zone: HashMap<String, Vec<ObsPoint>> = HashMap::new();
    for r in readings_rows {
        let zid: String = r.get("zone_id");
        let val: f64 = r.get("flow_rate");
        let ts_str: String = r.get("timestamp");
        if let Ok(dt) = DateTime::parse_from_rfc3339(&ts_str) {
            by_zone.entry(zid).or_default().push(ObsPoint {
                ts: dt.with_timezone(&Utc),
                val,
            });
        }
    }

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM demand_forecasts")
        .execute(&mut *tx)
        .await?;

    let mut all_forecasts: Vec<DemandForecast> = Vec::new();
    let mut evaluations: Vec<ForecastEvaluation> = Vec::new();
    let mut historical_comparison: Vec<HistoricalVsPredictedPoint> = Vec::new();

    let model_version = "ridge-harmonic-ar1-v1.0".to_string();

    for (zid, zname) in &zone_list {
        let obs = by_zone.get(zid).cloned().unwrap_or_default();
        if obs.len() < 16 {
            continue;
        }

        // Compute Polars rolling moving average across historical values
        let raw_vals: Vec<f64> = obs.iter().map(|o| o.val).collect();
        let ma_series = compute_polars_moving_average(&raw_vals, 6);

        // Train/holdout split: withhold last 12 synthetic observations for evaluation
        let holdout = 12usize.min(obs.len() / 4).max(4);
        let split_idx = obs.len() - holdout;

        let weights = fit_ridge_regression(&obs[..split_idx], &ma_series[..split_idx], 0.5);

        // Evaluate both models on withheld holdout observations
        let mut reg_abs_err = Vec::with_capacity(holdout);
        let mut reg_sq_err = Vec::with_capacity(holdout);
        let mut reg_pct_err = Vec::with_capacity(holdout);
        let mut ma_abs_err = Vec::with_capacity(holdout);
        let mut ma_sq_err = Vec::with_capacity(holdout);
        let mut ma_pct_err = Vec::with_capacity(holdout);

        for i in split_idx..obs.len() {
            let lag1 = obs[i - 1].val;
            let ma_prev = ma_series[i - 1];
            let pred_reg = predict_point(&weights, obs[i].ts, lag1, ma_prev).max(10.0);
            let pred_ma = ma_prev.max(10.0);
            let actual = obs[i].val.max(1.0);

            reg_abs_err.push((pred_reg - actual).abs());
            reg_sq_err.push((pred_reg - actual).powi(2));
            reg_pct_err.push(((pred_reg - actual).abs() / actual) * 100.0);

            ma_abs_err.push((pred_ma - actual).abs());
            ma_sq_err.push((pred_ma - actual).powi(2));
            ma_pct_err.push(((pred_ma - actual).abs() / actual) * 100.0);
        }

        // Capture last 24 historical points for visual observed vs estimated comparison
        let hist_start = obs.len().saturating_sub(24);
        for i in hist_start..obs.len() {
            let lag1 = if i > 0 { obs[i - 1].val } else { obs[i].val };
            let ma_prev = if i > 0 { ma_series[i - 1] } else { ma_series[i] };
            let pred_reg = predict_point(&weights, obs[i].ts, lag1, ma_prev).max(10.0);
            historical_comparison.push(HistoricalVsPredictedPoint {
                zone_id: zid.clone(),
                timestamp: obs[i].ts.to_rfc3339(),
                observed_measured: Some(round2(obs[i].val)),
                moving_average_estimate: round2(ma_prev),
                regression_estimate: round2(pred_reg),
                is_forecast: false,
            });
        }

        let reg_mae = mean_slice(&reg_abs_err);
        let reg_rmse = mean_slice(&reg_sq_err).sqrt();
        let reg_mape = mean_slice(&reg_pct_err);

        evaluations.push(ForecastEvaluation {
            zone_id: zid.clone(),
            zone_name: zname.clone(),
            regression_mae: round2(reg_mae),
            regression_rmse: round2(reg_rmse),
            regression_mape: round2(reg_mape),
            moving_avg_mae: round2(mean_slice(&ma_abs_err)),
            moving_avg_rmse: round2(mean_slice(&ma_sq_err).sqrt()),
            moving_avg_mape: round2(mean_slice(&ma_pct_err)),
            holdout_points: holdout,
            model_version: model_version.clone(),
        });

        // Refit on all available historical observations before generating forward horizons
        let full_weights = fit_ridge_regression(&obs, &ma_series, 0.5);

        let last_ts = obs.last().unwrap().ts;
        let mut rolling_buf: Vec<f64> = raw_vals.iter().rev().take(6).copied().collect();
        rolling_buf.reverse();
        let mut prev_val = *raw_vals.last().unwrap();

        // Generate 24 hourly forecasts
        for h in 1..=24 {
            let f_ts = last_ts + Duration::hours(h);
            let ma_val = rolling_buf.iter().sum::<f64>() / (rolling_buf.len().max(1) as f64);
            let pred = predict_point(&full_weights, f_ts, prev_val, ma_val).max(15.0);
            let ci_half = (1.64 * reg_rmse).max(pred * 0.06);
            let lower = (pred - ci_half).max(5.0);
            let upper = pred + ci_half;

            let res = sqlx::query(
                r#"
                INSERT INTO demand_forecasts (
                    zone_id, predicted_demand, baseline_ma_demand, lower_bound, upper_bound,
                    horizon_type, forecast_timestamp, model_version, is_simulated
                ) VALUES (?1, ?2, ?3, ?4, ?5, 'hourly', ?6, ?7, 1)
                "#,
            )
            .bind(zid)
            .bind(round2(pred))
            .bind(round2(ma_val))
            .bind(round2(lower))
            .bind(round2(upper))
            .bind(f_ts.to_rfc3339())
            .bind(&model_version)
            .execute(&mut *tx)
            .await?;

            all_forecasts.push(DemandForecast {
                id: res.last_insert_rowid(),
                zone_id: zid.clone(),
                zone_name: Some(zname.clone()),
                predicted_demand: round2(pred),
                baseline_ma_demand: round2(ma_val),
                lower_bound: round2(lower),
                upper_bound: round2(upper),
                horizon_type: "hourly".to_string(),
                forecast_timestamp: f_ts.to_rfc3339(),
                model_version: model_version.clone(),
                is_simulated: true,
            });

            if h <= 12 {
                historical_comparison.push(HistoricalVsPredictedPoint {
                    zone_id: zid.clone(),
                    timestamp: f_ts.to_rfc3339(),
                    observed_measured: None,
                    moving_average_estimate: round2(ma_val),
                    regression_estimate: round2(pred),
                    is_forecast: true,
                });
            }

            prev_val = pred;
            if rolling_buf.len() >= 6 {
                rolling_buf.remove(0);
            }
            rolling_buf.push(pred);
        }

        // Generate 7 daily forecast summary points (average m3/hr across 24h of each day)
        for d in 1..=7 {
            let day_start = last_ts + Duration::days(d);
            let mut sum_reg = 0.0;
            let mut sum_ma = 0.0;
            let mut day_prev = prev_val;
            let day_ma_anchor = rolling_buf.iter().sum::<f64>() / (rolling_buf.len().max(1) as f64);

            for hr in 0..24 {
                let ts_hr = day_start + Duration::hours(hr);
                let p = predict_point(&full_weights, ts_hr, day_prev, day_ma_anchor).max(15.0);
                sum_reg += p;
                sum_ma += day_ma_anchor;
                day_prev = p;
            }
            let daily_avg_reg = sum_reg / 24.0;
            let daily_avg_ma = sum_ma / 24.0;
            let ci_half = (1.64 * reg_rmse).max(daily_avg_reg * 0.07);

            let res = sqlx::query(
                r#"
                INSERT INTO demand_forecasts (
                    zone_id, predicted_demand, baseline_ma_demand, lower_bound, upper_bound,
                    horizon_type, forecast_timestamp, model_version, is_simulated
                ) VALUES (?1, ?2, ?3, ?4, ?5, 'daily', ?6, ?7, 1)
                "#,
            )
            .bind(zid)
            .bind(round2(daily_avg_reg))
            .bind(round2(daily_avg_ma))
            .bind(round2((daily_avg_reg - ci_half).max(5.0)))
            .bind(round2(daily_avg_reg + ci_half))
            .bind(day_start.to_rfc3339())
            .bind(&model_version)
            .execute(&mut *tx)
            .await?;

            all_forecasts.push(DemandForecast {
                id: res.last_insert_rowid(),
                zone_id: zid.clone(),
                zone_name: Some(zname.clone()),
                predicted_demand: round2(daily_avg_reg),
                baseline_ma_demand: round2(daily_avg_ma),
                lower_bound: round2((daily_avg_reg - ci_half).max(5.0)),
                upper_bound: round2(daily_avg_reg + ci_half),
                horizon_type: "daily".to_string(),
                forecast_timestamp: day_start.to_rfc3339(),
                model_version: model_version.clone(),
                is_simulated: true,
            });
        }
    }

    tx.commit().await?;

    Ok(ForecastResponse {
        is_synthetic: true,
        note: "Predictions are statistical estimates from synthetic historical telemetry (distinguished from measured sensor values).".to_string(),
        forecasts: all_forecasts,
        evaluations,
        historical_comparison,
    })
}

/// Computes moving average baseline using Polars DataFrame & rolling mean window
pub fn compute_polars_moving_average(values: &[f64], window: usize) -> Vec<f64> {
    if values.is_empty() {
        return Vec::new();
    }
    let s = Series::new("demand".into(), values);
    let opts = RollingOptionsFixedWindow {
        window_size: window.max(1),
        min_periods: 1,
        weights: None,
        center: false,
        fn_params: None,
    };
    if let Ok(rolled) = s.rolling_map(
        &|win: &Series| {
            let m = win.f64()?.mean();
            Ok(Series::new("m".into(), &[m]))
        },
        opts,
    ) {
        if let Ok(ca) = rolled.f64() {
            return ca
                .iter()
                .enumerate()
                .map(|(i, v)| v.unwrap_or(values[i]))
                .collect();
        }
    }
    values.to_vec()
}

fn feature_vector(ts: DateTime<Utc>, lag1: f64, ma: f64) -> [f64; 7] {
    let ist = ts + Duration::minutes(330);
    let hour = ist.hour() as f64 + (ist.minute() as f64) / 60.0;
    let angle = 2.0 * std::f64::consts::PI * hour / 24.0;
    [
        1.0,
        angle.sin(),
        angle.cos(),
        (2.0 * angle).sin(),
        (2.0 * angle).cos(),
        lag1,
        ma,
    ]
}

fn fit_ridge_regression(obs: &[ObsPoint], ma: &[f64], lambda: f64) -> [f64; 7] {
    const P: usize = 7;
    let mut xtx = [[0.0_f64; P]; P];
    let mut xty = [0.0_f64; P];

    for i in 1..obs.len() {
        let x = feature_vector(obs[i].ts, obs[i - 1].val, ma[i - 1]);
        let y = obs[i].val;
        for r in 0..P {
            xty[r] += x[r] * y;
            for c in 0..P {
                xtx[r][c] += x[r] * x[c];
            }
        }
    }

    for d in 1..P {
        xtx[d][d] += lambda;
    }

    solve_linear_system_7(&mut xtx, &mut xty).unwrap_or([0.0, 0.0, 0.0, 0.0, 0.0, 0.5, 0.5])
}

fn predict_point(w: &[f64; 7], ts: DateTime<Utc>, lag1: f64, ma: f64) -> f64 {
    let x = feature_vector(ts, lag1, ma);
    w.iter().zip(x.iter()).map(|(wi, xi)| wi * xi).sum()
}

fn solve_linear_system_7(a: &mut [[f64; 7]; 7], b: &mut [f64; 7]) -> Option<[f64; 7]> {
    const N: usize = 7;
    for i in 0..N {
        let mut max_row = i;
        for k in (i + 1)..N {
            if a[k][i].abs() > a[max_row][i].abs() {
                max_row = k;
            }
        }
        a.swap(i, max_row);
        b.swap(i, max_row);

        let pivot = a[i][i];
        if pivot.abs() < 1e-10 {
            return None;
        }
        for j in i..N {
            a[i][j] /= pivot;
        }
        b[i] /= pivot;

        for k in 0..N {
            if k != i {
                let factor = a[k][i];
                for j in i..N {
                    a[k][j] -= factor * a[i][j];
                }
                b[k] -= factor * b[i];
            }
        }
    }
    Some(*b)
}

fn mean_slice(vals: &[f64]) -> f64 {
    if vals.is_empty() {
        0.0
    } else {
        vals.iter().sum::<f64>() / (vals.len() as f64)
    }
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn polars_moving_average_computes_expected_values() {
        let ma = compute_polars_moving_average(&[10.0, 20.0, 30.0, 40.0], 2);
        assert_eq!(ma.len(), 4);
        assert!((ma[0] - 10.0).abs() < 1e-6);
        assert!((ma[1] - 15.0).abs() < 1e-6);
        assert!((ma[2] - 25.0).abs() < 1e-6);
        assert!((ma[3] - 35.0).abs() < 1e-6);
    }
}
