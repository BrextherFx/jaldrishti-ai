export type ZoneStatus = 'normal' | 'warning' | 'critical'

export interface Zone {
  id: string
  code: string
  name: string
  population_estimate: number
  priority_weight: number
  minimum_service_requirement: number
  tank_capacity_m3: number
  center_lat: number
  center_lng: number
  polygon_geojson: {
    type: string
    coordinates: number[][][]
  }
  is_synthetic: boolean
}

export interface ZoneSummary extends Zone {
  current_inlet_flow: number
  current_outlet_flow: number
  current_consumption: number
  tank_level_pct: number
  predicted_demand: number
  allocated_supply: number
  unmet_demand: number
  distribution_loss_pct: number
  status: ZoneStatus
  active_anomalies: number
}

export interface Sensor {
  id: string
  zone_id: string
  name: string
  sensor_type: 'inlet_flow' | 'reservoir_inlet' | 'tank_level' | 'outlet_flow' | 'zone_consumption' | string
  unit: string
  status: string
  latitude: number
  longitude: number
  latest_value: number | null
  latest_timestamp: string | null
  is_simulated: boolean
}

export interface FlowReading {
  id: number
  sensor_id: string
  zone_id: string | null
  sensor_name: string | null
  sensor_type: string | null
  unit: string | null
  flow_rate: number
  timestamp: string
  is_simulated: boolean
}

export interface DemandForecast {
  id: number
  zone_id: string
  zone_name: string | null
  predicted_demand: number
  baseline_ma_demand: number
  lower_bound: number
  upper_bound: number
  horizon_type: 'hourly' | 'daily' | string
  forecast_timestamp: string
  model_version: string
  is_simulated: boolean
}

export interface ForecastEvaluation {
  zone_id: string
  zone_name: string
  regression_mae: number
  regression_rmse: number
  regression_mape: number
  moving_avg_mae: number
  moving_avg_rmse: number
  moving_avg_mape: number
  holdout_points: number
  model_version: string
}

export interface HistoricalVsPredictedPoint {
  zone_id: string
  timestamp: string
  observed_measured: number | null
  moving_average_estimate: number
  regression_estimate: number
  is_forecast: boolean
}

export interface ForecastResponse {
  is_synthetic: boolean
  note: string
  forecasts: DemandForecast[]
  evaluations: ForecastEvaluation[]
  historical_comparison: HistoricalVsPredictedPoint[]
}

export interface Anomaly {
  id: number
  zone_id: string
  zone_name: string | null
  sensor_id: string | null
  anomaly_type: string
  severity: 'low' | 'medium' | 'high' | 'critical' | string
  score: number
  description: string
  detected_at: string
  status: 'open' | 'investigating' | 'resolved' | 'dismissed' | string
  is_simulated: boolean
}

export interface AllocationEntry {
  id: number
  run_id: string
  zone_id: string
  zone_name: string | null
  available_supply: number
  requested_demand: number
  baseline_proportional_supply: number
  allocated_supply: number
  unmet_demand: number
  baseline_unmet_demand: number
  priority_weight: number
  min_service_requirement: number
  coverage_pct: number
  notes: string
  created_at: string
}

export interface AllocationRunResponse {
  run_id: string
  available_supply: number
  total_requested_demand: number
  total_allocated_supply: number
  total_unmet_demand: number
  baseline_total_unmet_demand: number
  weighted_unmet_before: number
  weighted_unmet_after: number
  solver_status: string
  minimum_service_feasible: boolean
  explanation: string
  allocations: AllocationEntry[]
  is_synthetic: boolean
  created_at: string
}

export interface ReservoirInfo {
  id: string
  name: string
  latitude: number
  longitude: number
  capacity_m3: number
  current_supply_m3_hr: number
  status: string
  is_synthetic: boolean
}

export interface PumpStationInfo {
  id: string
  name: string
  latitude: number
  longitude: number
  rated_flow_m3_hr: number
  current_flow_m3_hr: number
  status: string
  is_synthetic: boolean
}

export interface PipelineInfo {
  id: string
  name: string
  kind: 'transmission' | 'primary' | 'secondary' | string
  zone_id: string
  flow_m3_hr: number
  status: ZoneStatus | string
  coordinates: [number, number][]
  is_synthetic: boolean
}

export interface SolarStation {
  id: string
  name: string
  zone_id: string
  latitude: number
  longitude: number
  panel_capacity_watts: number
  battery_capacity_wh: number
  controller_type: string
  connectivity_protocol: string
  connectivity_status: 'online' | 'intermittent' | 'offline' | string
  rssi_dbm: number
  status: ZoneStatus | string
  solar_generation_watts: number
  battery_percentage: number
  energy_consumption_watts: number
  estimated_backup_hours: number
  net_power_watts: number
  solar_efficiency_pct: number
  latest_timestamp: string | null
  hardware_modules: string[]
  is_simulated: boolean
}

export interface EnergyReading {
  id: number
  station_id: string
  station_name: string | null
  solar_generation_watts: number
  battery_percentage: number
  energy_consumption_watts: number
  timestamp: string
  is_simulated: boolean
}

export interface EnergyAlert {
  id: string
  station_id: string
  station_name: string
  alert_type: string
  severity: 'warning' | 'critical' | string
  battery_percentage: number
  connectivity_status: string
  message: string
  timestamp: string
  is_simulated: boolean
}

