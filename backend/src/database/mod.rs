use anyhow::{Context, Result};
use chrono::{DateTime, Duration, Timelike, Utc};
use serde::Deserialize;
use sqlx::{sqlite::SqlitePoolOptions, Row, SqlitePool};
use std::collections::HashMap;
use std::path::Path;

use crate::models::{
    AllocationEntry, Anomaly, DemandForecast, FlowReading, PumpStationInfo, ReservoirInfo,
    Sensor, Zone,
};

#[derive(Debug, Clone, Deserialize)]
pub struct SeedNetworkFile {
    pub reservoirs: Vec<SeedReservoir>,
    pub pump_stations: Vec<SeedPumpStation>,
    #[serde(default)]
    pub roundabouts: Vec<SeedRoundabout>,
    pub zones: Vec<SeedZone>,
    pub sensors: Vec<SeedSensor>,
    pub pipelines: Vec<SeedPipeline>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedRoundabout {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub kind: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedReservoir {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub capacity_m3: f64,
    pub base_supply_m3_hr: f64,
    pub status: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedPumpStation {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub rated_flow_m3_hr: f64,
    pub status: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedZone {
    pub id: String,
    pub code: String,
    pub name: String,
    pub population_estimate: i64,
    pub priority_weight: f64,
    pub minimum_service_requirement: f64,
    pub tank_capacity_m3: f64,
    pub center: [f64; 2],
    pub polygon: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedSensor {
    pub id: String,
    pub zone_id: String,
    pub name: String,
    pub sensor_type: String,
    pub unit: String,
    pub status: String,
    pub latitude: f64,
    pub longitude: f64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SeedPipeline {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub zone_id: String,
    pub coordinates: Vec<[f64; 2]>,
}

pub fn load_seed_topology(path: &str) -> Result<SeedNetworkFile> {
    let candidates = [
        path.to_string(),
        "data/butibori_synthetic_network.json".to_string(),
        "../data/butibori_synthetic_network.json".to_string(),
    ];
    for p in &candidates {
        if Path::new(p).exists() {
            let content = std::fs::read_to_string(p)
                .with_context(|| format!("Failed reading seed topology from {p}"))?;
            let clean = content.trim_start_matches('\u{feff}');
            let parsed: SeedNetworkFile = serde_json::from_str(clean)
                .with_context(|| format!("Failed parsing seed topology JSON from {p}"))?;
            return Ok(parsed);
        }
    }
    anyhow::bail!("Could not locate butibori_synthetic_network.json in expected paths");
}

pub async fn init_db(database_url: &str, seed_path: &str) -> Result<(SqlitePool, SeedNetworkFile)> {
    // Ensure parent directory exists for SQLite file
    if let Some(file_part) = database_url.strip_prefix("sqlite://") {
        let clean = file_part.split('?').next().unwrap_or(file_part);
        if let Some(parent) = Path::new(clean).parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).ok();
            }
        }
    }

    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect(database_url)
        .await
        .context("Failed to connect to SQLite database")?;

    sqlx::query("PRAGMA journal_mode = WAL;")
        .execute(&pool)
        .await?;
    sqlx::query("PRAGMA foreign_keys = ON;")
        .execute(&pool)
        .await?;
    sqlx::query("PRAGMA busy_timeout = 5000;")
        .execute(&pool)
        .await?;

    create_schema(&pool).await?;
    let topology = load_seed_topology(seed_path)?;
    seed_if_empty(&pool, &topology).await?;

    Ok((pool, topology))
}

async fn create_schema(pool: &SqlitePool) -> Result<()> {
    let stmts = [
        r#"
        CREATE TABLE IF NOT EXISTS zones (
            id TEXT PRIMARY KEY,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            population_estimate INTEGER NOT NULL,
            priority_weight REAL NOT NULL,
            minimum_service_requirement REAL NOT NULL,
            tank_capacity_m3 REAL NOT NULL,
            center_lat REAL NOT NULL,
            center_lng REAL NOT NULL,
            polygon_geojson TEXT NOT NULL
        );
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS sensors (
            id TEXT PRIMARY KEY,
            zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            sensor_type TEXT NOT NULL,
            unit TEXT NOT NULL,
            status TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL
        );
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS flow_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sensor_id TEXT NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
            flow_rate REAL NOT NULL,
            timestamp TEXT NOT NULL,
            is_simulated INTEGER NOT NULL DEFAULT 1
        );
        "#,
        r#"
        CREATE INDEX IF NOT EXISTS idx_flow_readings_sensor_ts
        ON flow_readings(sensor_id, timestamp DESC);
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS demand_forecasts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
            predicted_demand REAL NOT NULL,
            baseline_ma_demand REAL NOT NULL,
            lower_bound REAL NOT NULL,
            upper_bound REAL NOT NULL,
            horizon_type TEXT NOT NULL,
            forecast_timestamp TEXT NOT NULL,
            model_version TEXT NOT NULL,
            is_simulated INTEGER NOT NULL DEFAULT 1
        );
        "#,
        r#"
        CREATE INDEX IF NOT EXISTS idx_forecasts_zone_ts
        ON demand_forecasts(zone_id, forecast_timestamp ASC);
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS anomalies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
            sensor_id TEXT,
            anomaly_type TEXT NOT NULL,
            severity TEXT NOT NULL,
            score REAL NOT NULL,
            description TEXT NOT NULL,
            detected_at TEXT NOT NULL,
            status TEXT NOT NULL
        );
        "#,
        r#"
        CREATE INDEX IF NOT EXISTS idx_anomalies_zone_ts
        ON anomalies(zone_id, detected_at DESC);
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS allocations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT NOT NULL,
            zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
            available_supply REAL NOT NULL,
            requested_demand REAL NOT NULL,
            baseline_proportional_supply REAL NOT NULL,
            allocated_supply REAL NOT NULL,
            unmet_demand REAL NOT NULL,
            priority_weight REAL NOT NULL,
            min_service_requirement REAL NOT NULL,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        "#,
        r#"
        CREATE INDEX IF NOT EXISTS idx_allocations_run
        ON allocations(run_id, created_at DESC);
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS system_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        "#,
    ];

