use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::f64::consts::PI;
use utoipa::ToSchema;

use crate::database::SeedNetworkFile;
use crate::models::ZoneSummary;

const WATER_DENSITY: f64 = 1000.0; // kg/m^3
const GRAVITY: f64 = 9.81; // m/s^2

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct LeakOverride {
    pub pipe_id: String,
    pub active: bool,
    pub delta_t_ms: f64,
    pub wave_speed_c_m_s: f64,
    pub leak_loss_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateLeakRequest {
    pub pipe_id: String,
    pub active: bool,
    pub delta_t_ms: Option<f64>,
    pub wave_speed_c_m_s: Option<f64>,
    pub leak_loss_pct: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PipelineLeakAnalysis {
    pub pipe_id: String,
    pub pipe_name: String,
    pub zone_id: String,
    pub kind: String,
    pub material: String,
    pub length_m: f64,
    pub diameter_mm: f64,
    pub friction_factor_f: f64,
    pub wave_speed_c_m_s: f64,

    // Continuity Equation: Q_in, Q_out, delta_Q, velocities
    pub upstream_flow_m3_hr: f64,
    pub downstream_flow_m3_hr: f64,
    pub continuity_delta_q_m3_hr: f64,
    pub flow_loss_pct: f64,
    pub velocity_in_m_s: f64,
    pub velocity_out_m_s: f64,

    // Bernoulli's Principle & Darcy-Weisbach Friction Loss
    pub upstream_pressure_kpa: f64,
    pub downstream_pressure_kpa: f64,
    pub measured_pressure_drop_kpa: f64,
    pub darcy_head_loss_m: f64,
    pub darcy_expected_drop_kpa: f64,
    pub excess_pressure_drop_kpa: f64,
    pub bernoulli_head_up_m: f64,
    pub bernoulli_head_down_m: f64,
    pub energy_head_loss_m: f64,

    // Acoustic Wave Propagation Localization: x = (L - c * delta_t) / 2
    pub acoustic_delta_t_ms: f64,
    pub estimated_leak_distance_m: f64,
    pub distance_from_sensor_b_m: f64,
    pub leak_position_ratio: f64,
    pub leak_latitude: Option<f64>,
    pub leak_longitude: Option<f64>,

    pub status: String, // "normal" | "warning" | "critical"
    pub suspected_leak: bool,
    pub confidence_pct: f64,
    pub summary: String,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct HydraulicsAnalysisResponse {
    pub is_synthetic: bool,
    pub disclaimer: String,
    pub suspected_leaks_count: usize,
    pub max_excess_pressure_drop_kpa: f64,
    pub total_continuity_loss_m3_hr: f64,
    pub segments: Vec<PipelineLeakAnalysis>,
    pub analyzed_at: String,
}

#[derive(Debug, Clone)]
struct PipeSpec {
    material: &'static str,
    diameter_mm: f64,
    friction_factor: f64,
    wave_speed_m_s: f64,
    elevation_start_m: f64,
    elevation_end_m: f64,
    base_pressure_kpa: f64,
}

fn pipe_spec(pipe_id: &str, kind: &str) -> PipeSpec {
    match pipe_id {
        "pipe-w1" => PipeSpec {
            material: "Ductile Iron (DI K9)",
            diameter_mm: 450.0,
            friction_factor: 0.019,
            wave_speed_m_s: 1210.0,
            elevation_start_m: 312.0,
            elevation_end_m: 306.0,
            base_pressure_kpa: 440.0,
        },
        "pipe-b2" => PipeSpec {
            material: "Ductile Iron (DI K9)",
            diameter_mm: 350.0,
            friction_factor: 0.022,
            wave_speed_m_s: 1180.0,
            elevation_start_m: 304.0,
            elevation_end_m: 299.0,
            base_pressure_kpa: 395.0,
        },
        "pipe-a1" => PipeSpec {
            material: "Ductile Iron (DI K7)",
            diameter_mm: 300.0,
            friction_factor: 0.021,
            wave_speed_m_s: 1160.0,
            elevation_start_m: 306.0,
            elevation_end_m: 302.0,
            base_pressure_kpa: 375.0,
        },
        "pipe-c1" => PipeSpec {
            material: "HDPE PE100",
            diameter_mm: 250.0,
            friction_factor: 0.024,
            wave_speed_m_s: 480.0,
            elevation_start_m: 306.0,
            elevation_end_m: 310.0,
            base_pressure_kpa: 360.0,
        },
        "pipe-e1" => PipeSpec {
            material: "Ductile Iron (DI K9)",
            diameter_mm: 400.0,
            friction_factor: 0.020,
            wave_speed_m_s: 1200.0,
            elevation_start_m: 304.0,
            elevation_end_m: 300.0,
            base_pressure_kpa: 405.0,
        },
        "pipe-e2" | "pipe-f1" => PipeSpec {
            material: "Ductile Iron (DI K7)",
            diameter_mm: 300.0,
            friction_factor: 0.022,
            wave_speed_m_s: 1160.0,
            elevation_start_m: 300.0,
            elevation_end_m: 298.0,
            base_pressure_kpa: 370.0,
        },
        "pipe-g1" | "pipe-h1" => PipeSpec {
            material: "HDPE PE100",
            diameter_mm: 250.0,
            friction_factor: 0.024,
            wave_speed_m_s: 480.0,
            elevation_start_m: 302.0,
            elevation_end_m: 306.0,
            base_pressure_kpa: 345.0,
        },
        _ => match kind {
            "transmission" => PipeSpec {
                material: "Mild Steel (MS)",
                diameter_mm: 400.0,
                friction_factor: 0.020,
                wave_speed_m_s: 1240.0,
                elevation_start_m: 308.0,
                elevation_end_m: 304.0,
                base_pressure_kpa: 410.0,
            },
            "primary" => PipeSpec {
                material: "Ductile Iron (DI)",
                diameter_mm: 300.0,
                friction_factor: 0.022,
                wave_speed_m_s: 1150.0,
                elevation_start_m: 305.0,
                elevation_end_m: 302.0,
                base_pressure_kpa: 365.0,
            },
            _ => PipeSpec {
                material: "HDPE PE100",
                diameter_mm: 200.0,
                friction_factor: 0.025,
                wave_speed_m_s: 460.0,
                elevation_start_m: 302.0,
                elevation_end_m: 301.0,
                base_pressure_kpa: 325.0,
            },
        },
    }
}

/// Haversine geodesic distance in meters between [lng, lat] points
fn haversine_m(a: [f64; 2], b: [f64; 2]) -> f64 {
    let r = 6_371_000.0_f64;
    let lat1 = a[1].to_radians();
    let lat2 = b[1].to_radians();
    let dlat = (b[1] - a[1]).to_radians();
    let dlng = (b[0] - a[0]).to_radians();
    let h = (dlat / 2.0).sin().powi(2) + lat1.cos() * lat2.cos() * (dlng / 2.0).sin().powi(2);
    2.0 * r * h.sqrt().asin()
}

pub fn polyline_length_m(coords: &[[f64; 2]]) -> f64 {
    coords
        .windows(2)
        .map(|w| haversine_m(w[0], w[1]))
        .sum::<f64>()
        .max(120.0)
}

pub fn interpolate_polyline(coords: &[[f64; 2]], ratio: f64) -> Option<[f64; 2]> {
    if coords.is_empty() {
        return None;
    }
    if coords.len() == 1 {
        return Some(coords[0]);
    }
    let clamped = ratio.clamp(0.0, 1.0);
    let seg_lens: Vec<f64> = coords.windows(2).map(|w| haversine_m(w[0], w[1])).collect();
    let total: f64 = seg_lens.iter().sum();
    if total <= 1e-6 {
        return Some(coords[0]);
    }
    let target = clamped * total;
    let mut acc = 0.0;
    for (idx, seg_len) in seg_lens.iter().enumerate() {
        if acc + seg_len >= target || idx == seg_lens.len() - 1 {
            let local_t = if *seg_len > 1e-6 {
                ((target - acc) / seg_len).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let p1 = coords[idx];
            let p2 = coords[idx + 1];
            return Some([
                p1[0] + (p2[0] - p1[0]) * local_t,
                p1[1] + (p2[1] - p1[1]) * local_t,
            ]);
        }
        acc += seg_len;
    }
    coords.last().copied()
}

/// Core physics formula from Image 3:
/// x = (L - c * delta_t) / 2
/// where delta_t is in seconds (delta_t_ms / 1000.0)
pub fn acoustic_leak_distance_m(length_m: f64, wave_speed_m_s: f64, delta_t_ms: f64) -> f64 {
    let delta_t_s = delta_t_ms / 1000.0;
    let raw_x = (length_m - wave_speed_m_s * delta_t_s) / 2.0;
    raw_x.clamp(0.0, length_m)
}

/// Darcy-Weisbach head loss in meters: h_f = f * (L / D) * (v^2 / 2g)
pub fn darcy_weisbach_head_loss_m(f: f64, length_m: f64, diameter_m: f64, velocity_m_s: f64) -> f64 {
    if diameter_m <= 1e-6 {
        return 0.0;
    }
    f * (length_m / diameter_m) * (velocity_m_s.powi(2) / (2.0 * GRAVITY))
}

/// Bernoulli total hydraulic energy head in meters: H = P/(rho*g) + v^2/(2g) + z
pub fn bernoulli_total_head_m(pressure_kpa: f64, velocity_m_s: f64, elevation_m: f64) -> f64 {
    let pressure_pa = pressure_kpa * 1000.0;
    (pressure_pa / (WATER_DENSITY * GRAVITY))
        + (velocity_m_s.powi(2) / (2.0 * GRAVITY))
        + elevation_m
}

pub fn analyze_pipeline_hydraulics(
    topology: &SeedNetworkFile,
    zones: &[ZoneSummary],
    overrides: &HashMap<String, LeakOverride>,
    zone_b_anomaly_injected: bool,
) -> HydraulicsAnalysisResponse {
    let zone_map: HashMap<&str, &ZoneSummary> = zones.iter().map(|z| (z.zone.id.as_str(), z)).collect();
    let mut segments = Vec::with_capacity(topology.pipelines.len());

    for p in &topology.pipelines {
        let spec = pipe_spec(&p.id, &p.kind);
        let length_m = round2(polyline_length_m(&p.coordinates));
        let diameter_m = spec.diameter_mm / 1000.0;
        let area_m2 = PI * (diameter_m / 2.0).powi(2);

        let zs = zone_map.get(p.zone_id.as_str());
        let base_q_in = zs
            .map(|z| match p.kind.as_str() {
                "transmission" => z.current_inlet_flow.max(40.0),
                "primary" => z.current_outlet_flow.max(35.0),
                _ => (z.current_consumption * 0.55).max(25.0),
            })
            .unwrap_or(120.0);

        let ov = overrides.get(&p.id);
        let is_zone_b_primary = p.id == "pipe-b2" && zone_b_anomaly_injected;

        let (active_leak, wave_speed, delta_t_ms, leak_loss_pct) = if let Some(o) = ov {
            (
                o.active,
                o.wave_speed_c_m_s.clamp(200.0, 1600.0),
                o.delta_t_ms,
                if o.active { o.leak_loss_pct.clamp(2.0, 55.0) } else { 2.8 },
            )
        } else if is_zone_b_primary {
            let zone_loss = zs.map(|z| z.distribution_loss_pct).unwrap_or(21.5).max(16.0);
            // Realistic synthetic arrival delta_t placing suspected leak ~62% along pipe-b2
            let synthetic_dt_ms = -((length_m * 0.24) / spec.wave_speed_m_s) * 1000.0;
            (true, spec.wave_speed_m_s, round2(synthetic_dt_ms), zone_loss)
        } else {
            let nominal_loss = zs
                .map(|z| z.distribution_loss_pct.min(4.8))
                .unwrap_or(2.8);
            (false, spec.wave_speed_m_s, 0.0, nominal_loss)
        };

        // Continuity Equation: Q_out = Q_in * (1 - loss)
        let q_in = round2(base_q_in);
        let q_out = round2(q_in * (1.0 - leak_loss_pct / 100.0));
        let delta_q = round2((q_in - q_out).max(0.0));

        let v_in = (q_in / 3600.0) / area_m2;
        let v_out = (q_out / 3600.0) / area_m2;
        let v_avg = 0.5 * (v_in + v_out);

        // Darcy-Weisbach expected friction head loss & pressure drop
        let hf_m = darcy_weisbach_head_loss_m(spec.friction_factor, length_m, diameter_m, v_avg);
        let elev_diff_m = spec.elevation_end_m - spec.elevation_start_m;
        let darcy_drop_kpa = (WATER_DENSITY * GRAVITY * hf_m) / 1000.0;
        let expected_drop_kpa = darcy_drop_kpa + (WATER_DENSITY * GRAVITY * elev_diff_m) / 1000.0;

        // Measured downstream pressure experiences extra drop proportional to leak severity
        let extra_drop_kpa = if active_leak {
            (leak_loss_pct * 1.45).max(16.0)
        } else {
            (leak_loss_pct * 0.25).min(2.2)
        };
        let p_up_kpa = spec.base_pressure_kpa;
        let p_down_kpa = (p_up_kpa - expected_drop_kpa - extra_drop_kpa).max(45.0);
        let measured_drop_kpa = p_up_kpa - p_down_kpa;
        let excess_drop_kpa = (measured_drop_kpa - expected_drop_kpa).max(0.0);

        // Bernoulli total hydraulic energy heads
        let h_up = bernoulli_total_head_m(p_up_kpa, v_in, spec.elevation_start_m);
        let h_down = bernoulli_total_head_m(p_down_kpa, v_out, spec.elevation_end_m);
        let energy_loss_m = (h_up - h_down).max(0.0);

        // Acoustic wave propagation localization
        let x_m = acoustic_leak_distance_m(length_m, wave_speed, delta_t_ms);
        let ratio = (x_m / length_m).clamp(0.0, 1.0);
        let coord = if active_leak {
            interpolate_polyline(&p.coordinates, ratio)
        } else {
            None
        };

        let suspected = active_leak || leak_loss_pct > 11.0 || excess_drop_kpa > 15.0;
        let status = if suspected && (leak_loss_pct > 20.0 || excess_drop_kpa > 28.0) {
            "critical"
        } else if suspected {
            "warning"
        } else {
            "normal"
        };

        let confidence = if suspected {
            (62.0 + (leak_loss_pct * 0.9) + (excess_drop_kpa * 0.35)).clamp(55.0, 96.5)
        } else {
            12.0
        };

        let summary = if suspected {
            format!(
                "Synthetic hydraulic indicator: Continuity deficit ΔQ = {:.1} m³/hr ({:.1}%), excess Darcy–Weisbach drop = {:.1} kPa. Acoustic correlation estimates suspected anomaly ~{:.0} m from Sensor A (L = {:.0} m, c = {:.0} m/s, Δt = {:.1} ms). Field verification required.",
                delta_q, leak_loss_pct, excess_drop_kpa, x_m, length_m, wave_speed, delta_t_ms
            )
        } else {
            format!(
                "Nominal hydraulic gradient: measured drop {:.1} kPa matches Darcy–Weisbach expectation ({:.1} kPa).",
                measured_drop_kpa, expected_drop_kpa
            )
        };

        segments.push(PipelineLeakAnalysis {
            pipe_id: p.id.clone(),
            pipe_name: p.name.clone(),
            zone_id: p.zone_id.clone(),
            kind: p.kind.clone(),
            material: spec.material.to_string(),
            length_m,
            diameter_mm: spec.diameter_mm,
            friction_factor_f: spec.friction_factor,
            wave_speed_c_m_s: round2(wave_speed),
            upstream_flow_m3_hr: q_in,
            downstream_flow_m3_hr: q_out,
            continuity_delta_q_m3_hr: delta_q,
            flow_loss_pct: round2(leak_loss_pct),
            velocity_in_m_s: round3(v_in),
            velocity_out_m_s: round3(v_out),
            upstream_pressure_kpa: round2(p_up_kpa),
            downstream_pressure_kpa: round2(p_down_kpa),
            measured_pressure_drop_kpa: round2(measured_drop_kpa),
            darcy_head_loss_m: round3(hf_m),
            darcy_expected_drop_kpa: round2(expected_drop_kpa),
            excess_pressure_drop_kpa: round2(excess_drop_kpa),
            bernoulli_head_up_m: round2(h_up),
            bernoulli_head_down_m: round2(h_down),
            energy_head_loss_m: round2(energy_loss_m),
            acoustic_delta_t_ms: round2(delta_t_ms),
            estimated_leak_distance_m: round2(x_m),
            distance_from_sensor_b_m: round2((length_m - x_m).max(0.0)),
            leak_position_ratio: round3(ratio),
            leak_latitude: coord.map(|c| c[1]),
            leak_longitude: coord.map(|c| c[0]),
            status: status.to_string(),
            suspected_leak: suspected,
            confidence_pct: round2(confidence),
            summary,
            is_synthetic: true,
        });
    }

    let suspected_leaks_count = segments.iter().filter(|s| s.suspected_leak).count();
    let max_excess_pressure_drop_kpa = segments
        .iter()
        .map(|s| s.excess_pressure_drop_kpa)
        .fold(0.0_f64, f64::max);
    let total_continuity_loss_m3_hr = round2(
        segments
            .iter()
            .filter(|s| s.suspected_leak)
            .map(|s| s.continuity_delta_q_m3_hr)
            .sum(),
    );

    HydraulicsAnalysisResponse {
        is_synthetic: true,
        disclaimer: "SYNTHETIC HYDRAULIC & ACOUSTIC INDICATORS — Computed deterministically from Bernoulli, Continuity, Darcy–Weisbach, and acoustic wave propagation equations. Not proof of an actual municipal pipe break.".to_string(),
        suspected_leaks_count,
        max_excess_pressure_drop_kpa: round2(max_excess_pressure_drop_kpa),
        total_continuity_loss_m3_hr,
        segments,
        analyzed_at: Utc::now().to_rfc3339(),
    }
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn acoustic_formula_matches_midpoint_and_offset() {
        // L = 1000 m, c = 1000 m/s, dt = 0 ms => x = 500 m
        assert!((acoustic_leak_distance_m(1000.0, 1000.0, 0.0) - 500.0).abs() < 1e-6);
        // dt = +200 ms => x = (1000 - 1000*0.2)/2 = 400 m
        assert!((acoustic_leak_distance_m(1000.0, 1000.0, 200.0) - 400.0).abs() < 1e-6);
        // dt = -200 ms => x = (1000 + 200)/2 = 600 m
        assert!((acoustic_leak_distance_m(1000.0, 1000.0, -200.0) - 600.0).abs() < 1e-6);
    }

    #[test]
    fn darcy_weisbach_and_bernoulli_physical_sanity() {
        let hf = darcy_weisbach_head_loss_m(0.02, 1000.0, 0.3, 1.5);
        assert!(hf > 7.0 && hf < 8.0);
        let h = bernoulli_total_head_m(400.0, 1.5, 300.0);
        // 400 kPa ~ 40.77 m + 0.11 m + 300 m = ~340.88 m
        assert!(h > 340.0 && h < 342.0);
    }
}
