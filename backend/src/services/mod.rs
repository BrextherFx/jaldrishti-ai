use reqwest::Client;
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::sync::{atomic::AtomicBool, Arc};
use tokio::sync::{broadcast, RwLock};

use crate::config::AppConfig;
use crate::database::SeedNetworkFile;
use crate::energy::SolarSimulationState;
use crate::hydraulics::LeakOverride;
use crate::llm::LlmSettings;
use crate::models::WsLiveEvent;
use crate::simulation::SimulationState;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    #[allow(dead_code)]
    pub config: AppConfig,
    pub topology: Arc<SeedNetworkFile>,
    pub sim: Arc<RwLock<SimulationState>>,
    pub llm: Arc<RwLock<LlmSettings>>,
    pub ws_tx: broadcast::Sender<WsLiveEvent>,
    pub last_llm_connected: Arc<AtomicBool>,
    pub leak_overrides: Arc<RwLock<HashMap<String, LeakOverride>>>,
    pub energy_sim: Arc<RwLock<SolarSimulationState>>,
    pub carto_api_key: Arc<RwLock<String>>,
    pub tile_client: Client,
}
