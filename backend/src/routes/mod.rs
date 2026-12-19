use async_stream::stream;
use axum::{
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
    routing::{get, patch, post, put},
    Json, Router,
};
use futures::StreamExt;
use polars::prelude::*;
use serde::{Deserialize, Serialize};
use std::convert::Infallible;
use std::sync::atomic::Ordering;
use utoipa::{OpenApi, ToSchema};

use crate::analytics::{build_dashboard_overview, build_reports_summary, build_zone_summaries};
use crate::anomaly::run_anomaly_detection;
use crate::database::{
    fetch_allocations, fetch_anomalies, fetch_forecasts, fetch_readings, fetch_sensors_with_latest,
};
use crate::energy::{
    build_energy_alerts, build_energy_overview, fetch_energy_readings, fetch_solar_stations,
    tick_energy_simulation, EnergyAlert, EnergyOverviewResponse, EnergyReading,
    SimulateEnergyRequest, SolarSimulationState, SolarStation, SolarStationDetailResponse,
};
use crate::forecasting::run_demand_forecasting;
use crate::hydraulics::{
    analyze_pipeline_hydraulics, HydraulicsAnalysisResponse, LeakOverride, PipelineLeakAnalysis,
    SimulateLeakRequest,
};
use crate::llm::{
    build_offline_fallback_reply, build_validated_system_context, check_lm_studio_status,
    send_chat_stream_request,
};
use crate::models::{
    AiChatRequest, AiStatusResponse, AllocationEntry, AllocationRunResponse, Anomaly,
    DashboardOverview, FlowReading, ForecastResponse, OptimiseAllocationRequest,
    ReportsSummaryResponse, RoundaboutInfo, Sensor, SettingsPayload, SimulationControlRequest,
    SimulationStatus, UpdateAnomalyStatusRequest, WsLiveEvent, ZoneSummary,
};
use crate::optimisation::{solve_water_allocation, ZoneAllocationInput};
use crate::simulation::{persist_allocation_run, reset_simulation, simulation_tick};
use crate::services::AppState;

#[derive(Debug, Serialize, ToSchema)]
pub struct ApiError {
    pub error: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthResponse {
    pub status: String,
    pub service: String,
    pub is_synthetic: bool,
}

#[derive(Debug, Deserialize)]
pub struct ReadingsQuery {
    pub zone_id: Option<String>,
    pub sensor_id: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct ForecastQuery {
    pub horizon: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct EnergyReadingsQuery {
    pub station_id: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ZoneDetailResponse {
    pub zone: ZoneSummary,
    pub sensors: Vec<Sensor>,
    pub recent_readings: Vec<FlowReading>,
    pub anomalies: Vec<Anomaly>,
}

#[derive(OpenApi)]
#[openapi(
    paths(
        health_check,
        get_dashboard_overview,
        get_zones,
        get_zone_detail,
        get_monitoring_readings,
        start_simulation,
        stop_simulation,
        reset_sim_handler,
        control_simulation,
        get_forecast,
        run_forecast,
        get_anomalies,
        detect_anomalies,
        update_anomaly_status,
        optimise_allocation,
        get_allocation_history,
        get_ai_status,
        get_ai_models,
        get_reports_summary,
        get_hydraulics_leaks,
        simulate_hydraulic_leak,
        get_energy_overview,
        get_energy_stations,
        get_energy_station_detail,
        get_energy_readings,
        get_energy_alerts,
        simulate_energy,
        get_settings,
        update_settings
    ),
    components(schemas(
        HealthResponse,
        ApiError,
        DashboardOverview,
        ZoneSummary,
        ZoneDetailResponse,
        Sensor,
        FlowReading,
        ForecastResponse,
        Anomaly,
        AllocationRunResponse,
        AllocationEntry,
        OptimiseAllocationRequest,
        SimulationStatus,
        SimulationControlRequest,
        UpdateAnomalyStatusRequest,
        AiStatusResponse,
        AiChatRequest,
        ReportsSummaryResponse,
        RoundaboutInfo,
        HydraulicsAnalysisResponse,
        PipelineLeakAnalysis,
        SimulateLeakRequest,
        LeakOverride,
        EnergyOverviewResponse,
        SolarStation,
        SolarStationDetailResponse,
        EnergyReading,
        EnergyAlert,
        SolarSimulationState,
        SimulateEnergyRequest,
        SettingsPayload
    )),
    tags(
        (name = "JalFlow AI", description = "Municipal Water Distribution Intelligence API (PS 1.2 Butibori Nagar Parishad — Synthetic Demo)")
    )
)]
pub struct ApiDoc;

pub fn api_router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health_check))
        .route("/dashboard/overview", get(get_dashboard_overview))
        .route("/zones", get(get_zones))
        .route("/zones/{id}", get(get_zone_detail))
        .route("/monitoring/readings", get(get_monitoring_readings))
        .route("/simulation/start", post(start_simulation))
        .route("/simulation/stop", post(stop_simulation))
        .route("/simulation/reset", post(reset_sim_handler))
        .route("/simulation/control", post(control_simulation))
        .route("/forecast", get(get_forecast))
        .route("/forecast/run", post(run_forecast))
        .route("/anomalies", get(get_anomalies))
        .route("/anomalies/detect", post(detect_anomalies))
        .route("/anomalies/{id}/status", patch(update_anomaly_status))
        .route("/allocation/optimise", post(optimise_allocation))
        .route("/allocation/history", get(get_allocation_history))
        .route("/ai/chat", post(ai_chat_stream))
        .route("/ai/status", get(get_ai_status))
        .route("/ai/models", get(get_ai_models))
        .route("/reports/summary", get(get_reports_summary))
        .route("/reports/export.csv", get(export_reports_csv))
        .route("/hydraulics/leaks", get(get_hydraulics_leaks))
        .route("/hydraulics/simulate", post(simulate_hydraulic_leak))
        .route("/energy/overview", get(get_energy_overview))
        .route("/energy/stations", get(get_energy_stations))
        .route("/energy/stations/{id}", get(get_energy_station_detail))
        .route("/energy/readings", get(get_energy_readings))
        .route("/energy/alerts", get(get_energy_alerts))
        .route("/energy/simulate", post(simulate_energy))
        .route("/map/tiles/{z}/{x}/{y}", get(proxy_carto_tile))
        .route("/settings", get(get_settings))
        .route("/settings", put(update_settings))
}

