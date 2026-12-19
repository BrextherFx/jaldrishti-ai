use anyhow::Result;
use chrono::Utc;
use polars::prelude::*;
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;

use crate::models::Anomaly;

#[derive(Debug, Clone)]
pub struct DetectedAnomalyCandidate {
    pub zone_id: String,
    pub sensor_id: Option<String>,
    pub anomaly_type: String,
    pub severity: String,
    pub score: f64,
    pub description: String,
}

/// Evaluates recent telemetry per zone using:
/// 1) Statistical Z-score threshold vs trailing window
/// 2) Rolling average deviation (computed via Polars Series/DataFrame)
/// 3) Distribution mass-balance residual (outlet_flow vs zone_consumption)
/// 4) Multivariate composite isolation-style anomaly score
pub async fn run_anomaly_detection(pool: &SqlitePool) -> Result<Vec<Anomaly>> {
    let zones_rows = sqlx::query("SELECT id, name FROM zones ORDER BY id ASC")
        .fetch_all(pool)
        .await?;

    let mut zone_names: HashMap<String, String> = HashMap::new();
    for r in zones_rows {
        zone_names.insert(r.get("id"), r.get("name"));
    }

    let readings_rows = sqlx::query(
        r#"
        SELECT s.zone_id, s.id AS sensor_id, s.sensor_type, fr.flow_rate, fr.timestamp
        FROM flow_readings fr
        JOIN sensors s ON s.id = fr.sensor_id
        ORDER BY fr.timestamp ASC, fr.id ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    // Group series by (zone_id, sensor_type)
    let mut series_map: HashMap<(String, String), (String, Vec<f64>)> = HashMap::new();
    for r in readings_rows {
        let zid: String = r.get("zone_id");
        let sid: String = r.get("sensor_id");
        let stype: String = r.get("sensor_type");
        let val: f64 = r.get("flow_rate");
        series_map
            .entry((zid, stype))
            .or_insert_with(|| (sid, Vec::new()))
            .1
            .push(val);
    }

    let mut candidates: Vec<DetectedAnomalyCandidate> = Vec::new();

    for (zid, zname) in &zone_names {
        let outlet_entry = series_map.get(&(zid.clone(), "outlet_flow".to_string()));
        let cons_entry = series_map.get(&(zid.clone(), "zone_consumption".to_string()));
        let tank_entry = series_map.get(&(zid.clone(), "tank_level".to_string()));

        // 1) Mass-balance residual: outlet vs downstream consumption
        if let (Some((out_sid, out_vals)), Some((_, cons_vals))) = (outlet_entry, cons_entry) {
            if let (Some(&latest_out), Some(&latest_cons)) = (out_vals.last(), cons_vals.last()) {
                let loss_ratio = if latest_out > 1.0 {
                    (latest_out - latest_cons) / latest_out
                } else {
                    0.0
                };

                // Polars Series rolling baseline stats on outlet_flow
                let (mean_out, std_out, z_out) = compute_polars_zscore(out_vals);

                // Multivariate isolation-style composite score [0..1+]
                let tank_drop = tank_entry
                    .and_then(|(_, tv)| {
                        if tv.len() >= 2 {
                            Some((tv[tv.len() - 2] - tv[tv.len() - 1]).max(0.0))
                        } else {
                            None
                        }
                    })
                    .unwrap_or(0.0);

                let isolation_score =
                    0.45 * (z_out.abs() / 3.0) + 0.45 * (loss_ratio / 0.25) + 0.10 * (tank_drop / 8.0);

                if loss_ratio > 0.14 {
                    let severity = if loss_ratio > 0.30 {
                        "critical"
                    } else if loss_ratio > 0.21 {
                        "high"
                    } else {
                        "medium"
                    };

                    candidates.push(DetectedAnomalyCandidate {
                        zone_id: zid.clone(),
                        sensor_id: Some(out_sid.clone()),
                        anomaly_type: "distribution_divergence".to_string(),
                        severity: severity.to_string(),
                        score: (loss_ratio * 10.0 * 100.0).round() / 100.0,
                        description: format!(
                            "Synthetic investigation alert for {}: Outlet flow ({:.1} m3/hr) exceeds downstream zone meter ({:.1} m3/hr) by {:.1}% (rolling baseline {:.1} m3/hr, std {:.1}). Inspect distribution segment; indicator only, not proof of a physical leak.",
                            zname, latest_out, latest_cons, loss_ratio * 100.0, mean_out, std_out
                        ),
                    });
                } else if z_out.abs() >= 2.4 || isolation_score >= 0.88 {
                    let severity = if z_out.abs() >= 3.2 { "high" } else { "medium" };
                    candidates.push(DetectedAnomalyCandidate {
                        zone_id: zid.clone(),
                        sensor_id: Some(out_sid.clone()),
                        anomaly_type: "rolling_flow_deviation".to_string(),
                        severity: severity.to_string(),
                        score: (z_out.abs() * 100.0).round() / 100.0,
                        description: format!(
                            "Synthetic statistical anomaly in {}: Observed outlet flow ({:.1} m3/hr) deviates by {:.2} sigma from trailing mean ({:.1} m3/hr). Composite isolation index {:.2}. Investigation recommended.",
                            zname, latest_out, z_out, mean_out, isolation_score
                        ),
                    });
                }
            }
        }

        // 2) Low tank reserve threshold check
        if let Some((tank_sid, tank_vals)) = tank_entry {
            if let Some(&level) = tank_vals.last() {
                if level < 30.0 {
                    let severity = if level < 20.0 { "critical" } else { "high" };
                    candidates.push(DetectedAnomalyCandidate {
                        zone_id: zid.clone(),
                        sensor_id: Some(tank_sid.clone()),
                        anomaly_type: "low_tank_reserve".to_string(),
                        severity: severity.to_string(),
                        score: ((35.0 - level).max(1.0) * 10.0).round() / 100.0,
                        description: format!(
                            "Synthetic low storage reserve in {}: Tank level at {:.1}% (below 30% operational threshold). Review inlet pumping and allocation balance.",
                            zname, level
                        ),
                    });
                }
            }
        }
    }

    let now = Utc::now().to_rfc3339();
    let mut inserted = Vec::new();

    for c in candidates {
        // Avoid duplicating an open/investigating alert of same zone + type
        let existing: Option<i64> = sqlx::query_scalar(
            r#"
            SELECT id FROM anomalies
            WHERE zone_id = ?1 AND anomaly_type = ?2 AND status IN ('open', 'investigating')
            ORDER BY id DESC LIMIT 1
            "#,
        )
        .bind(&c.zone_id)
        .bind(&c.anomaly_type)
        .fetch_optional(pool)
        .await?;

        if let Some(existing_id) = existing {
            sqlx::query(
                "UPDATE anomalies SET severity = ?1, score = ?2, description = ?3, detected_at = ?4 WHERE id = ?5",
            )
            .bind(&c.severity)
            .bind(c.score)
            .bind(&c.description)
            .bind(&now)
            .bind(existing_id)
            .execute(pool)
            .await?;
        } else {
            let res = sqlx::query(
                r#"
                INSERT INTO anomalies (zone_id, sensor_id, anomaly_type, severity, score, description, detected_at, status)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'open')
                "#,
            )
            .bind(&c.zone_id)
            .bind(&c.sensor_id)
            .bind(&c.anomaly_type)
            .bind(&c.severity)
            .bind(c.score)
            .bind(&c.description)
            .bind(&now)
            .execute(pool)
            .await?;

            inserted.push(Anomaly {
                id: res.last_insert_rowid(),
                zone_id: c.zone_id.clone(),
                zone_name: zone_names.get(&c.zone_id).cloned(),
                sensor_id: c.sensor_id,
                anomaly_type: c.anomaly_type,
                severity: c.severity,
                score: c.score,
                description: c.description,
                detected_at: now.clone(),
                status: "open".to_string(),
                is_simulated: true,
            });
        }
    }

    Ok(inserted)
}

