use anyhow::Result;
use chrono::{Duration, Utc};
use rand::Rng;
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};
use tracing::{error, info};

use crate::analytics::{build_pipelines, build_zone_summaries, compute_network_health};
use crate::anomaly::run_anomaly_detection;
use crate::database::{
    fetch_anomalies, fetch_sensors_with_latest, fetch_zones, reseed_network,
    synthetic_zone_base_demand, SeedNetworkFile,
};
use crate::energy::{
    build_energy_overview, reseed_energy, seed_energy_if_empty, tick_energy_simulation,
    SolarSimulationState,
};
use crate::forecasting::run_demand_forecasting;
use crate::models::{SimulationStatus, TankSnapshot, WsLiveEvent};
use crate::optimisation::{solve_water_allocation, ZoneAllocationInput};

#[derive(Debug, Clone)]
pub struct SimulationState {
    pub running: bool,
    pub shortage_mode: bool,
    pub shortage_factor: f64,
    pub zone_b_anomaly_injected: bool,
    pub available_supply_m3_hr: f64,
    pub tick_count: u64,
    pub simulated_clock: chrono::DateTime<Utc>,
    pub interval_ms: u64,
}

impl SimulationState {
    pub fn new(interval_ms: u64) -> Self {
        Self {
            running: true,
            shortage_mode: false,
            shortage_factor: 0.62,
            zone_b_anomaly_injected: true,
            available_supply_m3_hr: 1480.0,
            tick_count: 0,
            simulated_clock: Utc::now(),
            interval_ms,
        }
    }

    pub fn to_status(&self) -> SimulationStatus {
        SimulationStatus {
            running: self.running,
            shortage_mode: self.shortage_mode,
            shortage_factor: self.shortage_factor,
            zone_b_anomaly_injected: self.zone_b_anomaly_injected,
            available_supply_m3_hr: self.available_supply_m3_hr,
            tick_count: self.tick_count,
            simulated_clock: self.simulated_clock.to_rfc3339(),
            is_synthetic: true,
        }
    }
}

pub async fn run_initial_pipeline(
    pool: &SqlitePool,
    topology: &SeedNetworkFile,
    sim: Arc<RwLock<SimulationState>>,
) -> Result<()> {
    seed_energy_if_empty(pool, topology).await?;
    run_demand_forecasting(pool).await?;
    run_anomaly_detection(pool).await?;

    let supply = { sim.read().await.available_supply_m3_hr };
    let zones = build_zone_summaries(pool).await?;
    let inputs: Vec<ZoneAllocationInput> = zones
        .iter()
        .map(|z| ZoneAllocationInput {
            zone_id: z.zone.id.clone(),
            zone_name: z.zone.name.clone(),
            requested_demand: z.predicted_demand,
            priority_weight: z.zone.priority_weight,
            min_service_requirement: z.zone.minimum_service_requirement,
        })
        .collect();

    let existing_alloc: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM allocations")
        .fetch_one(pool)
        .await?;
    if existing_alloc == 0 && !inputs.is_empty() {
        let run = solve_water_allocation(supply, &inputs)?;
        persist_allocation_run(pool, &run).await?;
    }
    Ok(())
}