fn internal_err(msg: impl ToString) -> (StatusCode, Json<ApiError>) {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(ApiError {
            error: msg.to_string(),
        }),
    )
}

#[utoipa::path(
    get,
    path = "/api/v1/health",
    responses((status = 200, description = "Service health check", body = HealthResponse))
)]
pub async fn health_check() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok".to_string(),
        service: "jalflow-backend".to_string(),
        is_synthetic: true,
    })
}

#[utoipa::path(
    get,
    path = "/api/v1/dashboard/overview",
    responses((status = 200, description = "Complete network dashboard overview", body = DashboardOverview))
)]
pub async fn get_dashboard_overview(
    State(state): State<AppState>,
) -> Result<Json<DashboardOverview>, (StatusCode, Json<ApiError>)> {
    let sim = state.sim.read().await.to_status();
    let overrides = state.leak_overrides.read().await.clone();
    build_dashboard_overview(&state.pool, &state.topology, sim, &overrides)
        .await
        .map(Json)
        .map_err(|e| internal_err(format!("Dashboard query failed: {e}")))
}

#[utoipa::path(
    get,
    path = "/api/v1/zones",
    responses((status = 200, description = "Distribution zones with live telemetry summary", body = [ZoneSummary]))
)]
pub async fn get_zones(
    State(state): State<AppState>,
) -> Result<Json<Vec<ZoneSummary>>, (StatusCode, Json<ApiError>)> {
    build_zone_summaries(&state.pool)
        .await
        .map(Json)
        .map_err(|e| internal_err(format!("Failed loading zones: {e}")))
}

#[utoipa::path(
    get,
    path = "/api/v1/zones/{id}",
    params(("id" = String, Path, description = "Zone ID")),
    responses((status = 200, description = "Detailed zone telemetry", body = ZoneDetailResponse))
)]
pub async fn get_zone_detail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<ZoneDetailResponse>, (StatusCode, Json<ApiError>)> {
    let zones = build_zone_summaries(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    let zone = zones
        .into_iter()
        .find(|z| z.zone.id == id)
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(ApiError {
                    error: format!("Zone '{id}' not found"),
                }),
            )
        })?;
    let sensors: Vec<Sensor> = fetch_sensors_with_latest(&state.pool)
        .await
        .map_err(|e| internal_err(e))?
        .into_iter()
        .filter(|s| s.zone_id == id)
        .collect();
    let recent_readings = fetch_readings(&state.pool, Some(&id), None, 120)
        .await
        .map_err(|e| internal_err(e))?;
    let anomalies: Vec<Anomaly> = fetch_anomalies(&state.pool, 30)
        .await
        .map_err(|e| internal_err(e))?
        .into_iter()
        .filter(|a| a.zone_id == id)
        .collect();

    Ok(Json(ZoneDetailResponse {
        zone,
        sensors,
        recent_readings,
        anomalies,
    }))
}

#[utoipa::path(
    get,
    path = "/api/v1/monitoring/readings",
    responses((status = 200, description = "Synthetic sensor flow and level readings", body = [FlowReading]))
)]
pub async fn get_monitoring_readings(
    State(state): State<AppState>,
    Query(q): Query<ReadingsQuery>,
) -> Result<Json<Vec<FlowReading>>, (StatusCode, Json<ApiError>)> {
    let limit = q.limit.unwrap_or(240).clamp(1, 2000);
    fetch_readings(
        &state.pool,
        q.zone_id.as_deref(),
        q.sensor_id.as_deref(),
        limit,
    )
    .await
    .map(Json)
    .map_err(|e| internal_err(e))
}

