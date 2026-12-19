mod analytics;
mod anomaly;
mod config;
mod database;
mod energy;
mod forecasting;
mod hydraulics;
mod llm;
mod models;
mod optimisation;
mod routes;
mod services;
mod simulation;
mod websocket;

use anyhow::Result;
use axum::{http::HeaderValue, http::Method, routing::get, Router};
use reqwest::Client;
use std::collections::HashMap;
use std::sync::{atomic::AtomicBool, Arc};
use std::time::Duration;
use tokio::sync::{broadcast, RwLock};
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

use crate::config::AppConfig;
use crate::database::init_db;
use crate::energy::SolarSimulationState;
use crate::llm::{check_lm_studio_status, LlmSettings};
use crate::routes::{api_router, ApiDoc};
use crate::services::AppState;
use crate::simulation::{run_initial_pipeline, spawn_simulation_loop, SimulationState};
use crate::websocket::ws_live_handler;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "jalflow_backend=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let cfg = AppConfig::from_env();
    info!("Initializing JalFlow AI backend on {}:{}", cfg.host, cfg.port);

    let (pool, topology) = init_db(&cfg.database_url, &cfg.network_seed_path).await?;
    let topology_arc = Arc::new(topology);
    let sim = Arc::new(RwLock::new(SimulationState::new(cfg.simulation_interval_ms)));
    let energy_sim = Arc::new(RwLock::new(SolarSimulationState::default()));
    let llm_settings = LlmSettings {
        base_url: cfg.lm_studio_base_url.clone(),
        model: cfg.lm_studio_model.clone(),
        temperature: cfg.lm_studio_temperature,
        max_tokens: cfg.lm_studio_max_tokens,
        timeout_secs: cfg.lm_studio_timeout_secs,
    };

    run_initial_pipeline(&pool, &topology_arc, sim.clone()).await?;

    let initial_lm = check_lm_studio_status(&llm_settings).await;
    info!("LM Studio initial check: connected={}, msg={}", initial_lm.connected, initial_lm.message);

    let (ws_tx, _) = broadcast::channel(128);
    let tile_client = Client::builder()
        .timeout(Duration::from_secs(15))
        .connect_timeout(Duration::from_secs(8))
        .pool_max_idle_per_host(16)
        .user_agent("JalFlowAI/1.0")
        .build()?;
    let state = AppState {
        pool: pool.clone(),
        config: cfg.clone(),
        topology: topology_arc.clone(),
        sim: sim.clone(),
        llm: Arc::new(RwLock::new(llm_settings)),
        ws_tx: ws_tx.clone(),
        last_llm_connected: Arc::new(AtomicBool::new(initial_lm.connected)),
        leak_overrides: Arc::new(RwLock::new(HashMap::new())),
        energy_sim: energy_sim.clone(),
        carto_api_key: Arc::new(RwLock::new(cfg.carto_api_key.clone())),
        tile_client,
    };

    spawn_simulation_loop(pool, topology_arc, sim, energy_sim, ws_tx);

    let origins: Vec<HeaderValue> = cfg
        .allowed_origins
        .iter()
        .filter_map(|o| o.parse::<HeaderValue>().ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::OPTIONS,
        ])
        .allow_headers([
            axum::http::header::CONTENT_TYPE,
            axum::http::header::AUTHORIZATION,
        ]);

    let app = Router::new()
        .nest("/api/v1", api_router())
        .route("/ws/live", get(ws_live_handler))
        .merge(SwaggerUi::new("/docs").url("/api/v1/openapi.json", ApiDoc::openapi()))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let addr = format!("{}:{}", cfg.host, cfg.port);
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    info!("JalFlow AI backend listening on http://{addr}");
    info!("OpenAPI Swagger UI available at http://{addr}/docs");
    axum::serve(listener, app).await?;

    Ok(())
}