    for stmt in stmts {
        sqlx::query(stmt).execute(pool).await?;
    }
    Ok(())
}

/// Synthetic realistic diurnal demand profile for each illustrative zone in m3/hour
pub fn synthetic_zone_base_demand(zone_id: &str, ts: DateTime<Utc>, anomaly_zone_b: bool) -> (f64, f64, f64) {
    // Convert UTC to IST (+5:30) hour for local municipal diurnal patterns
    let ist = ts + Duration::minutes(330);
    let hour = ist.hour() as f64 + (ist.minute() as f64) / 60.0;

    // Smooth deterministic diurnal curve + subtle harmonic ripple
    let morning_peak = (-(hour - 8.0).powi(2) / 5.5).exp();
    let evening_peak = (-(hour - 19.5).powi(2) / 6.5).exp();
    let daytime_shift = (-(hour - 13.5).powi(2) / 18.0).exp();
    let ripple = 0.03 * (hour * 1.3).sin() + 0.02 * (ts.timestamp() as f64 / 900.0).cos();

    let (base_consumption, loss_ratio) = match zone_id {
        "zone-a" => {
            // Butibori Town & Bus Stand residential + bazaar peaks
            let d = 128.0 + 88.0 * morning_peak + 76.0 * evening_peak + 15.0 * daytime_shift;
            (d * (1.0 + ripple), 0.031)
        }
        "zone-b" => {
            // MIDC Phase I (MDR39 / Bharkas) continuous industrial load
            let d = 148.0 + 98.0 * daytime_shift + 36.0 * morning_peak + 24.0 * evening_peak;
            let loss = if anomaly_zone_b { 0.275 } else { 0.036 };
            (d * (1.0 + ripple), loss)
        }
        "zone-c" => {
            // Takalghat Town residential + peri-urban
            let d = 82.0 + 52.0 * morning_peak + 46.0 * evening_peak + 12.0 * daytime_shift;
            (d * (1.0 + ripple), 0.038)
        }
        "zone-d" => {
            // NH-44 Civil & Hospital Hub (steady essential demand)
            let d = 64.0 + 22.0 * daytime_shift + 14.0 * morning_peak + 12.0 * evening_peak;
            (d * (1.0 + ripple), 0.022)
        }
        "zone-e" => {
            // MIDC Phase II: J-Layout & A/B Sectors (industrial shift curve)
            let d = 112.0 + 72.0 * daytime_shift + 28.0 * morning_peak + 20.0 * evening_peak;
            (d * (1.0 + ripple), 0.034)
        }
        "zone-f" => {
            // MIDC Phase II: Pipri C/D Sectors & B.S.F Area
            let d = 104.0 + 66.0 * daytime_shift + 24.0 * morning_peak + 22.0 * evening_peak;
            (d * (1.0 + ripple), 0.033)
        }
        "zone-g" => {
            // Mandawa & Kanholibara Road Corridor
            let d = 62.0 + 40.0 * morning_peak + 36.0 * evening_peak + 14.0 * daytime_shift;
            (d * (1.0 + ripple), 0.041)
        }
        _ => {
            // Zone H: Kolar & Umred Road East (SH-264)
            let d = 72.0 + 46.0 * morning_peak + 42.0 * evening_peak + 12.0 * daytime_shift;
            (d * (1.0 + ripple), 0.035)
        }
    };

    let outlet_flow = if zone_id == "zone-b" && anomaly_zone_b {
        // Synthetic abnormal distribution divergence on Zone B outlet
        base_consumption * (1.0 + loss_ratio)
    } else {
        base_consumption * (1.0 + loss_ratio)
    };
    let inlet_flow = base_consumption * 1.02 + (hour - 12.0).sin() * 6.0;

    (
        (inlet_flow * 100.0).round() / 100.0,
        (outlet_flow * 100.0).round() / 100.0,
        (base_consumption * 100.0).round() / 100.0,
    )
}