#[utoipa::path(
    post,
    path = "/api/v1/simulation/start",
    responses((status = 200, description = "Start synthetic telemetry stream", body = SimulationStatus))
)]
pub async fn start_simulation(
    State(state): State<AppState>,
) -> Result<Json<SimulationStatus>, (StatusCode, Json<ApiError>)> {
    {
        let mut g = state.sim.write().await;
        g.running = true;
    }
    let _ = simulation_tick(
        &state.pool,
        &state.topology,
        state.sim.clone(),
        state.energy_sim.clone(),
        &state.ws_tx,
    )
    .await;
    let status = state.sim.read().await.to_status();
    let _ = state.ws_tx.send(WsLiveEvent::SystemStatus {
        timestamp: chrono::Utc::now().to_rfc3339(),
        simulation: status.clone(),
        lm_studio_connected: state.last_llm_connected.load(Ordering::Relaxed),
    });
    Ok(Json(status))
}

#[utoipa::path(
    post,
    path = "/api/v1/simulation/stop",
    responses((status = 200, description = "Pause synthetic telemetry stream", body = SimulationStatus))
)]
pub async fn stop_simulation(
    State(state): State<AppState>,
) -> Result<Json<SimulationStatus>, (StatusCode, Json<ApiError>)> {
    let status = {
        let mut g = state.sim.write().await;
        g.running = false;
        g.to_status()
    };
    let _ = state.ws_tx.send(WsLiveEvent::SystemStatus {
        timestamp: chrono::Utc::now().to_rfc3339(),
        simulation: status.clone(),
        lm_studio_connected: state.last_llm_connected.load(Ordering::Relaxed),
    });
    Ok(Json(status))
}

#[utoipa::path(
    post,
    path = "/api/v1/simulation/reset",
    responses((status = 200, description = "Reset synthetic dataset to baseline", body = SimulationStatus))
)]
pub async fn reset_sim_handler(
    State(state): State<AppState>,
) -> Result<Json<SimulationStatus>, (StatusCode, Json<ApiError>)> {
    reset_simulation(
        &state.pool,
        &state.topology,
        state.sim.clone(),
        state.energy_sim.clone(),
    )
    .await
    .map_err(|e| internal_err(format!("Reset failed: {e}")))?;
    state.leak_overrides.write().await.clear();
    let status = state.sim.read().await.to_status();
    let _ = state.ws_tx.send(WsLiveEvent::SystemStatus {
        timestamp: chrono::Utc::now().to_rfc3339(),
        simulation: status.clone(),
        lm_studio_connected: state.last_llm_connected.load(Ordering::Relaxed),
    });
    Ok(Json(status))
}

#[utoipa::path(
    post,
    path = "/api/v1/simulation/control",
    request_body = SimulationControlRequest,
    responses((status = 200, description = "Update simulation scenario controls", body = SimulationStatus))
)]
pub async fn control_simulation(
    State(state): State<AppState>,
    Json(req): Json<SimulationControlRequest>,
) -> Result<Json<SimulationStatus>, (StatusCode, Json<ApiError>)> {
    {
        let mut g = state.sim.write().await;
        if let Some(sm) = req.shortage_mode {
            g.shortage_mode = sm;
            if !sm && req.available_supply_m3_hr.is_none() {
                g.available_supply_m3_hr = 1480.0;
            }
        }
        if let Some(sf) = req.shortage_factor {
            g.shortage_factor = sf.clamp(0.25, 1.0);
        }
        if let Some(ab) = req.zone_b_anomaly_injected {
            g.zone_b_anomaly_injected = ab;
        }
        if let Some(sup) = req.available_supply_m3_hr {
            g.available_supply_m3_hr = sup.clamp(200.0, 2500.0);
        }
    }
    let _ = simulation_tick(
        &state.pool,
        &state.topology,
        state.sim.clone(),
        state.energy_sim.clone(),
        &state.ws_tx,
    )
    .await;
    let status = state.sim.read().await.to_status();
    let _ = state.ws_tx.send(WsLiveEvent::SystemStatus {
        timestamp: chrono::Utc::now().to_rfc3339(),
        simulation: status.clone(),
        lm_studio_connected: state.last_llm_connected.load(Ordering::Relaxed),
    });
    Ok(Json(status))
}