pub async fn persist_allocation_run(
    pool: &SqlitePool,
    run: &crate::models::AllocationRunResponse,
) -> Result<()> {
    let mut tx = pool.begin().await?;
    for a in &run.allocations {
        sqlx::query(
            r#"
            INSERT INTO allocations (
                run_id, zone_id, available_supply, requested_demand,
                baseline_proportional_supply, allocated_supply, unmet_demand,
                priority_weight, min_service_requirement, notes, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
            "#,
        )
        .bind(&run.run_id)
        .bind(&a.zone_id)
        .bind(a.available_supply)
        .bind(a.requested_demand)
        .bind(a.baseline_proportional_supply)
        .bind(a.allocated_supply)
        .bind(a.unmet_demand)
        .bind(a.priority_weight)
        .bind(a.min_service_requirement)
        .bind(&a.notes)
        .bind(&run.created_at)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn simulation_tick(
    pool: &SqlitePool,
    topology: &SeedNetworkFile,
    sim: Arc<RwLock<SimulationState>>,
    energy_sim: Arc<RwLock<SolarSimulationState>>,
    tx_ws: &broadcast::Sender<WsLiveEvent>,
) -> Result<()> {
    let (tick, sim_clock, shortage_mode, shortage_factor, anomaly_b, supply) = {
        let mut guard = sim.write().await;
        guard.tick_count += 1;
        guard.simulated_clock = guard.simulated_clock + Duration::minutes(15);
        let eff_supply = if guard.shortage_mode {
            (1480.0 * guard.shortage_factor).clamp(320.0, 1800.0)
        } else {
            guard.available_supply_m3_hr
        };
        guard.available_supply_m3_hr = (eff_supply * 10.0).round() / 10.0;
        (
            guard.tick_count,
            guard.simulated_clock,
            guard.shortage_mode,
            guard.shortage_factor,
            guard.zone_b_anomaly_injected,
            guard.available_supply_m3_hr,
        )
    };

    let zones = fetch_zones(pool).await?;
    let sensors = fetch_sensors_with_latest(pool).await?;

    let mut latest_tanks: HashMap<String, f64> = HashMap::new();
    for s in &sensors {
        if s.sensor_type == "tank_level" {
            latest_tanks.insert(s.zone_id.clone(), s.latest_value.unwrap_or(70.0));
        }
    }

    let ts_str = sim_clock.to_rfc3339();
    let mut tank_snapshots = Vec::new();

    // Generate deterministic + slight stochastic noise readings without holding rng across await
    let generated_rows: Vec<(String, f64, String)> = {
        let mut rng = rand::rng();
        let mut rows = Vec::new();
        for z in &zones {
            let (base_inlet, base_outlet, base_cons) =
                synthetic_zone_base_demand(&z.id, sim_clock, anomaly_b);
            let noise: f64 = rng.random_range(-0.025..0.025);
            let supply_scale = if shortage_mode {
                shortage_factor.clamp(0.45, 1.0)
            } else {
                (supply / 1480.0).clamp(0.55, 1.25)
            };

            let inlet = ((base_inlet * supply_scale) * (1.0 + noise) * 100.0).round() / 100.0;
            let outlet = (base_outlet * (1.0 + noise) * 100.0).round() / 100.0;
            let cons = (base_cons * (1.0 + noise * 0.7) * 100.0).round() / 100.0;

            let prev_level = *latest_tanks.get(&z.id).unwrap_or(&70.0);
            let delta = ((inlet - outlet) * 0.25 / z.tank_capacity_m3) * 100.0;
            let new_level = ((prev_level + delta).clamp(14.0, 96.0) * 100.0).round() / 100.0;

            for s in sensors.iter().filter(|s| s.zone_id == z.id) {
                let val = match s.sensor_type.as_str() {
                    "inlet_flow" | "reservoir_inlet" => inlet,
                    "tank_level" => {
                        tank_snapshots.push(TankSnapshot {
                            zone_id: z.id.clone(),
                            sensor_id: s.id.clone(),
                            tank_level_pct: new_level,
                            capacity_m3: z.tank_capacity_m3,
                        });
                        new_level
                    }
                    "outlet_flow" => outlet,
                    _ => cons,
                };
                rows.push((s.id.clone(), val, ts_str.clone()));
            }
        }
        rows
    };

    let mut db_tx = pool.begin().await?;
    for (sid, val, ts) in generated_rows {
        sqlx::query(
            "INSERT INTO flow_readings (sensor_id, flow_rate, timestamp, is_simulated) VALUES (?1, ?2, ?3, 1)",
        )
        .bind(sid)
        .bind(val)
        .bind(ts)
        .execute(&mut *db_tx)
        .await?;
    }
    // Keep table bounded to recent ~6,400 rows for snappy performance
    sqlx::query(
        "DELETE FROM flow_readings WHERE id NOT IN (SELECT id FROM flow_readings ORDER BY id DESC LIMIT 6400)",
    )
    .execute(&mut *db_tx)
    .await?;
    db_tx.commit().await?;

    // Periodically run anomaly detection on live readings
    let new_anomalies = run_anomaly_detection(pool).await?;
    for a in new_anomalies {
        let _ = tx_ws.send(WsLiveEvent::AnomalyDetected {
            timestamp: Utc::now().to_rfc3339(),
            anomaly: a,
        });
    }

    // Recompute forecasts every 10 ticks
    if tick % 10 == 0 {
        let _ = run_demand_forecasting(pool).await;
    }

    let zone_summaries = build_zone_summaries(pool).await?;
    let updated_sensors = fetch_sensors_with_latest(pool).await?;
    let anomalies = fetch_anomalies(pool, 25).await?;
    let active_count = anomalies
        .iter()
        .filter(|a| a.status == "open" || a.status == "investigating")
        .count() as i64;
    let critical_count = anomalies
        .iter()
        .filter(|a| (a.status == "open" || a.status == "investigating") && a.severity == "critical")
        .count() as i64;
    let health = compute_network_health(&zone_summaries, active_count, critical_count);
    let pipelines = build_pipelines(topology, &zone_summaries);

    let total_cons: f64 = zone_summaries.iter().map(|z| z.current_consumption).sum();
    let total_pred: f64 = zone_summaries.iter().map(|z| z.predicted_demand).sum();

    let _ = tx_ws.send(WsLiveEvent::FlowUpdated {
        timestamp: Utc::now().to_rfc3339(),
        tick,
        available_supply_m3_hr: supply,
        total_consumption_m3_hr: (total_cons * 100.0).round() / 100.0,
        total_predicted_demand_m3_hr: (total_pred * 100.0).round() / 100.0,
        network_health_score: health,
        zones: zone_summaries,
        sensors: updated_sensors,
        pipelines,
    });

    let _ = tx_ws.send(WsLiveEvent::TankUpdated {
        timestamp: Utc::now().to_rfc3339(),
        tanks: tank_snapshots,
    });

    // Separate SolarFlow energy tick (strictly isolated from water flow calculations)
    let energy_cfg = { energy_sim.read().await.clone() };
    if let Err(e) = tick_energy_simulation(pool, sim_clock, &energy_cfg).await {
        error!("Energy simulation tick error: {e:?}");
    } else if let Ok(ov) = build_energy_overview(pool, energy_cfg).await {
        let _ = tx_ws.send(WsLiveEvent::EnergyUpdated {
            timestamp: Utc::now().to_rfc3339(),
            overview: ov,
        });
    }

    Ok(())
}

pub async fn reset_simulation(
    pool: &SqlitePool,
    topology: &SeedNetworkFile,
    sim: Arc<RwLock<SimulationState>>,
    energy_sim: Arc<RwLock<SolarSimulationState>>,
) -> Result<()> {
    reseed_network(pool, topology).await?;
    reseed_energy(pool, topology).await?;
    {
        let mut eg = energy_sim.write().await;
        *eg = SolarSimulationState::default();
    }
    {
        let mut guard = sim.write().await;
        guard.shortage_mode = false;
        guard.shortage_factor = 0.62;
        guard.zone_b_anomaly_injected = true;
        guard.available_supply_m3_hr = 1480.0;
        guard.tick_count = 0;
        guard.simulated_clock = Utc::now();
    }
    run_initial_pipeline(pool, topology, sim).await?;
    Ok(())
}

pub fn spawn_simulation_loop(
    pool: SqlitePool,
    topology: Arc<SeedNetworkFile>,
    sim: Arc<RwLock<SimulationState>>,
    energy_sim: Arc<RwLock<SolarSimulationState>>,
    tx_ws: broadcast::Sender<WsLiveEvent>,
) {
    tokio::spawn(async move {
        info!("Synthetic water network simulation worker started");
        loop {
            let (running, interval_ms) = {
                let g = sim.read().await;
                (g.running, g.interval_ms)
            };
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms.max(1000))).await;
            if running {
                if let Err(e) = simulation_tick(
                    &pool,
                    &topology,
                    sim.clone(),
                    energy_sim.clone(),
                    &tx_ws,
                )
                .await
                {
                    error!("Simulation tick error: {e:?}");
                }
            }
        }
    });
}