pub async fn seed_if_empty(pool: &SqlitePool, topology: &SeedNetworkFile) -> Result<()> {
    let zone_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM zones")
        .fetch_one(pool)
        .await?;
    let sensor_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sensors")
        .fetch_one(pool)
        .await?;

    if zone_count == (topology.zones.len() as i64)
        && sensor_count == (topology.sensors.len() as i64)
    {
        return Ok(());
    }

    reseed_network(pool, topology).await
}

pub async fn reseed_network(pool: &SqlitePool, topology: &SeedNetworkFile) -> Result<()> {
    let mut tx = pool.begin().await?;

    sqlx::query("DELETE FROM allocations").execute(&mut *tx).await?;
    sqlx::query("DELETE FROM anomalies").execute(&mut *tx).await?;
    sqlx::query("DELETE FROM demand_forecasts").execute(&mut *tx).await?;
    sqlx::query("DELETE FROM flow_readings").execute(&mut *tx).await?;
    sqlx::query("DELETE FROM sensors").execute(&mut *tx).await?;
    sqlx::query("DELETE FROM zones").execute(&mut *tx).await?;

    for z in &topology.zones {
        let poly_json = serde_json::json!({
            "type": "Polygon",
            "coordinates": [z.polygon]
        })
        .to_string();

        sqlx::query(
            r#"
            INSERT INTO zones (
                id, code, name, population_estimate, priority_weight,
                minimum_service_requirement, tank_capacity_m3,
                center_lat, center_lng, polygon_geojson
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            "#,
        )
        .bind(&z.id)
        .bind(&z.code)
        .bind(&z.name)
        .bind(z.population_estimate)
        .bind(z.priority_weight)
        .bind(z.minimum_service_requirement)
        .bind(z.tank_capacity_m3)
        .bind(z.center[1])
        .bind(z.center[0])
        .bind(poly_json)
        .execute(&mut *tx)
        .await?;
    }

    for s in &topology.sensors {
        sqlx::query(
            r#"
            INSERT INTO sensors (id, zone_id, name, sensor_type, unit, status, latitude, longitude)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            "#,
        )
        .bind(&s.id)
        .bind(&s.zone_id)
        .bind(&s.name)
        .bind(&s.sensor_type)
        .bind(&s.unit)
        .bind(&s.status)
        .bind(s.latitude)
        .bind(s.longitude)
        .execute(&mut *tx)
        .await?;
    }

    // Seed 72 hours of hourly readings (oldest 66h) + 24 quarter-hourly points (latest 6h)
    let now = Utc::now();
    let mut timestamps: Vec<DateTime<Utc>> = Vec::with_capacity(96);
    for h in (7..=72).rev() {
        timestamps.push(now - Duration::hours(h));
    }
    for q in (0..24).rev() {
        timestamps.push(now - Duration::minutes(q * 15));
    }

    let mut tank_levels: HashMap<String, f64> = topology
        .zones
        .iter()
        .enumerate()
        .map(|(i, z)| {
            let init = match z.id.as_str() {
                "zone-a" => 76.0,
                "zone-b" => 68.0,
                "zone-c" => 73.0,
                "zone-d" => 84.0,
                _ => 72.0 + ((i % 3) as f64) * 3.0,
            };
            (z.id.clone(), init)
        })
        .collect();

    for (idx, ts) in timestamps.iter().enumerate() {
        let ts_str = ts.to_rfc3339();
        // Inject realistic Zone B flow divergence in the final 4 readings (~last 45 min)
        let inject_b = idx >= timestamps.len().saturating_sub(4);

        for z in &topology.zones {
            let (inlet, outlet, consumption) = synthetic_zone_base_demand(&z.id, *ts, inject_b);
            let level = tank_levels.get_mut(&z.id).unwrap();
            let delta = ((inlet - outlet) * 0.25 / z.tank_capacity_m3) * 100.0;
            *level = (*level + delta).clamp(18.0, 96.0);
            let rounded_level = (*level * 100.0).round() / 100.0;

            for s in topology.sensors.iter().filter(|s| s.zone_id == z.id) {
                let val = match s.sensor_type.as_str() {
                    "inlet_flow" | "reservoir_inlet" => inlet,
                    "tank_level" => rounded_level,
                    "outlet_flow" => outlet,
                    "zone_consumption" => consumption,
                    _ => consumption,
                };
                sqlx::query(
                    "INSERT INTO flow_readings (sensor_id, flow_rate, timestamp, is_simulated) VALUES (?1, ?2, ?3, 1)",
                )
                .bind(&s.id)
                .bind(val)
                .bind(&ts_str)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    // Seed initial anomaly investigation alert for Zone B
    sqlx::query(
        r#"
        INSERT INTO anomalies (zone_id, sensor_id, anomaly_type, severity, score, description, detected_at, status)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
        "#,
    )
    .bind("zone-b")
    .bind("S-B3")
    .bind("distribution_divergence")
    .bind("high")
    .bind(3.42)
    .bind("Synthetic investigation alert: GSR-B outlet flow (S-B3) exceeds downstream MIDC sector meter (S-B4) by ~27.5% above rolling baseline. Field inspection advised; not proof of a physical leak.")
    .bind(now.to_rfc3339())
    .bind("open")
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn fetch_zones(pool: &SqlitePool) -> Result<Vec<Zone>> {
    let rows = sqlx::query(
        r#"
        SELECT id, code, name, population_estimate, priority_weight,
               minimum_service_requirement, tank_capacity_m3,
               center_lat, center_lng, polygon_geojson
        FROM zones
        ORDER BY id ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let poly_str: String = r.get("polygon_geojson");
        let poly_val: serde_json::Value =
            serde_json::from_str(&poly_str).unwrap_or(serde_json::json!({}));
        out.push(Zone {
            id: r.get("id"),
            code: r.get("code"),
            name: r.get("name"),
            population_estimate: r.get("population_estimate"),
            priority_weight: r.get("priority_weight"),
            minimum_service_requirement: r.get("minimum_service_requirement"),
            tank_capacity_m3: r.get("tank_capacity_m3"),
            center_lat: r.get("center_lat"),
            center_lng: r.get("center_lng"),
            polygon_geojson: poly_val,
            is_synthetic: true,
        });
    }
    Ok(out)
}

pub async fn fetch_sensors_with_latest(pool: &SqlitePool) -> Result<Vec<Sensor>> {
    let rows = sqlx::query(
        r#"
        SELECT s.id, s.zone_id, s.name, s.sensor_type, s.unit, s.status, s.latitude, s.longitude,
               fr.flow_rate AS latest_value, fr.timestamp AS latest_timestamp
        FROM sensors s
        LEFT JOIN flow_readings fr ON fr.id = (
            SELECT id FROM flow_readings
            WHERE sensor_id = s.id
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
        .map(|r| Sensor {
            id: r.get("id"),
            zone_id: r.get("zone_id"),
            name: r.get("name"),
            sensor_type: r.get("sensor_type"),
            unit: r.get("unit"),
            status: r.get("status"),
            latitude: r.get("latitude"),
            longitude: r.get("longitude"),
            latest_value: r.try_get("latest_value").ok(),
            latest_timestamp: r.try_get("latest_timestamp").ok(),
            is_simulated: true,
        })
        .collect())
}

pub async fn fetch_readings(
    pool: &SqlitePool,
    zone_id: Option<&str>,
    sensor_id: Option<&str>,
    limit: i64,
) -> Result<Vec<FlowReading>> {
    let rows = sqlx::query(
        r#"
        SELECT fr.id, fr.sensor_id, s.zone_id, s.name AS sensor_name,
               s.sensor_type, s.unit, fr.flow_rate, fr.timestamp, fr.is_simulated
        FROM flow_readings fr
        JOIN sensors s ON s.id = fr.sensor_id
        WHERE (?1 IS NULL OR s.zone_id = ?1)
          AND (?2 IS NULL OR fr.sensor_id = ?2)
        ORDER BY fr.timestamp DESC, fr.id DESC
        LIMIT ?3
        "#,
    )
    .bind(zone_id)
    .bind(sensor_id)
    .bind(limit)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| FlowReading {
            id: r.get("id"),
            sensor_id: r.get("sensor_id"),
            zone_id: r.try_get("zone_id").ok(),
            sensor_name: r.try_get("sensor_name").ok(),
            sensor_type: r.try_get("sensor_type").ok(),
            unit: r.try_get("unit").ok(),
            flow_rate: r.get("flow_rate"),
            timestamp: r.get("timestamp"),
            is_simulated: r.get::<i64, _>("is_simulated") != 0,
        })
        .collect())
}

pub async fn fetch_anomalies(pool: &SqlitePool, limit: i64) -> Result<Vec<Anomaly>> {
    let rows = sqlx::query(
        r#"
        SELECT a.id, a.zone_id, z.name AS zone_name, a.sensor_id, a.anomaly_type,
               a.severity, a.score, a.description, a.detected_at, a.status
        FROM anomalies a
        LEFT JOIN zones z ON z.id = a.zone_id
        ORDER BY a.detected_at DESC, a.id DESC
        LIMIT ?1
        "#,
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| Anomaly {
            id: r.get("id"),
            zone_id: r.get("zone_id"),
            zone_name: r.try_get("zone_name").ok(),
            sensor_id: r.try_get("sensor_id").ok(),
            anomaly_type: r.get("anomaly_type"),
            severity: r.get("severity"),
            score: r.get("score"),
            description: r.get("description"),
            detected_at: r.get("detected_at"),
            status: r.get("status"),
            is_simulated: true,
        })
        .collect())
}

pub async fn fetch_forecasts(pool: &SqlitePool, horizon: Option<&str>) -> Result<Vec<DemandForecast>> {
    let rows = sqlx::query(
        r#"
        SELECT df.id, df.zone_id, z.name AS zone_name, df.predicted_demand,
               df.baseline_ma_demand, df.lower_bound, df.upper_bound,
               df.horizon_type, df.forecast_timestamp, df.model_version, df.is_simulated
        FROM demand_forecasts df
        LEFT JOIN zones z ON z.id = df.zone_id
        WHERE (?1 IS NULL OR df.horizon_type = ?1)
        ORDER BY df.forecast_timestamp ASC, df.zone_id ASC
        "#,
    )
    .bind(horizon)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| DemandForecast {
            id: r.get("id"),
            zone_id: r.get("zone_id"),
            zone_name: r.try_get("zone_name").ok(),
            predicted_demand: r.get("predicted_demand"),
            baseline_ma_demand: r.get("baseline_ma_demand"),
            lower_bound: r.get("lower_bound"),
            upper_bound: r.get("upper_bound"),
            horizon_type: r.get("horizon_type"),
            forecast_timestamp: r.get("forecast_timestamp"),
            model_version: r.get("model_version"),
            is_simulated: r.get::<i64, _>("is_simulated") != 0,
        })
        .collect())
}

pub async fn fetch_allocations(pool: &SqlitePool, limit: i64) -> Result<Vec<AllocationEntry>> {
    let rows = sqlx::query(
        r#"
        SELECT al.id, al.run_id, al.zone_id, z.name AS zone_name, al.available_supply,
               al.requested_demand, al.baseline_proportional_supply, al.allocated_supply,
               al.unmet_demand, al.priority_weight, al.min_service_requirement, al.notes, al.created_at
        FROM allocations al
        LEFT JOIN zones z ON z.id = al.zone_id
        ORDER BY al.created_at DESC, al.id ASC
        LIMIT ?1
        "#,
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| {
            let req: f64 = r.get("requested_demand");
            let alloc: f64 = r.get("allocated_supply");
            let base: f64 = r.get("baseline_proportional_supply");
            let coverage_pct = if req > 0.001 {
                ((alloc / req) * 100.0).min(100.0)
            } else {
                100.0
            };
            AllocationEntry {
                id: r.get("id"),
                run_id: r.get("run_id"),
                zone_id: r.get("zone_id"),
                zone_name: r.try_get("zone_name").ok(),
                available_supply: r.get("available_supply"),
                requested_demand: req,
                baseline_proportional_supply: base,
                allocated_supply: alloc,
                unmet_demand: r.get("unmet_demand"),
                baseline_unmet_demand: (req - base).max(0.0),
                priority_weight: r.get("priority_weight"),
                min_service_requirement: r.get("min_service_requirement"),
                coverage_pct: (coverage_pct * 10.0).round() / 10.0,
                notes: r.get("notes"),
                created_at: r.get("created_at"),
            }
        })
        .collect())
}