#[utoipa::path(
    get,
    path = "/api/v1/forecast",
    responses((status = 200, description = "Zone-wise demand forecasts and holdout accuracy metrics", body = ForecastResponse))
)]
pub async fn get_forecast(
    State(state): State<AppState>,
    Query(q): Query<ForecastQuery>,
) -> Result<Json<ForecastResponse>, (StatusCode, Json<ApiError>)> {
    let existing = fetch_forecasts(&state.pool, q.horizon.as_deref())
        .await
        .map_err(|e| internal_err(e))?;

    // Compute fresh evaluation & historical comparison quickly alongside persisted forecasts
    let mut full = run_demand_forecasting(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    if let Some(h) = q.horizon {
        full.forecasts = existing
            .into_iter()
            .filter(|f| f.horizon_type == h)
            .collect();
    }
    Ok(Json(full))
}

#[utoipa::path(
    post,
    path = "/api/v1/forecast/run",
    responses((status = 200, description = "Re-run demand forecasting pipeline", body = ForecastResponse))
)]
pub async fn run_forecast(
    State(state): State<AppState>,
) -> Result<Json<ForecastResponse>, (StatusCode, Json<ApiError>)> {
    run_demand_forecasting(&state.pool)
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

#[utoipa::path(
    get,
    path = "/api/v1/anomalies",
    responses((status = 200, description = "List detected anomaly investigation alerts", body = [Anomaly]))
)]
pub async fn get_anomalies(
    State(state): State<AppState>,
) -> Result<Json<Vec<Anomaly>>, (StatusCode, Json<ApiError>)> {
    fetch_anomalies(&state.pool, 100)
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

#[utoipa::path(
    post,
    path = "/api/v1/anomalies/detect",
    responses((status = 200, description = "Trigger anomaly detection sweep", body = [Anomaly]))
)]
pub async fn detect_anomalies(
    State(state): State<AppState>,
) -> Result<Json<Vec<Anomaly>>, (StatusCode, Json<ApiError>)> {
    let inserted = run_anomaly_detection(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    for a in &inserted {
        let _ = state.ws_tx.send(WsLiveEvent::AnomalyDetected {
            timestamp: chrono::Utc::now().to_rfc3339(),
            anomaly: a.clone(),
        });
    }
    let all = fetch_anomalies(&state.pool, 100)
        .await
        .map_err(|e| internal_err(e))?;
    Ok(Json(all))
}

#[utoipa::path(
    patch,
    path = "/api/v1/anomalies/{id}/status",
    params(("id" = i64, Path, description = "Anomaly ID")),
    request_body = UpdateAnomalyStatusRequest,
    responses((status = 200, description = "Updated anomaly investigation status", body = Anomaly))
)]
pub async fn update_anomaly_status(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdateAnomalyStatusRequest>,
) -> Result<Json<Anomaly>, (StatusCode, Json<ApiError>)> {
    let valid = matches!(
        req.status.as_str(),
        "open" | "investigating" | "resolved" | "dismissed"
    );
    if !valid {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                error: "Status must be one of: open, investigating, resolved, dismissed".to_string(),
            }),
        ));
    }

    sqlx::query("UPDATE anomalies SET status = ?1 WHERE id = ?2")
        .bind(&req.status)
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;

    let all = fetch_anomalies(&state.pool, 100)
        .await
        .map_err(|e| internal_err(e))?;
    let updated = all.into_iter().find(|a| a.id == id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ApiError {
                error: format!("Anomaly {id} not found"),
            }),
        )
    })?;
    Ok(Json(updated))
}

#[utoipa::path(
    post,
    path = "/api/v1/allocation/optimise",
    request_body = OptimiseAllocationRequest,
    responses((status = 200, description = "Run deterministic LP water allocation", body = AllocationRunResponse))
)]
pub async fn optimise_allocation(
    State(state): State<AppState>,
    Json(req): Json<OptimiseAllocationRequest>,
) -> Result<Json<AllocationRunResponse>, (StatusCode, Json<ApiError>)> {
    let sim_supply = { state.sim.read().await.available_supply_m3_hr };
    let supply = req.available_supply.unwrap_or(sim_supply).clamp(50.0, 2500.0);

    // Update persisted zone priority/min-service configuration if provided
    if let Some(overrides) = &req.zones {
        for o in overrides {
            if let Some(pw) = o.priority_weight {
                sqlx::query("UPDATE zones SET priority_weight = ?1 WHERE id = ?2")
                    .bind(pw.clamp(0.1, 2.0))
                    .bind(&o.zone_id)
                    .execute(&state.pool)
                    .await
                    .map_err(|e| internal_err(e))?;
            }
            if let Some(ms) = o.minimum_service_requirement {
                sqlx::query("UPDATE zones SET minimum_service_requirement = ?1 WHERE id = ?2")
                    .bind(ms.clamp(0.0, 500.0))
                    .bind(&o.zone_id)
                    .execute(&state.pool)
                    .await
                    .map_err(|e| internal_err(e))?;
            }
        }
    }

    let zones = build_zone_summaries(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;

    let inputs: Vec<ZoneAllocationInput> = zones
        .iter()
        .map(|z| {
            let ov = req
                .zones
                .as_ref()
                .and_then(|list| list.iter().find(|x| x.zone_id == z.zone.id));
            ZoneAllocationInput {
                zone_id: z.zone.id.clone(),
                zone_name: z.zone.name.clone(),
                requested_demand: ov
                    .and_then(|o| o.requested_demand)
                    .unwrap_or(z.predicted_demand)
                    .max(0.0),
                priority_weight: ov
                    .and_then(|o| o.priority_weight)
                    .unwrap_or(z.zone.priority_weight)
                    .clamp(0.1, 2.0),
                min_service_requirement: ov
                    .and_then(|o| o.minimum_service_requirement)
                    .unwrap_or(z.zone.minimum_service_requirement)
                    .max(0.0),
            }
        })
        .collect();

    let run = solve_water_allocation(supply, &inputs)
        .map_err(|e| internal_err(format!("Optimisation error: {e}")))?;

    persist_allocation_run(&state.pool, &run)
        .await
        .map_err(|e| internal_err(e))?;

    let _ = state.ws_tx.send(WsLiveEvent::AllocationUpdated {
        timestamp: chrono::Utc::now().to_rfc3339(),
        run: run.clone(),
    });

    Ok(Json(run))
}

#[utoipa::path(
    get,
    path = "/api/v1/allocation/history",
    responses((status = 200, description = "Historical water allocation optimisation records", body = [AllocationEntry]))
)]
pub async fn get_allocation_history(
    State(state): State<AppState>,
) -> Result<Json<Vec<AllocationEntry>>, (StatusCode, Json<ApiError>)> {
    fetch_allocations(&state.pool, 100)
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

#[utoipa::path(
    get,
    path = "/api/v1/ai/status",
    responses((status = 200, description = "LM Studio connectivity status", body = AiStatusResponse))
)]
pub async fn get_ai_status(State(state): State<AppState>) -> Json<AiStatusResponse> {
    let settings = state.llm.read().await.clone();
    let status = check_lm_studio_status(&settings).await;
    state
        .last_llm_connected
        .store(status.connected, Ordering::Relaxed);
    Json(status)
}

