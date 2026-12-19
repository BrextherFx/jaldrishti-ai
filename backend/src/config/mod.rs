use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::env;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub database_url: String,
    pub lm_studio_base_url: String,
    pub lm_studio_model: String,
    pub lm_studio_timeout_secs: u64,
    pub lm_studio_temperature: f32,
    pub lm_studio_max_tokens: u32,
    pub allowed_origins: Vec<String>,
    pub simulation_interval_ms: u64,
    pub network_seed_path: String,
    pub carto_api_key: String,
}

fn load_dotenv_map() -> HashMap<String, String> {
    let mut map = HashMap::new();
    for path in ["../.env", ".env"] {
        if Path::new(path).exists() {
            if let Ok(content) = std::fs::read_to_string(path) {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.is_empty() || trimmed.starts_with('#') {
                        continue;
                    }
                    if let Some((k, v)) = trimmed.split_once('=') {
                        let key = k.trim().to_string();
                        let val = v.trim().trim_matches('"').trim_matches('\'').to_string();
                        map.insert(key, val);
                    }
                }
            }
        }
    }
    map
}

fn get_cfg(dotenv: &HashMap<String, String>, key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| dotenv.get(key).cloned().filter(|s| !s.trim().is_empty()))
}

impl AppConfig {
    pub fn from_env() -> Self {
        let dotenv = load_dotenv_map();
        let host = get_cfg(&dotenv, "JALFLOW_HOST").unwrap_or_else(|| "127.0.0.1".to_string());
        let port = get_cfg(&dotenv, "JALFLOW_PORT")
            .and_then(|v| v.parse().ok())
            .unwrap_or(8080);
        let database_url = get_cfg(&dotenv, "DATABASE_URL")
            .unwrap_or_else(|| "sqlite://../data/jalflow.db?mode=rwc".to_string());
        let lm_studio_base_url = get_cfg(&dotenv, "LM_STUDIO_BASE_URL")
            .unwrap_or_else(|| "http://127.0.0.1:1234/v1".to_string());
        let lm_studio_model = get_cfg(&dotenv, "LM_STUDIO_MODEL")
            .unwrap_or_else(|| "qwen2.5-3b-instruct".to_string());
        let lm_studio_timeout_secs = get_cfg(&dotenv, "LM_STUDIO_TIMEOUT_SECS")
            .and_then(|v| v.parse().ok())
            .unwrap_or(60);
        let allowed_origins = get_cfg(&dotenv, "JALFLOW_ALLOWED_ORIGINS")
            .map(|s| s.split(',').map(|x| x.trim().to_string()).collect())
            .unwrap_or_else(|| {
                vec![
                    "http://localhost:5173".to_string(),
                    "http://127.0.0.1:5173".to_string(),
                    "http://localhost:4173".to_string(),
                    "http://127.0.0.1:4173".to_string(),
                ]
            });
        let simulation_interval_ms = get_cfg(&dotenv, "SIMULATION_INTERVAL_MS")
            .and_then(|v| v.parse().ok())
            .unwrap_or(3000);
        let network_seed_path = get_cfg(&dotenv, "NETWORK_SEED_PATH")
            .unwrap_or_else(|| "../data/butibori_synthetic_network.json".to_string());
        let carto_api_key = get_cfg(&dotenv, "CARTO_API_KEY").unwrap_or_default();

        Self {
            host,
            port,
            database_url,
            lm_studio_base_url,
            lm_studio_model,
            lm_studio_timeout_secs,
            lm_studio_temperature: 0.3,
            lm_studio_max_tokens: 1200,
            allowed_origins,
            simulation_interval_ms,
            network_seed_path,
            carto_api_key,
        }
    }
}
