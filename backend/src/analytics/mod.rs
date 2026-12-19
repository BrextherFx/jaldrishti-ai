use anyhow::Result;
use chrono::Utc;
use sqlx::SqlitePool;
use std::collections::HashMap;

use crate::database::{
    build_reservoirs_and_pumps, fetch_allocations, fetch_anomalies, fetch_forecasts,
    fetch_sensors_with_latest, fetch_zones, SeedNetworkFile,
};
use crate::energy::fetch_solar_stations;
use crate::hydraulics::{analyze_pipeline_hydraulics, LeakOverride};
use crate::models::{
    DashboardOverview, PipelineInfo, ReportsSummaryResponse, RoundaboutInfo, Sensor,
    SimulationStatus, ZoneSummary,
};

pub async fn build_zone_summaries(pool: &SqlitePool) -> Result<Vec<ZoneSummary>> {
    let zones = fetch_zones(pool).await?;
    let sensors = fetch_sensors_with_latest(pool).await?;
    let anomalies = fetch_anomalies(pool, 100).await?;
    let forecasts = fetch_forecasts(pool, Some("hourly")).await?;
    let allocations = fetch_allocations(pool, 20).await?;

    let latest_run_id = allocations.first().map(|a| a.run_id.clone());

    let mut out = Vec::with_capacity(zones.len());
    for z in zones {
        let z_sensors: Vec<&Sensor> = sensors.iter().filter(|s| s.zone_id == z.id).collect();
        let inlet = z_sensors
            .iter()
            .find(|s| s.sensor_type == "inlet_flow" || s.sensor_type == "reservoir_inlet")
            .and_then(|s| s.latest_value)
            .unwrap_or(0.0);
        let outlet = z_sensors
            .iter()
            .find(|s| s.sensor_type == "outlet_flow")
            .and_then(|s| s.latest_value)
            .unwrap_or(0.0);
        let consumption = z_sensors
            .iter()
            .find(|s| s.sensor_type == "zone_consumption")
            .and_then(|s| s.latest_value)
            .unwrap_or(0.0);
        let tank_level = z_sensors
            .iter()
            .find(|s| s.sensor_type == "tank_level")
            .and_then(|s| s.latest_value)
            .unwrap_or(65.0);

        let pred_demand = forecasts
            .iter()
            .find(|f| f.zone_id == z.id)
            .map(|f| f.predicted_demand)
            .unwrap_or(consumption * 1.04);

        let latest_alloc = latest_run_id.as_ref().and_then(|rid| {
            allocations
                .iter()
                .find(|a| a.run_id == *rid && a.zone_id == z.id)
        });
        let allocated = latest_alloc.map(|a| a.allocated_supply).unwrap_or(pred_demand);
        let unmet = latest_alloc.map(|a| a.unmet_demand).unwrap_or(0.0);

        let loss_pct = if outlet > 1.0 {
            (((outlet - consumption).max(0.0) / outlet) * 100.0 * 10.0).round() / 10.0
        } else {
            0.0
        };

        let open_anomalies: Vec<_> = anomalies
            .iter()
            .filter(|a| a.zone_id == z.id && (a.status == "open" || a.status == "investigating"))
            .collect();
        let active_count = open_anomalies.len() as i64;
        let has_critical = open_anomalies.iter().any(|a| a.severity == "critical");
        let has_warning = !open_anomalies.is_empty() || tank_level < 35.0 || unmet > 15.0;

        let status = if has_critical || tank_level < 22.0 || unmet > 45.0 {
            "critical"
        } else if has_warning {
            "warning"
        } else {
            "normal"
        };

        out.push(ZoneSummary {
            zone: z,
            current_inlet_flow: round2(inlet),
            current_outlet_flow: round2(outlet),
            current_consumption: round2(consumption),
            tank_level_pct: round2(tank_level),
            predicted_demand: round2(pred_demand),
            allocated_supply: round2(allocated),
            unmet_demand: round2(unmet),
            distribution_loss_pct: loss_pct,
            status: status.to_string(),
            active_anomalies: active_count,
        });
    }
    Ok(out)
}

pub fn build_pipelines(topology: &SeedNetworkFile, zones: &[ZoneSummary]) -> Vec<PipelineInfo> {
    let zone_map: HashMap<&str, &ZoneSummary> = zones.iter().map(|z| (z.zone.id.as_str(), z)).collect();
    topology
        .pipelines
        .iter()
        .map(|p| {
            let z = zone_map.get(p.zone_id.as_str());
            let flow = z.map(|zs| match p.kind.as_str() {
                "transmission" => zs.current_inlet_flow,
                "primary" => zs.current_outlet_flow,
                _ => zs.current_consumption * 0.45,
            }).unwrap_or(110.0);
            let status = z.map(|zs| zs.status.clone()).unwrap_or_else(|| "normal".to_string());
            PipelineInfo {
                id: p.id.clone(),
                name: p.name.clone(),
                kind: p.kind.clone(),
                zone_id: p.zone_id.clone(),
                flow_m3_hr: round2(flow),
                status,
                coordinates: p.coordinates.clone(),
                is_synthetic: true,
            }
        })
        .collect()
}

