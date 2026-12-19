use anyhow::Result;
use chrono::{DateTime, Duration, Timelike, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;
use utoipa::ToSchema;

use crate::database::SeedNetworkFile;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarStation {
    pub id: String,
    pub name: String,
    pub zone_id: String,
    pub latitude: f64,
    pub longitude: f64,
    pub panel_capacity_watts: f64,
    pub battery_capacity_wh: f64,
    pub controller_type: String,
    pub connectivity_protocol: String,
    pub connectivity_status: String,
    pub rssi_dbm: i64,
    pub status: String,
    pub solar_generation_watts: f64,
    pub battery_percentage: f64,
    pub energy_consumption_watts: f64,
    pub estimated_backup_hours: f64,
    pub net_power_watts: f64,
    pub solar_efficiency_pct: f64,
    pub latest_timestamp: Option<String>,
    pub hardware_modules: Vec<String>,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EnergyReading {
    pub id: i64,
    pub station_id: String,
    pub station_name: Option<String>,
    pub solar_generation_watts: f64,
    pub battery_percentage: f64,
    pub energy_consumption_watts: f64,
    pub timestamp: String,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EnergyAlert {
    pub id: String,
    pub station_id: String,
    pub station_name: String,
    pub alert_type: String,
    pub severity: String,
    pub battery_percentage: f64,
    pub connectivity_status: String,
    pub message: String,
    pub timestamp: String,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarSimulationState {
    pub night_override: bool,
    pub low_battery_demo: bool,
    pub cloud_attenuation: f64, // 1.0 = clear sky, 0.25 = heavy cloud
}

impl Default for SolarSimulationState {
    fn default() -> Self {
        Self {
            night_override: false,
            low_battery_demo: true,
            cloud_attenuation: 1.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateEnergyRequest {
    pub night_override: Option<bool>,
    pub low_battery_demo: Option<bool>,
    pub cloud_attenuation: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EnergyOverviewResponse {
    pub module_name: String,
    pub is_simulated: bool,
    pub disclaimer: String,
    pub total_solar_generation_watts: f64,
    pub total_panel_capacity_watts: f64,
    pub total_energy_consumption_watts: f64,
    pub avg_battery_percentage: f64,
    pub avg_estimated_backup_hours: f64,
    pub total_battery_capacity_wh: f64,
    pub online_stations: usize,
    pub total_stations: usize,
    pub low_battery_alerts_count: usize,
    pub simulation: SolarSimulationState,
    pub stations: Vec<SolarStation>,
    pub alerts: Vec<EnergyAlert>,
    pub recent_readings: Vec<EnergyReading>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarStationDetailResponse {
    pub station: SolarStation,
    pub readings: Vec<EnergyReading>,
    pub alerts: Vec<EnergyAlert>,
    pub is_simulated: bool,
}

struct StationTemplate {
    id: &'static str,
    name: &'static str,
    zone_id: &'static str,
    d_lat: f64,
    d_lng: f64,
    panel_watts: f64,
    battery_wh: f64,
    protocol: &'static str,
    base_load_w: f64,
    init_soc: f64,
}

const STATION_TEMPLATES: &[StationTemplate] = &[
    StationTemplate {
        id: "SOL-A",
        name: "Butibori Town ESR Solar Node",
        zone_id: "zone-a",
        d_lat: 0.0014,
        d_lng: -0.0011,
        panel_watts: 180.0,
        battery_wh: 960.0,
        protocol: "LoRaWAN + 4G LTE",
        base_load_w: 18.5,
        init_soc: 82.0,
    },
    StationTemplate {
        id: "SOL-B",
        name: "MIDC Ph-I Bharkas Solar Node",
        zone_id: "zone-b",
        d_lat: -0.0012,
        d_lng: 0.0018,
        panel_watts: 220.0,
        battery_wh: 1200.0,
        protocol: "Wi-Fi + LoRaWAN",
        base_load_w: 22.0,
        init_soc: 74.0,
    },
    StationTemplate {
        id: "SOL-C",
        name: "Takalghat Chowk Solar Node",
        zone_id: "zone-c",
        d_lat: 0.0016,
        d_lng: 0.0016,
        panel_watts: 150.0,
        battery_wh: 800.0,
        protocol: "LoRaWAN",
        base_load_w: 15.8,
        init_soc: 79.0,
    },
    StationTemplate {
        id: "SOL-D",
        name: "NH-44 Civil Hub Critical Solar Node",
        zone_id: "zone-d",
        d_lat: 0.0011,
        d_lng: 0.0017,
        panel_watts: 250.0,
        battery_wh: 1280.0,
        protocol: "4G LTE + LoRaWAN",
        base_load_w: 20.5,
        init_soc: 91.0,
    },
    StationTemplate {
        id: "SOL-E",
        name: "MIDC Ph-II J-Layout Solar Node",
        zone_id: "zone-e",
        d_lat: -0.0014,
        d_lng: 0.0020,
        panel_watts: 180.0,
        battery_wh: 960.0,
        protocol: "LoRaWAN",
        base_load_w: 17.4,
        init_soc: 69.0,
    },
    StationTemplate {
        id: "SOL-F",
        name: "Pipri C/D & BSF Solar Node",
        zone_id: "zone-f",
        d_lat: 0.0018,
        d_lng: -0.0015,
        panel_watts: 150.0,
        battery_wh: 720.0,
        protocol: "LoRaWAN (Long-Range)",
        base_load_w: 21.5,
        init_soc: 24.0,
    },
    StationTemplate {
        id: "SOL-G",
        name: "Mandawa & Kanholibara Solar Node",
        zone_id: "zone-g",
        d_lat: -0.0015,
        d_lng: -0.0018,
        panel_watts: 160.0,
        battery_wh: 840.0,
        protocol: "4G NB-IoT",
        base_load_w: 16.2,
        init_soc: 64.0,
    },
    StationTemplate {
        id: "SOL-H",
        name: "Kolar & Umred Rd Solar Node",
        zone_id: "zone-h",
        d_lat: 0.0015,
        d_lng: 0.0015,
        panel_watts: 160.0,
        battery_wh: 840.0,
        protocol: "LoRaWAN + Wi-Fi",
        base_load_w: 16.8,
        init_soc: 76.0,
    },
];

pub async fn create_energy_schema(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS solar_stations (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            zone_id TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            panel_capacity_watts REAL NOT NULL,
            battery_capacity_wh REAL NOT NULL,
            controller_type TEXT NOT NULL,
            connectivity_protocol TEXT NOT NULL,
            connectivity_status TEXT NOT NULL,
            rssi_dbm INTEGER NOT NULL,
            status TEXT NOT NULL
        );
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS energy_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            station_id TEXT NOT NULL REFERENCES solar_stations(id) ON DELETE CASCADE,
            solar_generation_watts REAL NOT NULL,
            battery_percentage REAL NOT NULL,
            energy_consumption_watts REAL NOT NULL,
            timestamp TEXT NOT NULL,
            is_simulated INTEGER NOT NULL DEFAULT 1
        );
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE INDEX IF NOT EXISTS idx_energy_readings_station_ts
        ON energy_readings(station_id, timestamp DESC);
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}

/// Deterministic day/night solar irradiance curve for Butibori (IST ~ UTC+5:30).
/// Strictly separated from hydraulic/water flow math.
pub fn synthetic_solar_output(
    panel_capacity_watts: f64,
    base_load_watts: f64,
    station_idx: usize,
    ts: DateTime<Utc>,
    sim: &SolarSimulationState,
) -> (f64, f64) {
    let ist = ts + Duration::minutes(330);
    let hour = ist.hour() as f64 + (ist.minute() as f64) / 60.0;

    // Sunrise ~06:15, Solar peak ~12:30, Sunset ~18:15
    let irradiance = if sim.night_override || !(6.2..=18.2).contains(&hour) {
        0.0
    } else {
        let phase = std::f64::consts::PI * (hour - 6.2) / 12.0;
        let bell = phase.sin().powf(1.35).max(0.0);
        // Subtle deterministic cloud ripple per station
        let micro_cloud = 0.92 + 0.08 * ((ts.timestamp() as f64 / 600.0) + station_idx as f64).sin();
        bell * micro_cloud * sim.cloud_attenuation.clamp(0.1, 1.0)
    };

    // Shaded/soiled simulation on SOL-F when low_battery_demo is enabled
    let panel_health = if sim.low_battery_demo && station_idx == 5 {
        0.22
    } else {
        0.84
    };

    let generation = (panel_capacity_watts * irradiance * panel_health * 100.0).round() / 100.0;

    // ESP32 + sensors + periodic wireless TX burst power draw
    let tx_ripple = 1.0 + 0.08 * ((ts.timestamp() as f64 / 180.0) + station_idx as f64).cos();
    let consumption = (base_load_watts * tx_ripple * 100.0).round() / 100.0;

    (generation, consumption)
}

pub fn compute_battery_backup_hours(
    battery_capacity_wh: f64,
    battery_percentage: f64,
    consumption_watts: f64,
) -> f64 {
    if consumption_watts <= 0.1 {
        return 99.0;
    }
    // 85% usable depth-of-discharge factor for LiFePO4 battery bank
    let usable_wh = battery_capacity_wh * (battery_percentage.clamp(0.0, 100.0) / 100.0) * 0.85;
    (usable_wh / consumption_watts * 10.0).round() / 10.0
}

pub fn classify_station_status(
    battery_percentage: f64,
    connectivity_status: &str,
) -> &'static str {
    if battery_percentage < 20.0 || connectivity_status == "offline" {
        "critical"
    } else if battery_percentage < 30.0 || connectivity_status == "intermittent" {
        "warning"
    } else {
        "normal"
    }
}

pub async fn seed_energy_if_empty(pool: &SqlitePool, topology: &SeedNetworkFile) -> Result<()> {
    create_energy_schema(pool).await?;

    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM solar_stations")
        .fetch_one(pool)
        .await?;
    if count == STATION_TEMPLATES.len() as i64 {
        return Ok(());
    }

    reseed_energy(pool, topology).await
}

pub async fn reseed_energy(pool: &SqlitePool, topology: &SeedNetworkFile) -> Result<()> {
    let zone_centers: HashMap<&str, [f64; 2]> = topology
        .zones
        .iter()
        .map(|z| (z.id.as_str(), z.center))
        .collect();

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM energy_readings")
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM solar_stations")
        .execute(&mut *tx)
        .await?;

    let sim_default = SolarSimulationState::default();

    for (idx, tpl) in STATION_TEMPLATES.iter().enumerate() {
        let center = zone_centers
            .get(tpl.zone_id)
            .copied()
            .unwrap_or([78.97, 20.93]);
        let lat = ((center[1] + tpl.d_lat) * 1_000_000.0).round() / 1_000_000.0;
        let lng = ((center[0] + tpl.d_lng) * 1_000_000.0).round() / 1_000_000.0;
        let conn_status = if idx == 5 { "intermittent" } else { "online" };
        let rssi = if idx == 5 { -94 } else { -68 - (idx as i64 * 2) };
        let st = classify_station_status(tpl.init_soc, conn_status);

        sqlx::query(
            r#"
            INSERT INTO solar_stations (
                id, name, zone_id, latitude, longitude,
                panel_capacity_watts, battery_capacity_wh,
                controller_type, connectivity_protocol, connectivity_status, rssi_dbm, status
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'ESP32', ?8, ?9, ?10, ?11)
            "#,
        )
        .bind(tpl.id)
        .bind(tpl.name)
        .bind(tpl.zone_id)
        .bind(lat)
        .bind(lng)
        .bind(tpl.panel_watts)
        .bind(tpl.battery_wh)
        .bind(tpl.protocol)
        .bind(conn_status)
        .bind(rssi)
        .bind(st)
        .execute(&mut *tx)
        .await?;
    }

    // Seed 72 hours of hourly readings + 24 quarter-hourly readings (96 points per station)
    let now = Utc::now();
    let mut timestamps = Vec::with_capacity(96);
    for h in (7..=72).rev() {
        timestamps.push(now - Duration::hours(h));
    }
    for q in (0..24).rev() {
        timestamps.push(now - Duration::minutes(q * 15));
    }

    let mut socs: Vec<f64> = STATION_TEMPLATES.iter().map(|t| t.init_soc).collect();

    for (t_idx, ts) in timestamps.iter().enumerate() {
        let dt_hours = if t_idx < 66 { 1.0 } else { 0.25 };
        let ts_str = ts.to_rfc3339();

        for (s_idx, tpl) in STATION_TEMPLATES.iter().enumerate() {
            let (gen_w, load_w) =
                synthetic_solar_output(tpl.panel_watts, tpl.base_load_w, s_idx, *ts, &sim_default);
            // Charge efficiency 90% when surplus, discharge directly when deficit
            let net_w = gen_w - load_w;
            let eff_net = if net_w > 0.0 { net_w * 0.90 } else { net_w };
            let delta_pct = (eff_net * dt_hours / tpl.battery_wh) * 100.0;
            let next_soc = if sim_default.low_battery_demo && s_idx == 5 {
                (socs[s_idx] + delta_pct * 0.6).clamp(16.0, 26.5)
            } else {
                (socs[s_idx] + delta_pct).clamp(15.0, 98.5)
            };
            socs[s_idx] = (next_soc * 100.0).round() / 100.0;

            sqlx::query(
                r#"
                INSERT INTO energy_readings (
                    station_id, solar_generation_watts, battery_percentage,
                    energy_consumption_watts, timestamp, is_simulated
                ) VALUES (?1, ?2, ?3, ?4, ?5, 1)
                "#,
            )
            .bind(tpl.id)
            .bind(gen_w)
            .bind(socs[s_idx])
            .bind(load_w)
            .bind(&ts_str)
            .execute(&mut *tx)
            .await?;
        }
    }

    // Update final station status from latest simulated battery state
    for (s_idx, tpl) in STATION_TEMPLATES.iter().enumerate() {
        let conn = if s_idx == 5 && socs[s_idx] < 28.0 {
            "intermittent"
        } else {
            "online"
        };
        let st = classify_station_status(socs[s_idx], conn);
        sqlx::query("UPDATE solar_stations SET connectivity_status = ?1, status = ?2 WHERE id = ?3")
            .bind(conn)
            .bind(st)
            .bind(tpl.id)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;
    Ok(())
}

pub async fn tick_energy_simulation(
    pool: &SqlitePool,
    sim_clock: DateTime<Utc>,
    energy_sim: &SolarSimulationState,
) -> Result<()> {
    let stations = fetch_solar_stations(pool).await?;
    let mut tx = pool.begin().await?;
    let ts_str = sim_clock.to_rfc3339();

    for (idx, st) in stations.iter().enumerate() {
        let base_load = STATION_TEMPLATES
            .iter()
            .find(|t| t.id == st.id)
            .map(|t| t.base_load_w)
            .unwrap_or(18.0);
        let (gen_w, load_w) =
            synthetic_solar_output(st.panel_capacity_watts, base_load, idx, sim_clock, energy_sim);

        let net_w = gen_w - load_w;
        let eff_net = if net_w > 0.0 { net_w * 0.90 } else { net_w };
        // Each simulation tick advances 15 simulated minutes (0.25 hours)
        let delta_pct = (eff_net * 0.25 / st.battery_capacity_wh) * 100.0;
        let mut next_soc = (st.battery_percentage + delta_pct).clamp(10.0, 99.0);
        if energy_sim.low_battery_demo && st.id == "SOL-F" {
            next_soc = next_soc.min(25.5);
        }
        next_soc = (next_soc * 100.0).round() / 100.0;

        let conn_status = if next_soc < 16.0 {
            "offline"
        } else if next_soc < 28.0 {
            "intermittent"
        } else {
            "online"
        };
        let status = classify_station_status(next_soc, conn_status);

        sqlx::query(
            r#"
            INSERT INTO energy_readings (
                station_id, solar_generation_watts, battery_percentage,
                energy_consumption_watts, timestamp, is_simulated
            ) VALUES (?1, ?2, ?3, ?4, ?5, 1)
            "#,
        )
        .bind(&st.id)
        .bind(gen_w)
        .bind(next_soc)
        .bind(load_w)
        .bind(&ts_str)
        .execute(&mut *tx)
        .await?;

        sqlx::query("UPDATE solar_stations SET connectivity_status = ?1, status = ?2 WHERE id = ?3")
            .bind(conn_status)
            .bind(status)
            .bind(&st.id)
            .execute(&mut *tx)
            .await?;
    }

    sqlx::query(
        "DELETE FROM energy_readings WHERE id NOT IN (SELECT id FROM energy_readings ORDER BY id DESC LIMIT 3200)",
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn fetch_solar_stations(pool: &SqlitePool) -> Result<Vec<SolarStation>> {
    let rows = sqlx::query(
        r#"
        SELECT s.id, s.name, s.zone_id, s.latitude, s.longitude,
               s.panel_capacity_watts, s.battery_capacity_wh,
               s.controller_type, s.connectivity_protocol, s.connectivity_status,
               s.rssi_dbm, s.status,
               er.solar_generation_watts, er.battery_percentage,
               er.energy_consumption_watts, er.timestamp AS latest_timestamp
        FROM solar_stations s
        LEFT JOIN energy_readings er ON er.id = (
            SELECT id FROM energy_readings
            WHERE station_id = s.id
            ORDER BY timestamp DESC, id DESC
            LIMIT 1
        )
        ORDER BY s.id ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| {
            let panel_cap: f64 = r.get("panel_capacity_watts");
            let batt_cap: f64 = r.get("battery_capacity_wh");
            let gen_w: f64 = r.try_get("solar_generation_watts").unwrap_or(0.0);
            let batt_pct: f64 = r.try_get("battery_percentage").unwrap_or(75.0);
            let load_w: f64 = r.try_get("energy_consumption_watts").unwrap_or(18.0);
            let backup_hrs = compute_battery_backup_hours(batt_cap, batt_pct, load_w);
            let efficiency = if panel_cap > 0.1 {
                ((gen_w / panel_cap) * 100.0 * 10.0).round() / 10.0
            } else {
                0.0
            };

            SolarStation {
                id: r.get("id"),
                name: r.get("name"),
                zone_id: r.get("zone_id"),
                latitude: r.get("latitude"),
                longitude: r.get("longitude"),
                panel_capacity_watts: panel_cap,
                battery_capacity_wh: batt_cap,
                controller_type: r.get("controller_type"),
                connectivity_protocol: r.get("connectivity_protocol"),
                connectivity_status: r.get("connectivity_status"),
                rssi_dbm: r.get("rssi_dbm"),
                status: r.get("status"),
                solar_generation_watts: round2(gen_w),
                battery_percentage: round2(batt_pct),
                energy_consumption_watts: round2(load_w),
                estimated_backup_hours: backup_hrs,
                net_power_watts: round2(gen_w - load_w),
                solar_efficiency_pct: efficiency,
                latest_timestamp: r.try_get("latest_timestamp").ok(),
                hardware_modules: vec![
                    "Solar Panel".to_string(),
                    "Battery Storage".to_string(),
                    "ESP32 Controller".to_string(),
                    "Flow Sensor".to_string(),
                    "Pressure Sensor".to_string(),
                    "Level Sensor".to_string(),
                    "Wireless Radio".to_string(),
                ],
                is_simulated: true,
            }
        })
        .collect())
}

pub async fn fetch_energy_readings(
    pool: &SqlitePool,
    station_id: Option<&str>,
    limit: i64,
) -> Result<Vec<EnergyReading>> {
    let rows = sqlx::query(
        r#"
        SELECT er.id, er.station_id, s.name AS station_name,
               er.solar_generation_watts, er.battery_percentage,
               er.energy_consumption_watts, er.timestamp, er.is_simulated
        FROM energy_readings er
        JOIN solar_stations s ON s.id = er.station_id
        WHERE (?1 IS NULL OR er.station_id = ?1)
        ORDER BY er.timestamp DESC, er.id DESC
        LIMIT ?2
        "#,
    )
    .bind(station_id)
    .bind(limit.clamp(1, 2000))
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| EnergyReading {
            id: r.get("id"),
            station_id: r.get("station_id"),
            station_name: r.try_get("station_name").ok(),
            solar_generation_watts: r.get("solar_generation_watts"),
            battery_percentage: r.get("battery_percentage"),
            energy_consumption_watts: r.get("energy_consumption_watts"),
            timestamp: r.get("timestamp"),
            is_simulated: r.get::<i64, _>("is_simulated") != 0,
        })
        .collect())
}

pub fn build_energy_alerts(stations: &[SolarStation]) -> Vec<EnergyAlert> {
    let mut alerts = Vec::new();
    let now = Utc::now().to_rfc3339();

    for st in stations {
        if st.battery_percentage < 20.0 {
            alerts.push(EnergyAlert {
                id: format!("alert-crit-{}", st.id),
                station_id: st.id.clone(),
                station_name: st.name.clone(),
                alert_type: "critical_low_battery".to_string(),
                severity: "critical".to_string(),
                battery_percentage: st.battery_percentage,
                connectivity_status: st.connectivity_status.clone(),
                message: format!(
                    "Simulated critical battery level ({:.1}%) at {} ({}). Est. backup {:.1} hrs; wireless telemetry at risk.",
                    st.battery_percentage, st.name, st.controller_type, st.estimated_backup_hours
                ),
                timestamp: st.latest_timestamp.clone().unwrap_or_else(|| now.clone()),
                is_simulated: true,
            });
        } else if st.battery_percentage < 30.0 {
            alerts.push(EnergyAlert {
                id: format!("alert-low-{}", st.id),
                station_id: st.id.clone(),
                station_name: st.name.clone(),
                alert_type: "low_battery_warning".to_string(),
                severity: "warning".to_string(),
                battery_percentage: st.battery_percentage,
                connectivity_status: st.connectivity_status.clone(),
                message: format!(
                    "Simulated low battery warning ({:.1}%) at {}. Solar generation {:.1} W vs {:.1} W ESP32 load; est. {:.1} hrs backup remaining.",
                    st.battery_percentage, st.name, st.solar_generation_watts, st.energy_consumption_watts, st.estimated_backup_hours
                ),
                timestamp: st.latest_timestamp.clone().unwrap_or_else(|| now.clone()),
                is_simulated: true,
            });
        }

        if st.connectivity_status != "online" {
            alerts.push(EnergyAlert {
                id: format!("alert-conn-{}", st.id),
                station_id: st.id.clone(),
                station_name: st.name.clone(),
                alert_type: "station_connectivity_degraded".to_string(),
                severity: if st.connectivity_status == "offline" {
                    "critical".to_string()
                } else {
                    "warning".to_string()
                },
                battery_percentage: st.battery_percentage,
                connectivity_status: st.connectivity_status.clone(),
                message: format!(
                    "Simulated {} wireless link on {} ({}, RSSI {} dBm). Inspect solar charge controller & LoRa antenna.",
                    st.connectivity_status, st.id, st.connectivity_protocol, st.rssi_dbm
                ),
                timestamp: st.latest_timestamp.clone().unwrap_or_else(|| now.clone()),
                is_simulated: true,
            });
        }
    }
    alerts
}

pub async fn build_energy_overview(
    pool: &SqlitePool,
    sim: SolarSimulationState,
) -> Result<EnergyOverviewResponse> {
    let stations = fetch_solar_stations(pool).await?;
    let alerts = build_energy_alerts(&stations);
    let recent_readings = fetch_energy_readings(pool, None, 320).await?;

    let total_gen: f64 = stations.iter().map(|s| s.solar_generation_watts).sum();
    let total_panel: f64 = stations.iter().map(|s| s.panel_capacity_watts).sum();
    let total_load: f64 = stations.iter().map(|s| s.energy_consumption_watts).sum();
    let total_batt_wh: f64 = stations.iter().map(|s| s.battery_capacity_wh).sum();
    let avg_batt = if stations.is_empty() {
        0.0
    } else {
        stations.iter().map(|s| s.battery_percentage).sum::<f64>() / (stations.len() as f64)
    };
    let avg_backup = if stations.is_empty() {
        0.0
    } else {
        stations.iter().map(|s| s.estimated_backup_hours).sum::<f64>() / (stations.len() as f64)
    };
    let online_stations = stations
        .iter()
        .filter(|s| s.connectivity_status == "online")
        .count();

    Ok(EnergyOverviewResponse {
        module_name: "SolarFlow".to_string(),
        is_simulated: true,
        disclaimer: "SIMULATED SOLARFLOW TELEMETRY — Solar generation, ESP32 load, and battery SoC are synthetic demonstrations isolated from water flow calculations. Do not claim field solar energy savings without physical BMS/pyranometer measurements.".to_string(),
        total_solar_generation_watts: round2(total_gen),
        total_panel_capacity_watts: round2(total_panel),
        total_energy_consumption_watts: round2(total_load),
        avg_battery_percentage: round2(avg_batt),
        avg_estimated_backup_hours: round2(avg_backup),
        total_battery_capacity_wh: round2(total_batt_wh),
        online_stations,
        total_stations: stations.len(),
        low_battery_alerts_count: alerts.len(),
        simulation: sim,
        stations,
        alerts,
        recent_readings,
        updated_at: Utc::now().to_rfc3339(),
    })
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::init_db;

    #[test]
    fn solar_curve_is_zero_at_night_and_positive_at_noon() {
        let sim = SolarSimulationState::default();
        // 02:00 IST = 20:30 UTC previous day
        let night_ts = chrono::DateTime::parse_from_rfc3339("2026-12-19T20:30:00Z")
            .unwrap()
            .with_timezone(&Utc);
        let (gen_night, load_night) = synthetic_solar_output(200.0, 18.0, 0, night_ts, &sim);
        assert_eq!(gen_night, 0.0);
        assert!(load_night > 10.0);

        // 12:30 IST = 07:00 UTC
        let noon_ts = chrono::DateTime::parse_from_rfc3339("2026-12-19T07:00:00Z")
            .unwrap()
            .with_timezone(&Utc);
        let (gen_noon, _) = synthetic_solar_output(200.0, 18.0, 0, noon_ts, &sim);
        assert!(gen_noon > 100.0);
    }

    #[test]
    fn backup_hours_calculation_is_consistent() {
        let hrs = compute_battery_backup_hours(1000.0, 50.0, 20.0);
        // 1000 * 0.5 * 0.85 / 20 = 21.25 -> 21.3 hrs
        assert!((hrs - 21.3).abs() < 0.1);
    }

    #[tokio::test]
    async fn solar_seeding_and_alerts_work_independently() {
        let (pool, topology) =
            init_db("sqlite::memory:", "../data/butibori_synthetic_network.json")
                .await
                .unwrap();
        seed_energy_if_empty(&pool, &topology).await.unwrap();
        let ov = build_energy_overview(&pool, SolarSimulationState::default())
            .await
            .unwrap();
        assert_eq!(ov.stations.len(), 8);
        assert!(!ov.recent_readings.is_empty());
        assert!(ov.low_battery_alerts_count >= 1);
    }
}