pub fn build_reservoirs_and_pumps(
    topology: &SeedNetworkFile,
    total_supply: f64,
    shortage_mode: bool,
) -> (Vec<ReservoirInfo>, Vec<PumpStationInfo>) {
    let base_sum: f64 = topology
        .reservoirs
        .iter()
        .map(|r| r.base_supply_m3_hr)
        .sum::<f64>()
        .max(1.0);
    let ratio = total_supply / base_sum;

    let reservoirs = topology
        .reservoirs
        .iter()
        .map(|r| ReservoirInfo {
            id: r.id.clone(),
            name: r.name.clone(),
            latitude: r.latitude,
            longitude: r.longitude,
            capacity_m3: r.capacity_m3,
            current_supply_m3_hr: (r.base_supply_m3_hr * ratio * 10.0).round() / 10.0,
            status: if shortage_mode {
                "warning".to_string()
            } else {
                r.status.clone()
            },
            is_synthetic: true,
        })
        .collect();

    let pumps = topology
        .pump_stations
        .iter()
        .map(|p| PumpStationInfo {
            id: p.id.clone(),
            name: p.name.clone(),
            latitude: p.latitude,
            longitude: p.longitude,
            rated_flow_m3_hr: p.rated_flow_m3_hr,
            current_flow_m3_hr: ((p.rated_flow_m3_hr * 0.72 * ratio).min(p.rated_flow_m3_hr) * 10.0)
                .round()
                / 10.0,
            status: p.status.clone(),
            is_synthetic: true,
        })
        .collect();

    (reservoirs, pumps)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::anomaly::run_anomaly_detection;
    use crate::forecasting::run_demand_forecasting;
    use crate::optimisation::{solve_water_allocation, ZoneAllocationInput};

    #[tokio::test]
    async fn end_to_end_seed_forecast_anomaly_and_lp() {
        let (pool, topology) = init_db("sqlite::memory:", "../data/butibori_synthetic_network.json")
            .await
            .expect("init_db in-memory should succeed");

        let zones = fetch_zones(&pool).await.unwrap();
        assert_eq!(zones.len(), 8);

        let sensors = fetch_sensors_with_latest(&pool).await.unwrap();
        assert_eq!(sensors.len(), 32);

        let forecast = run_demand_forecasting(&pool).await.unwrap();
        assert!(!forecast.forecasts.is_empty());
        assert_eq!(forecast.evaluations.len(), 8);
        for ev in &forecast.evaluations {
            assert!(ev.regression_mae >= 0.0);
            assert!(ev.holdout_points >= 4);
        }

        let _ = run_anomaly_detection(&pool).await.unwrap();
        let anomalies = fetch_anomalies(&pool, 20).await.unwrap();
        assert!(!anomalies.is_empty());

        let lp_inputs: Vec<ZoneAllocationInput> = zones
            .iter()
            .map(|z| ZoneAllocationInput {
                zone_id: z.id.clone(),
                zone_name: z.name.clone(),
                requested_demand: 150.0,
                priority_weight: z.priority_weight,
                min_service_requirement: z.minimum_service_requirement,
            })
            .collect();
        let run = solve_water_allocation(900.0, &lp_inputs).unwrap();
        assert!(run.total_allocated_supply <= 900.01);
        assert_eq!(topology.sensors.len(), 32);
    }
}