pub fn compute_network_health(zones: &[ZoneSummary], active_anomalies: i64, critical_anomalies: i64) -> f64 {
    if zones.is_empty() {
        return 100.0;
    }
    let avg_loss: f64 = zones.iter().map(|z| z.distribution_loss_pct).sum::<f64>() / (zones.len() as f64);
    let total_demand: f64 = zones.iter().map(|z| z.predicted_demand).sum::<f64>().max(1.0);
    let total_unmet: f64 = zones.iter().map(|z| z.unmet_demand).sum::<f64>();
    let unmet_ratio = (total_unmet / total_demand) * 100.0;

    let score = 100.0
        - (avg_loss * 0.9)
        - (unmet_ratio * 0.65)
        - (active_anomalies as f64 * 4.5)
        - (critical_anomalies as f64 * 8.0);
    round2(score.clamp(15.0, 99.8))
}

pub async fn build_dashboard_overview(
    pool: &SqlitePool,
    topology: &SeedNetworkFile,
    sim_status: SimulationStatus,
    leak_overrides: &HashMap<String, LeakOverride>,
) -> Result<DashboardOverview> {
    let zones = build_zone_summaries(pool).await?;
    let sensors = fetch_sensors_with_latest(pool).await?;
    let anomalies = fetch_anomalies(pool, 25).await?;
    let solar_stations = fetch_solar_stations(pool).await.unwrap_or_default();
    let pipelines = build_pipelines(topology, &zones);
    let hydraulics = analyze_pipeline_hydraulics(
        topology,
        &zones,
        leak_overrides,
        sim_status.zone_b_anomaly_injected,
    );
    let (reservoirs, pump_stations) = build_reservoirs_and_pumps(
        topology,
        sim_status.available_supply_m3_hr,
        sim_status.shortage_mode,
    );

    let total_predicted: f64 = zones.iter().map(|z| z.predicted_demand).sum();
    let total_consumption: f64 = zones.iter().map(|z| z.current_consumption).sum();
    let total_allocated: f64 = zones.iter().map(|z| z.allocated_supply).sum();
    let total_unmet: f64 = zones.iter().map(|z| z.unmet_demand).sum();
    let avg_tank: f64 = if zones.is_empty() {
        0.0
    } else {
        zones.iter().map(|z| z.tank_level_pct).sum::<f64>() / (zones.len() as f64)
    };

    let active_anomalies_count = anomalies
        .iter()
        .filter(|a| a.status == "open" || a.status == "investigating")
        .count() as i64;
    let critical_anomalies_count = anomalies
        .iter()
        .filter(|a| (a.status == "open" || a.status == "investigating") && a.severity == "critical")
        .count() as i64;

    let network_health = compute_network_health(&zones, active_anomalies_count, critical_anomalies_count);

    let roundabouts = topology
        .roundabouts
        .iter()
        .map(|rb| RoundaboutInfo {
            id: rb.id.clone(),
            name: rb.name.clone(),
            latitude: rb.latitude,
            longitude: rb.longitude,
            kind: rb.kind.clone(),
        })
        .collect();

    Ok(DashboardOverview {
        is_synthetic: true,
        disclaimer: "SYNTHETIC DEMONSTRATION DATA — 8-zone road-aligned network topology and simulated telemetry for Butibori Nagar Parishad & MIDC Phase I/II (PS 1.2).".to_string(),
        available_water_supply_m3_hr: round2(sim_status.available_supply_m3_hr),
        total_predicted_demand_m3_hr: round2(total_predicted),
        total_consumption_m3_hr: round2(total_consumption),
        total_allocated_supply_m3_hr: round2(total_allocated),
        total_unmet_demand_m3_hr: round2(total_unmet),
        active_distribution_zones: zones.len(),
        network_health_score: network_health,
        active_anomalies_count,
        critical_anomalies_count,
        avg_tank_level_pct: round2(avg_tank),
        simulation: sim_status,
        zones,
        sensors,
        reservoirs,
        pump_stations,
        pipelines,
        roundabouts,
        solar_stations,
        hydraulics,
        recent_alerts: anomalies,
        updated_at: Utc::now().to_rfc3339(),
    })
}

pub async fn build_reports_summary(
    pool: &SqlitePool,
    available_supply: f64,
) -> Result<ReportsSummaryResponse> {
    let zones = build_zone_summaries(pool).await?;
    let forecasts = fetch_forecasts(pool, None).await?;
    let anomalies = fetch_anomalies(pool, 50).await?;
    let allocations = fetch_allocations(pool, 40).await?;

    let total_demand_hr: f64 = zones.iter().map(|z| z.predicted_demand).sum();
    let total_cons_hr: f64 = zones.iter().map(|z| z.current_consumption).sum();
    let total_unmet_hr: f64 = zones.iter().map(|z| z.unmet_demand).sum();

    Ok(ReportsSummaryResponse {
        generated_at: Utc::now().to_rfc3339(),
        is_synthetic: true,
        disclaimer: "All report figures are derived from synthetic demonstration telemetry and deterministic Rust analytics.".to_string(),
        daily_supply_m3: round2(available_supply * 24.0),
        daily_demand_m3: round2(total_demand_hr * 24.0),
        daily_consumption_m3: round2(total_cons_hr * 24.0),
        daily_unmet_m3: round2(total_unmet_hr * 24.0),
        zones,
        forecasts,
        anomalies,
        allocations,
    })
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}