/// Uses Polars DataFrame/Series to compute trailing mean, standard deviation, and latest Z-score
pub fn compute_polars_zscore(values: &[f64]) -> (f64, f64, f64) {
    if values.len() < 4 {
        let mean = values.iter().sum::<f64>() / (values.len().max(1) as f64);
        return (mean, 5.0, 0.0);
    }

    // Use trailing window excluding the latest point as baseline
    let baseline = &values[..values.len() - 1];
    let window_start = baseline.len().saturating_sub(24);
    let window = &baseline[window_start..];
    let latest = *values.last().unwrap_or(&0.0);

    let s = Series::new("flow".into(), window);
    let df = DataFrame::new(window.len(), vec![s.into()]).ok();

    let (mean, std) = if let Some(frame) = df {
        let col = frame.column("flow").ok().and_then(|c| c.f64().ok());
        if let Some(ca) = col {
            let m = ca.mean().unwrap_or(latest);
            let sd = ca.std(1).unwrap_or(5.0).max(4.0);
            (m, sd)
        } else {
            (latest, 5.0)
        }
    } else {
        (latest, 5.0)
    };

    let z = (latest - mean) / std;
    (mean, std, z)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn polars_zscore_flags_spike() {
        let mut series = vec![150.0, 152.0, 149.0, 151.0, 150.0, 148.0, 153.0, 149.0];
        series.push(220.0);
        let (mean, _std, z) = compute_polars_zscore(&series);
        assert!((mean - 150.25).abs() < 1.0);
        assert!(z > 4.0);
    }
}
