use anyhow::Result;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use std::time::Duration;

use crate::analytics::{build_zone_summaries, compute_network_health};
use crate::database::{fetch_allocations, fetch_anomalies, fetch_forecasts};
use crate::models::{AiChatRequest, AiStatusResponse};

#[derive(Debug, Clone)]
pub struct LlmSettings {
    pub base_url: String,
    pub model: String,
    pub temperature: f32,
    pub max_tokens: u32,
    pub timeout_secs: u64,
}

#[derive(Debug, Deserialize)]
struct LmModelsResponse {
    data: Vec<LmModelItem>,
}

#[derive(Debug, Deserialize)]
struct LmModelItem {
    id: String,
}

#[derive(Debug, Serialize)]
struct OpenAiChatPayload {
    model: String,
    messages: Vec<OpenAiMessage>,
    temperature: f32,
    max_tokens: u32,
    stream: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OpenAiMessage {
    pub role: String,
    pub content: String,
}

pub fn build_http_client(timeout_secs: u64) -> Client {
    Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .connect_timeout(Duration::from_secs(4))
        .build()
        .unwrap_or_else(|_| Client::new())
}

pub async fn check_lm_studio_status(settings: &LlmSettings) -> AiStatusResponse {
    let url = format!("{}/models", settings.base_url.trim_end_matches('/'));
    let client = build_http_client(5);

    match client.get(&url).send().await {
        Ok(resp) if resp.status().is_success() => {
            if let Ok(parsed) = resp.json::<LmModelsResponse>().await {
                let models: Vec<String> = parsed.data.into_iter().map(|m| m.id).collect();
                let active = if models.iter().any(|m| m == &settings.model) {
                    settings.model.clone()
                } else {
                    models.first().cloned().unwrap_or_else(|| settings.model.clone())
                };
                AiStatusResponse {
                    connected: true,
                    provider: "LM Studio (Local OpenAI-Compatible)".to_string(),
                    base_url: settings.base_url.clone(),
                    active_model: active,
                    available_models: models,
                    message: "LM Studio local inference server is connected and ready.".to_string(),
                }
            } else {
                AiStatusResponse {
                    connected: false,
                    provider: "LM Studio".to_string(),
                    base_url: settings.base_url.clone(),
                    active_model: settings.model.clone(),
                    available_models: vec![],
                    message: "LM Studio responded with unexpected model list format.".to_string(),
                }
            }
        }
        Ok(resp) => AiStatusResponse {
            connected: false,
            provider: "LM Studio".to_string(),
            base_url: settings.base_url.clone(),
            active_model: settings.model.clone(),
            available_models: vec![],
            message: format!("LM Studio returned HTTP {}", resp.status()),
        },
        Err(_) => AiStatusResponse {
            connected: false,
            provider: "LM Studio".to_string(),
            base_url: settings.base_url.clone(),
            active_model: settings.model.clone(),
            available_models: vec![],
            message: "LM Studio is currently offline or unreachable. JalFlow deterministic analytics continue operating normally.".to_string(),
        },
    }
}

/// Builds a verified, strictly grounded snapshot from Rust backend DB/engines for LLM context injection.
pub async fn build_validated_system_context(
    pool: &SqlitePool,
    available_supply: f64,
    shortage_mode: bool,
) -> Result<String> {
    let zones = build_zone_summaries(pool).await?;
    let anomalies = fetch_anomalies(pool, 10).await?;
    let allocations = fetch_allocations(pool, 8).await?;
    let forecasts = fetch_forecasts(pool, Some("hourly")).await?;

    let active_anomalies: Vec<_> = anomalies
        .iter()
        .filter(|a| a.status == "open" || a.status == "investigating")
        .collect();
    let crit_count = active_anomalies
        .iter()
        .filter(|a| a.severity == "critical")
        .count() as i64;
    let health = compute_network_health(&zones, active_anomalies.len() as i64, crit_count);

    let total_demand: f64 = zones.iter().map(|z| z.predicted_demand).sum();
    let total_cons: f64 = zones.iter().map(|z| z.current_consumption).sum();
    let total_alloc: f64 = zones.iter().map(|z| z.allocated_supply).sum();
    let total_unmet: f64 = zones.iter().map(|z| z.unmet_demand).sum();

    let zone_lines: Vec<String> = zones
        .iter()
        .map(|z| {
            format!(
                "- {} ({}): status={}, inlet={:.1} m3/hr, outlet={:.1} m3/hr, consumption={:.1} m3/hr, tank={:.1}%, forecast_demand={:.1} m3/hr, allocated={:.1} m3/hr, unmet={:.1} m3/hr, priority={}, min_service={:.1} m3/hr, loss_indicator={:.1}%",
                z.zone.name, z.zone.id, z.status, z.current_inlet_flow, z.current_outlet_flow,
                z.current_consumption, z.tank_level_pct, z.predicted_demand, z.allocated_supply,
                z.unmet_demand, z.zone.priority_weight, z.zone.minimum_service_requirement, z.distribution_loss_pct
            )
        })
        .collect();

    let anomaly_lines: Vec<String> = if active_anomalies.is_empty() {
        vec!["- None active.".to_string()]
    } else {
        active_anomalies
            .iter()
            .map(|a| {
                format!(
                    "- [{}] {} ({}): {} (score={:.2}, status={}) -> {}",
                    a.severity.to_uppercase(),
                    a.zone_name.as_deref().unwrap_or(&a.zone_id),
                    a.anomaly_type,
                    a.sensor_id.as_deref().unwrap_or("zone"),
                    a.score,
                    a.status,
                    a.description
                )
            })
            .collect()
    };

    let alloc_lines: Vec<String> = allocations
        .iter()
        .take(4)
        .map(|a| {
            format!(
                "- {}: requested={:.1} m3/hr, proportional_baseline={:.1} m3/hr, lp_allocated={:.1} m3/hr, unmet={:.1} m3/hr, coverage={:.1}% ({})",
                a.zone_name.as_deref().unwrap_or(&a.zone_id),
                a.requested_demand,
                a.baseline_proportional_supply,
                a.allocated_supply,
                a.unmet_demand,
                a.coverage_pct,
                a.notes
            )
        })
        .collect();

    let next_peak = forecasts
        .iter()
        .max_by(|a, b| a.predicted_demand.partial_cmp(&b.predicted_demand).unwrap_or(std::cmp::Ordering::Equal))
        .map(|f| format!("{} at {:.1} m3/hr ({})", f.zone_name.as_deref().unwrap_or(&f.zone_id), f.predicted_demand, f.forecast_timestamp))
        .unwrap_or_else(|| "N/A".to_string());

    Ok(format!(
        r#"SYSTEM CONTEXT — VALIDATED RUST BACKEND SNAPSHOT (SYNTHETIC DEMONSTRATION DATA FOR BUTIBORI NAGAR PARISHAD, PS 1.2)
Network Overview:
- Simulation Mode: Synthetic Demonstration Data (NOT real municipal measurements)
- Shortage Mode Active: {shortage_mode}
- Available Water Supply: {available_supply:.1} m3/hr
- Total Predicted Demand: {total_demand:.1} m3/hr
- Total Current Consumption: {total_cons:.1} m3/hr
- Total Allocated Supply: {total_alloc:.1} m3/hr
- Total Unmet Demand: {total_unmet:.1} m3/hr
- Network Health Score: {health:.1}/100
- Highest Single-Hour Forecast Peak: {next_peak}

Zone Telemetry & Allocation State:
{}

Active Anomaly Investigation Alerts (Indicators only, not proof of physical leaks):
{}

Latest Deterministic LP Allocation Run:
{}"#,
        zone_lines.join("\n"),
        anomaly_lines.join("\n"),
        alloc_lines.join("\n")
    ))
}

pub fn build_offline_fallback_reply(user_question: &str, context_summary: &str) -> String {
    format!(
        "LM Studio (local LLM) is currently unavailable at the configured endpoint, so here is a deterministic summary directly from the JalFlow Rust analytics engine for your question (\"{}\"):\n\n{}\n\nTip: Start LM Studio's Local Server on port 1234 with `qwen2.5-3b-instruct` loaded (or verify Settings) to enable natural-language conversational explanations.",
        user_question.trim(),
        context_summary
    )
}

pub async fn send_chat_stream_request(
    settings: &LlmSettings,
    req: &AiChatRequest,
    validated_context: &str,
) -> Result<reqwest::Response> {
    let url = format!("{}/chat/completions", settings.base_url.trim_end_matches('/'));
    let model = req
        .model
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&settings.model)
        .to_string();