#[utoipa::path(
    get,
    path = "/api/v1/ai/models",
    responses((status = 200, description = "Discover models loaded in LM Studio", body = [String]))
)]
pub async fn get_ai_models(State(state): State<AppState>) -> Json<Vec<String>> {
    let settings = state.llm.read().await.clone();
    let status = check_lm_studio_status(&settings).await;
    state
        .last_llm_connected
        .store(status.connected, Ordering::Relaxed);
    Json(status.available_models)
}

/// Streams tokens from LM Studio (SSE) using verified Rust analytics snapshot, with graceful offline fallback
pub async fn ai_chat_stream(
    State(state): State<AppState>,
    Json(req): Json<AiChatRequest>,
) -> Result<Sse<impl futures::Stream<Item = Result<Event, Infallible>>>, (StatusCode, Json<ApiError>)> {
    if req.message.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                error: "Prompt message cannot be empty.".to_string(),
            }),
        ));
    }

    let (supply, shortage) = {
        let g = state.sim.read().await;
        (g.available_supply_m3_hr, g.shortage_mode)
    };
    let validated_context = build_validated_system_context(&state.pool, supply, shortage)
        .await
        .map_err(|e| internal_err(format!("Failed assembling system context: {e}")))?;

    let settings = state.llm.read().await.clone();
    let lm_response = send_chat_stream_request(&settings, &req, &validated_context).await;

    let stream = stream! {
        match lm_response {
            Ok(resp) if resp.status().is_success() => {
                state.last_llm_connected.store(true, Ordering::Relaxed);
                let mut byte_stream = resp.bytes_stream();
                let mut buffer = String::new();
                while let Some(chunk) = byte_stream.next().await {
                    match chunk {
                        Ok(bytes) => {
                            let s = String::from_utf8_lossy(&bytes);
                            buffer.push_str(&s);
                            while let Some(nl_idx) = buffer.find('\n') {
                                let line = buffer[..nl_idx].trim().to_string();
                                buffer = buffer[nl_idx + 1..].to_string();
                                if let Some(payload) = line.strip_prefix("data: ") {
                                    if payload == "[DONE]" {
                                        yield Ok(Event::default().data("[DONE]"));
                                        return;
                                    }
                                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(payload) {
                                        if let Some(delta) = val["choices"][0]["delta"]["content"].as_str() {
                                            let out = serde_json::json!({
                                                "token": delta,
                                                "mode": "lm_studio",
                                                "model": settings.model
                                            });
                                            yield Ok(Event::default().data(out.to_string()));
                                        }
                                    }
                                }
                            }
                        }
                        Err(_) => {
                            let fallback = build_offline_fallback_reply(&req.message, &validated_context);
                            let out = serde_json::json!({
                                "token": fallback,
                                "mode": "fallback",
                                "model": "deterministic-rust-fallback"
                            });
                            yield Ok(Event::default().data(out.to_string()));
                            yield Ok(Event::default().data("[DONE]"));
                            return;
                        }
                    }
                }
                yield Ok(Event::default().data("[DONE]"));
            }
            _ => {
                state.last_llm_connected.store(false, Ordering::Relaxed);
                let fallback = build_offline_fallback_reply(&req.message, &validated_context);
                let out = serde_json::json!({
                    "token": fallback,
                    "mode": "fallback",
                    "model": "deterministic-rust-fallback"
                });
                yield Ok(Event::default().data(out.to_string()));
                yield Ok(Event::default().data("[DONE]"));
            }
        }
    };

    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}