export interface SolarSimulationState {
  night_override: boolean
  low_battery_demo: boolean
  cloud_attenuation: number
}

export interface SimulateEnergyRequest {
  night_override?: boolean
  low_battery_demo?: boolean
  cloud_attenuation?: number
}

export interface EnergyOverviewResponse {
  module_name: string
  is_simulated: boolean
  disclaimer: string
  total_solar_generation_watts: number
  total_panel_capacity_watts: number
  total_energy_consumption_watts: number
  avg_battery_percentage: number
  avg_estimated_backup_hours: number
  total_battery_capacity_wh: number
  online_stations: number
  total_stations: number
  low_battery_alerts_count: number
  simulation: SolarSimulationState
  stations: SolarStation[]
  alerts: EnergyAlert[]
  recent_readings: EnergyReading[]
  updated_at: string
}

export interface SolarStationDetailResponse {
  station: SolarStation
  readings: EnergyReading[]
  alerts: EnergyAlert[]
  is_simulated: boolean
}

export interface RoundaboutInfo {
  id: string
  name: string
  latitude: number
  longitude: number
  kind: 'roundabout' | 'junction' | string
}

export interface SimulationStatus {
  running: boolean
  shortage_mode: boolean
  shortage_factor: number
  zone_b_anomaly_injected: boolean
  available_supply_m3_hr: number
  tick_count: number
  simulated_clock: string
  is_synthetic: boolean
}

export interface PipelineLeakAnalysis {
  pipe_id: string
  pipe_name: string
  zone_id: string
  kind: string
  material: string
  length_m: number
  diameter_mm: number
  friction_factor_f: number
  wave_speed_c_m_s: number

  upstream_flow_m3_hr: number
  downstream_flow_m3_hr: number
  continuity_delta_q_m3_hr: number
  flow_loss_pct: number
  velocity_in_m_s: number
  velocity_out_m_s: number

  upstream_pressure_kpa: number
  downstream_pressure_kpa: number
  measured_pressure_drop_kpa: number
  darcy_head_loss_m: number
  darcy_expected_drop_kpa: number
  excess_pressure_drop_kpa: number
  bernoulli_head_up_m: number
  bernoulli_head_down_m: number
  energy_head_loss_m: number

  acoustic_delta_t_ms: number
  estimated_leak_distance_m: number
  distance_from_sensor_b_m: number
  leak_position_ratio: number
  leak_latitude: number | null
  leak_longitude: number | null

  status: ZoneStatus | string
  suspected_leak: boolean
  confidence_pct: number
  summary: string
  is_synthetic: boolean
}

export interface HydraulicsAnalysisResponse {
  is_synthetic: boolean
  disclaimer: string
  suspected_leaks_count: number
  max_excess_pressure_drop_kpa: number
  total_continuity_loss_m3_hr: number
  segments: PipelineLeakAnalysis[]
  analyzed_at: string
}

export interface SimulateLeakRequest {
  pipe_id: string
  active: boolean
  delta_t_ms?: number
  wave_speed_c_m_s?: number
  leak_loss_pct?: number
}

export interface DashboardOverview {
  is_synthetic: boolean
  disclaimer: string
  available_water_supply_m3_hr: number
  total_predicted_demand_m3_hr: number
  total_consumption_m3_hr: number
  total_allocated_supply_m3_hr: number
  total_unmet_demand_m3_hr: number
  active_distribution_zones: number
  network_health_score: number
  active_anomalies_count: number
  critical_anomalies_count: number
  avg_tank_level_pct: number
  simulation: SimulationStatus
  zones: ZoneSummary[]
  sensors: Sensor[]
  reservoirs: ReservoirInfo[]
  pump_stations: PumpStationInfo[]
  pipelines: PipelineInfo[]
  roundabouts: RoundaboutInfo[]
  solar_stations: SolarStation[]
  hydraulics: HydraulicsAnalysisResponse
  recent_alerts: Anomaly[]
  updated_at: string
}

export interface ZoneDetailResponse {
  zone: ZoneSummary
  sensors: Sensor[]
  recent_readings: FlowReading[]
  anomalies: Anomaly[]
}

export interface AiStatusResponse {
  connected: boolean
  provider: string
  base_url: string
  active_model: string
  available_models: string[]
  message: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  mode?: 'lm_studio' | 'fallback'
  model?: string
  timestamp?: string
}

export interface ReportsSummaryResponse {
  generated_at: string
  is_synthetic: boolean
  disclaimer: string
  daily_supply_m3: number
  daily_demand_m3: number
  daily_consumption_m3: number
  daily_unmet_m3: number
  zones: ZoneSummary[]
  forecasts: DemandForecast[]
  anomalies: Anomaly[]
  allocations: AllocationEntry[]
}

export interface SettingsPayload {
  lm_studio_base_url: string
  lm_studio_model: string
  lm_studio_temperature: number
  lm_studio_max_tokens: number
  simulation_interval_ms: number
  available_supply_m3_hr: number
  shortage_mode: boolean
  shortage_factor: number
  zone_b_anomaly_injected: boolean
  carto_api_key_configured: boolean
  carto_api_key_override?: string | null
}

export interface ZoneAllocationOverride {
  zone_id: string
  priority_weight?: number
  minimum_service_requirement?: number
  requested_demand?: number
}

export interface OptimiseAllocationRequest {
  available_supply?: number
  zones?: ZoneAllocationOverride[]
}