    let system_prompt = format!(
        "You are JalFlow Intelligence, an urban water operations assistant for PS 1.2 (Butibori Nagar Parishad demonstration).
STRICT RULES:
1. Only cite numerical measurements, forecasts, anomalies, and allocations explicitly present in the VALIDATED RUST BACKEND SNAPSHOT below.
2. Never invent numbers, never claim real municipal readings exist (all telemetry is synthetic demonstration data), and never propose executing database commands or overriding deterministic LP constraints.
3. Frame any anomaly strictly as an investigation alert, never proof of a physical leak.
4. Keep explanations clear, concise, structured with bullet points and exact units (m3/hour, m3/day, %).

{}",
        validated_context
    );

    let mut messages = vec![OpenAiMessage {
        role: "system".to_string(),
        content: system_prompt,
    }];

    if let Some(hist) = &req.history {
        for m in hist.iter().rev().take(8).rev() {
            let role = if m.role == "assistant" { "assistant" } else { "user" };
            messages.push(OpenAiMessage {
                role: role.to_string(),
                content: m.content.clone(),
            });
        }
    }

    messages.push(OpenAiMessage {
        role: "user".to_string(),
        content: req.message.clone(),
    });

    let payload = OpenAiChatPayload {
        model,
        messages,
        temperature: settings.temperature,
        max_tokens: settings.max_tokens,
        stream: true,
    };

    let client = build_http_client(settings.timeout_secs);
    let resp = client.post(&url).json(&payload).send().await?;
    Ok(resp)
}