#[utoipa::path(
    get,
    path = "/api/v1/reports/summary",
    responses((status = 200, description = "Aggregated municipal management report summary", body = ReportsSummaryResponse))
)]
pub async fn get_reports_summary(
    State(state): State<AppState>,
) -> Result<Json<ReportsSummaryResponse>, (StatusCode, Json<ApiError>)> {
    let supply = { state.sim.read().await.available_supply_m3_hr };
    build_reports_summary(&state.pool, supply)
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

/// Generates CSV report via Polars DataFrame & CsvWriter
pub async fn export_reports_csv(
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let zones = build_zone_summaries(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;

    let ids: Vec<&str> = zones.iter().map(|z| z.zone.id.as_str()).collect();
    let names: Vec<&str> = zones.iter().map(|z| z.zone.name.as_str()).collect();
    let pop: Vec<i64> = zones.iter().map(|z| z.zone.population_estimate).collect();
    let inlet: Vec<f64> = zones.iter().map(|z| z.current_inlet_flow).collect();
    let outlet: Vec<f64> = zones.iter().map(|z| z.current_outlet_flow).collect();
    let cons: Vec<f64> = zones.iter().map(|z| z.current_consumption).collect();
    let tank: Vec<f64> = zones.iter().map(|z| z.tank_level_pct).collect();
    let demand: Vec<f64> = zones.iter().map(|z| z.predicted_demand).collect();
    let alloc: Vec<f64> = zones.iter().map(|z| z.allocated_supply).collect();
    let unmet: Vec<f64> = zones.iter().map(|z| z.unmet_demand).collect();
    let loss: Vec<f64> = zones.iter().map(|z| z.distribution_loss_pct).collect();
    let status: Vec<&str> = zones.iter().map(|z| z.status.as_str()).collect();
    let synthetic: Vec<bool> = vec![true; zones.len()];

    let mut df = df!(
        "zone_id" => ids,
        "zone_name" => names,
        "population_estimate" => pop,
        "inlet_flow_m3_hr" => inlet,
        "outlet_flow_m3_hr" => outlet,
        "consumption_m3_hr" => cons,
        "tank_level_pct" => tank,
        "predicted_demand_m3_hr" => demand,
        "allocated_supply_m3_hr" => alloc,
        "unmet_demand_m3_hr" => unmet,
        "loss_indicator_pct" => loss,
        "status" => status,
        "is_synthetic" => synthetic
    )
    .map_err(|e| internal_err(format!("Polars DataFrame error: {e}")))?;

    let mut buf = Vec::new();
    CsvWriter::new(&mut buf)
        .include_header(true)
        .finish(&mut df)
        .map_err(|e| internal_err(format!("CSV write error: {e}")))?;

    let resp = (
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"jalflow_butibori_synthetic_report.csv\"",
            ),
        ],
        buf,
    )
        .into_response();

    Ok(resp)
}

#[utoipa::path(
    get,
    path = "/api/v1/hydraulics/leaks",
    responses((status = 200, description = "Hydraulic & acoustic leak detection across pipeline segments", body = HydraulicsAnalysisResponse))
)]
pub async fn get_hydraulics_leaks(
    State(state): State<AppState>,
) -> Result<Json<HydraulicsAnalysisResponse>, (StatusCode, Json<ApiError>)> {
    let zones = build_zone_summaries(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    let overrides = state.leak_overrides.read().await.clone();
    let anomaly_b = { state.sim.read().await.zone_b_anomaly_injected };
    Ok(Json(analyze_pipeline_hydraulics(
        &state.topology,
        &zones,
        &overrides,
        anomaly_b,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/hydraulics/simulate",
    request_body = SimulateLeakRequest,
    responses((status = 200, description = "Simulate hydraulic & acoustic leak scenario on a pipe segment", body = HydraulicsAnalysisResponse))
)]
pub async fn simulate_hydraulic_leak(
    State(state): State<AppState>,
    Json(req): Json<SimulateLeakRequest>,
) -> Result<Json<HydraulicsAnalysisResponse>, (StatusCode, Json<ApiError>)> {
    let pipe_exists = state.topology.pipelines.iter().any(|p| p.id == req.pipe_id);
    if !pipe_exists {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                error: format!("Pipeline '{}' not found", req.pipe_id),
            }),
        ));
    }

    {
        let mut guard = state.leak_overrides.write().await;
        if !req.active && req.pipe_id == "pipe-b2" {
            // Explicitly override pipe-b2 to clear leak even if anomaly toggle was on
            guard.insert(
                req.pipe_id.clone(),
                LeakOverride {
                    pipe_id: req.pipe_id.clone(),
                    active: false,
                    delta_t_ms: 0.0,
                    wave_speed_c_m_s: req.wave_speed_c_m_s.unwrap_or(1180.0),
                    leak_loss_pct: 2.8,
                },
            );
        } else if !req.active {
            guard.remove(&req.pipe_id);
        } else {
            guard.insert(
                req.pipe_id.clone(),
                LeakOverride {
                    pipe_id: req.pipe_id.clone(),
                    active: true,
                    delta_t_ms: req.delta_t_ms.unwrap_or(-280.0),
                    wave_speed_c_m_s: req.wave_speed_c_m_s.unwrap_or(1180.0).clamp(200.0, 1600.0),
                    leak_loss_pct: req.leak_loss_pct.unwrap_or(24.0).clamp(5.0, 55.0),
                },
            );
        }
    }

    let zones = build_zone_summaries(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    let overrides = state.leak_overrides.read().await.clone();
    let anomaly_b = { state.sim.read().await.zone_b_anomaly_injected };
    let res = analyze_pipeline_hydraulics(&state.topology, &zones, &overrides, anomaly_b);

    let _ = state.ws_tx.send(WsLiveEvent::HydraulicsUpdated {
        timestamp: chrono::Utc::now().to_rfc3339(),
        hydraulics: res.clone(),
    });

    Ok(Json(res))
}

