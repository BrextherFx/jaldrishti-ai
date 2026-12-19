use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::energy::{EnergyOverviewResponse, SolarStation};
use crate::hydraulics::HydraulicsAnalysisResponse;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Zone {
    pub id: String,
    pub code: String,
    pub name: String,
    pub population_estimate: i64,
    pub priority_weight: f64,
    pub minimum_service_requirement: f64,
    pub tank_capacity_m3: f64,
    pub center_lat: f64,
    pub center_lng: f64,
    pub polygon_geojson: serde_json::Value,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ZoneSummary {
    #[serde(flatten)]
    pub zone: Zone,
    pub current_inlet_flow: f64,
    pub current_outlet_flow: f64,
    pub current_consumption: f64,
    pub tank_level_pct: f64,
    pub predicted_demand: f64,
    pub allocated_supply: f64,
    pub unmet_demand: f64,
    pub distribution_loss_pct: f64,
    pub status: String, // "normal" | "warning" | "critical"
    pub active_anomalies: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Sensor {
    pub id: String,
    pub zone_id: String,
    pub name: String,
    pub sensor_type: String,
    pub unit: String,
    pub status: String,
    pub latitude: f64,
    pub longitude: f64,
    pub latest_value: Option<f64>,
    pub latest_timestamp: Option<String>,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct FlowReading {
    pub id: i64,
    pub sensor_id: String,
    pub zone_id: Option<String>,
    pub sensor_name: Option<String>,
    pub sensor_type: Option<String>,
    pub unit: Option<String>,
    pub flow_rate: f64,
    pub timestamp: String,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DemandForecast {
    pub id: i64,
    pub zone_id: String,
    pub zone_name: Option<String>,
    pub predicted_demand: f64,
    pub baseline_ma_demand: f64,
    pub lower_bound: f64,
    pub upper_bound: f64,
    pub horizon_type: String,
    pub forecast_timestamp: String,
    pub model_version: String,
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ForecastEvaluation {
    pub zone_id: String,
    pub zone_name: String,
    pub regression_mae: f64,
    pub regression_rmse: f64,
    pub regression_mape: f64,
    pub moving_avg_mae: f64,
    pub moving_avg_rmse: f64,
    pub moving_avg_mape: f64,
    pub holdout_points: usize,
    pub model_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ForecastResponse {
    pub is_synthetic: bool,
    pub note: String,
    pub forecasts: Vec<DemandForecast>,
    pub evaluations: Vec<ForecastEvaluation>,
    pub historical_comparison: Vec<HistoricalVsPredictedPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct HistoricalVsPredictedPoint {
    pub zone_id: String,
    pub timestamp: String,
    pub observed_measured: Option<f64>,
    pub moving_average_estimate: f64,
    pub regression_estimate: f64,
    pub is_forecast: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Anomaly {
    pub id: i64,
    pub zone_id: String,
    pub zone_name: Option<String>,
    pub sensor_id: Option<String>,
    pub anomaly_type: String,
    pub severity: String, // "low" | "medium" | "high" | "critical"
    pub score: f64,
    pub description: String,
    pub detected_at: String,
    pub status: String, // "open" | "investigating" | "resolved" | "dismissed"
    pub is_simulated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AllocationEntry {
    pub id: i64,
    pub run_id: String,
    pub zone_id: String,
    pub zone_name: Option<String>,
    pub available_supply: f64,
    pub requested_demand: f64,
    pub baseline_proportional_supply: f64,
    pub allocated_supply: f64,
    pub unmet_demand: f64,
    pub baseline_unmet_demand: f64,
    pub priority_weight: f64,
    pub min_service_requirement: f64,
    pub coverage_pct: f64,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AllocationRunResponse {
    pub run_id: String,
    pub available_supply: f64,
    pub total_requested_demand: f64,
    pub total_allocated_supply: f64,
    pub total_unmet_demand: f64,
    pub baseline_total_unmet_demand: f64,
    pub weighted_unmet_before: f64,
    pub weighted_unmet_after: f64,
    pub solver_status: String,
    pub minimum_service_feasible: bool,
    pub explanation: String,
    pub allocations: Vec<AllocationEntry>,
    pub is_synthetic: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ZoneAllocationOverride {
    pub zone_id: String,
    pub priority_weight: Option<f64>,
    pub minimum_service_requirement: Option<f64>,
    pub requested_demand: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct OptimiseAllocationRequest {
    pub available_supply: Option<f64>,
    pub zones: Option<Vec<ZoneAllocationOverride>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ReservoirInfo {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub capacity_m3: f64,
    pub current_supply_m3_hr: f64,
    pub status: String,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PumpStationInfo {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub rated_flow_m3_hr: f64,
    pub current_flow_m3_hr: f64,
    pub status: String,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PipelineInfo {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub zone_id: String,
    pub flow_m3_hr: f64,
    pub status: String,
    pub coordinates: Vec<[f64; 2]>,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RoundaboutInfo {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulationStatus {
    pub running: bool,
    pub shortage_mode: bool,
    pub shortage_factor: f64,
    pub zone_b_anomaly_injected: bool,
    pub available_supply_m3_hr: f64,
    pub tick_count: u64,
    pub simulated_clock: String,
    pub is_synthetic: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DashboardOverview {
    pub is_synthetic: bool,
    pub disclaimer: String,
    pub available_water_supply_m3_hr: f64,
    pub total_predicted_demand_m3_hr: f64,
    pub total_consumption_m3_hr: f64,
    pub total_allocated_supply_m3_hr: f64,
    pub total_unmet_demand_m3_hr: f64,
    pub active_distribution_zones: usize,
    pub network_health_score: f64,
    pub active_anomalies_count: i64,
    pub critical_anomalies_count: i64,
    pub avg_tank_level_pct: f64,
    pub simulation: SimulationStatus,
    pub zones: Vec<ZoneSummary>,
    pub sensors: Vec<Sensor>,
    pub reservoirs: Vec<ReservoirInfo>,
    pub pump_stations: Vec<PumpStationInfo>,
    pub pipelines: Vec<PipelineInfo>,
    pub roundabouts: Vec<RoundaboutInfo>,
    pub solar_stations: Vec<SolarStation>,
    pub hydraulics: HydraulicsAnalysisResponse,
    pub recent_alerts: Vec<Anomaly>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulationControlRequest {
    pub shortage_mode: Option<bool>,
    pub shortage_factor: Option<f64>,
    pub zone_b_anomaly_injected: Option<bool>,
    pub available_supply_m3_hr: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UpdateAnomalyStatusRequest {
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AiStatusResponse {
    pub connected: bool,
    pub provider: String,
    pub base_url: String,
    pub active_model: String,
    pub available_models: Vec<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AiChatRequest {
    pub message: String,
    pub history: Option<Vec<ChatMessage>>,
    pub model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ReportsSummaryResponse {
    pub generated_at: String,
    pub is_synthetic: bool,
    pub disclaimer: String,
    pub daily_supply_m3: f64,
    pub daily_demand_m3: f64,
    pub daily_consumption_m3: f64,
    pub daily_unmet_m3: f64,
    pub zones: Vec<ZoneSummary>,
    pub forecasts: Vec<DemandForecast>,
    pub anomalies: Vec<Anomaly>,
    pub allocations: Vec<AllocationEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SettingsPayload {
    pub lm_studio_base_url: String,
    pub lm_studio_model: String,
    pub lm_studio_temperature: f32,
    pub lm_studio_max_tokens: u32,
    pub simulation_interval_ms: u64,
    pub available_supply_m3_hr: f64,
    pub shortage_mode: bool,
    pub shortage_factor: f64,
    pub zone_b_anomaly_injected: bool,
    pub carto_api_key_configured: bool,
    pub carto_api_key_override: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event", content = "data")]
pub enum WsLiveEvent {
    #[serde(rename = "flow_updated")]
    FlowUpdated {
        timestamp: String,
        tick: u64,
        available_supply_m3_hr: f64,
        total_consumption_m3_hr: f64,
        total_predicted_demand_m3_hr: f64,
        network_health_score: f64,
        zones: Vec<ZoneSummary>,
        sensors: Vec<Sensor>,
        pipelines: Vec<PipelineInfo>,
    },
    #[serde(rename = "tank_updated")]
    TankUpdated {
        timestamp: String,
        tanks: Vec<TankSnapshot>,
    },
    #[serde(rename = "anomaly_detected")]
    AnomalyDetected {
        timestamp: String,
        anomaly: Anomaly,
    },
    #[serde(rename = "allocation_updated")]
    AllocationUpdated {
        timestamp: String,
        run: AllocationRunResponse,
    },
    #[serde(rename = "system_status")]
    SystemStatus {
        timestamp: String,
        simulation: SimulationStatus,
        lm_studio_connected: bool,
    },
    #[serde(rename = "hydraulics_updated")]
    HydraulicsUpdated {
        timestamp: String,
        hydraulics: HydraulicsAnalysisResponse,
    },
    #[serde(rename = "energy_updated")]
    EnergyUpdated {
        timestamp: String,
        overview: EnergyOverviewResponse,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct TankSnapshot {
    pub zone_id: String,
    pub sensor_id: String,
    pub tank_level_pct: f64,
    pub capacity_m3: f64,
}