#[utoipa::path(
    get,
    path = "/api/v1/energy/overview",
    responses((status = 200, description = "SolarFlow energy intelligence overview", body = EnergyOverviewResponse))
)]
pub async fn get_energy_overview(
    State(state): State<AppState>,
) -> Result<Json<EnergyOverviewResponse>, (StatusCode, Json<ApiError>)> {
    let sim = state.energy_sim.read().await.clone();
    build_energy_overview(&state.pool, sim)
        .await
        .map(Json)
        .map_err(|e| internal_err(format!("Energy overview failed: {e}")))
}

#[utoipa::path(
    get,
    path = "/api/v1/energy/stations",
    responses((status = 200, description = "List solar-powered IoT monitoring stations", body = [SolarStation]))
)]
pub async fn get_energy_stations(
    State(state): State<AppState>,
) -> Result<Json<Vec<SolarStation>>, (StatusCode, Json<ApiError>)> {
    fetch_solar_stations(&state.pool)
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

#[utoipa::path(
    get,
    path = "/api/v1/energy/stations/{id}",
    params(("id" = String, Path, description = "Solar Station ID")),
    responses((status = 200, description = "Detailed solar station telemetry and history", body = SolarStationDetailResponse))
)]
pub async fn get_energy_station_detail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<SolarStationDetailResponse>, (StatusCode, Json<ApiError>)> {
    let stations = fetch_solar_stations(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    let station = stations
        .into_iter()
        .find(|s| s.id == id)
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(ApiError {
                    error: format!("Solar station '{id}' not found"),
                }),
            )
        })?;
    let readings = fetch_energy_readings(&state.pool, Some(&id), 120)
        .await
        .map_err(|e| internal_err(e))?;
    let alerts = build_energy_alerts(std::slice::from_ref(&station));
    Ok(Json(SolarStationDetailResponse {
        station,
        readings,
        alerts,
        is_simulated: true,
    }))
}

#[utoipa::path(
    get,
    path = "/api/v1/energy/readings",
    responses((status = 200, description = "Historical simulated solar and battery readings", body = [EnergyReading]))
)]
pub async fn get_energy_readings(
    State(state): State<AppState>,
    Query(q): Query<EnergyReadingsQuery>,
) -> Result<Json<Vec<EnergyReading>>, (StatusCode, Json<ApiError>)> {
    fetch_energy_readings(&state.pool, q.station_id.as_deref(), q.limit.unwrap_or(240))
        .await
        .map(Json)
        .map_err(|e| internal_err(e))
}

#[utoipa::path(
    get,
    path = "/api/v1/energy/alerts",
    responses((status = 200, description = "Low battery and station connectivity alerts", body = [EnergyAlert]))
)]
pub async fn get_energy_alerts(
    State(state): State<AppState>,
) -> Result<Json<Vec<EnergyAlert>>, (StatusCode, Json<ApiError>)> {
    let stations = fetch_solar_stations(&state.pool)
        .await
        .map_err(|e| internal_err(e))?;
    Ok(Json(build_energy_alerts(&stations)))
}

#[utoipa::path(
    post,
    path = "/api/v1/energy/simulate",
    request_body = SimulateEnergyRequest,
    responses((status = 200, description = "Control synthetic solar day/night and low-battery scenario", body = EnergyOverviewResponse))
)]
pub async fn simulate_energy(
    State(state): State<AppState>,
    Json(req): Json<SimulateEnergyRequest>,
) -> Result<Json<EnergyOverviewResponse>, (StatusCode, Json<ApiError>)> {
    let cfg = {
        let mut g = state.energy_sim.write().await;
        if let Some(n) = req.night_override {
            g.night_override = n;
        }
        if let Some(lb) = req.low_battery_demo {
            g.low_battery_demo = lb;
        }
        if let Some(ca) = req.cloud_attenuation {
            g.cloud_attenuation = ca.clamp(0.1, 1.0);
        }
        g.clone()
    };
    let clock = { state.sim.read().await.simulated_clock };
    tick_energy_simulation(&state.pool, clock, &cfg)
        .await
        .map_err(|e| internal_err(format!("Energy simulation failed: {e}")))?;
    let ov = build_energy_overview(&state.pool, cfg)
        .await
        .map_err(|e| internal_err(e))?;
    let _ = state.ws_tx.send(WsLiveEvent::EnergyUpdated {
        timestamp: chrono::Utc::now().to_rfc3339(),
        overview: ov.clone(),
    });
    Ok(Json(ov))
}

/// Server-side proxy for CARTO Dark Matter basemap tiles so the API key stays off the browser
pub async fn proxy_carto_tile(
    State(state): State<AppState>,
    Path((z, x, y_raw)): Path<(u8, u32, String)>,
) -> Result<Response, StatusCode> {
    let y_clean = y_raw
        .trim_end_matches("@2x.png")
        .trim_end_matches(".png");
    let y: u32 = y_clean.parse().map_err(|_| StatusCode::BAD_REQUEST)?;
    if z > 20 {
        return Err(StatusCode::BAD_REQUEST);
    }

    let key = state.carto_api_key.read().await.clone();
    let sub = ["a", "b", "c", "d"][((x as usize) + (y as usize)) % 4];
    let url = if key.trim().is_empty() {
        format!("https://{sub}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png")
    } else {
        format!("https://{sub}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png?key={key}")
    };

    let mut last_resp = state.tile_client.get(&url).send().await;
    if last_resp.is_err() {
        last_resp = state.tile_client.get(&url).send().await;
    }
    let resp = last_resp.map_err(|_| StatusCode::BAD_GATEWAY)?;

    if !resp.status().is_success() {
        return Err(StatusCode::BAD_GATEWAY);
    }

    let bytes = resp.bytes().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    Ok((
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        bytes,
    )
        .into_response())
}

#[utoipa::path(
    get,
    path = "/api/v1/settings",
    responses((status = 200, description = "Read system and LM Studio settings", body = SettingsPayload))
)]
pub async fn get_settings(State(state): State<AppState>) -> Json<SettingsPayload> {
    let llm = state.llm.read().await.clone();
    let sim = state.sim.read().await.clone();
    let carto_configured = !state.carto_api_key.read().await.trim().is_empty();
    Json(SettingsPayload {
        lm_studio_base_url: llm.base_url,
        lm_studio_model: llm.model,
        lm_studio_temperature: llm.temperature,
        lm_studio_max_tokens: llm.max_tokens,
        simulation_interval_ms: sim.interval_ms,
        available_supply_m3_hr: sim.available_supply_m3_hr,
        shortage_mode: sim.shortage_mode,
        shortage_factor: sim.shortage_factor,
        zone_b_anomaly_injected: sim.zone_b_anomaly_injected,
        carto_api_key_configured: carto_configured,
        carto_api_key_override: None,
    })
}

#[utoipa::path(
    put,
    path = "/api/v1/settings",
    request_body = SettingsPayload,
    responses((status = 200, description = "Update system and LM Studio settings", body = SettingsPayload))
)]
pub async fn update_settings(
    State(state): State<AppState>,
    Json(payload): Json<SettingsPayload>,
) -> Json<SettingsPayload> {
    {
        let mut llm = state.llm.write().await;
        if payload.lm_studio_base_url.starts_with("http://")
            || payload.lm_studio_base_url.starts_with("https://")
        {
            llm.base_url = payload.lm_studio_base_url.clone();
        }
        if !payload.lm_studio_model.trim().is_empty() {
            llm.model = payload.lm_studio_model.clone();
        }
        llm.temperature = payload.lm_studio_temperature.clamp(0.0, 1.5);
        llm.max_tokens = payload.lm_studio_max_tokens.clamp(128, 4096);
    }
    {
        let mut sim = state.sim.write().await;
        sim.interval_ms = payload.simulation_interval_ms.clamp(1000, 30000);
        sim.available_supply_m3_hr = payload.available_supply_m3_hr.clamp(200.0, 2500.0);
        sim.shortage_mode = payload.shortage_mode;
        sim.shortage_factor = payload.shortage_factor.clamp(0.25, 1.0);
        sim.zone_b_anomaly_injected = payload.zone_b_anomaly_injected;
    }
    if let Some(new_key) = payload.carto_api_key_override {
        if !new_key.trim().is_empty() {
            let mut key_guard = state.carto_api_key.write().await;
            *key_guard = new_key.trim().to_string();
        }
    }
    get_settings(State(state)).await
}
