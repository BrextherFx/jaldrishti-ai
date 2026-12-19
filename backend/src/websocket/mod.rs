use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    response::IntoResponse,
};
use futures::{SinkExt, StreamExt};
use tokio::sync::broadcast;
use tracing::debug;

use crate::models::WsLiveEvent;
use crate::services::AppState;

pub async fn ws_live_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: AppState) {
    let (mut sender, mut receiver) = socket.split();
    let mut rx: broadcast::Receiver<WsLiveEvent> = state.ws_tx.subscribe();

    // Send initial system_status event on connect
    let initial = {
        let sim = state.sim.read().await.to_status();
        WsLiveEvent::SystemStatus {
            timestamp: chrono::Utc::now().to_rfc3339(),
            simulation: sim,
            lm_studio_connected: state.last_llm_connected.load(std::sync::atomic::Ordering::Relaxed),
        }
    };
    if let Ok(json) = serde_json::to_string(&initial) {
        let _ = sender.send(Message::Text(json.into())).await;
    }

    let mut send_task = tokio::spawn(async move {
        while let Ok(evt) = rx.recv().await {
            if let Ok(json) = serde_json::to_string(&evt) {
                if sender.send(Message::Text(json.into())).await.is_err() {
                    break;
                }
            }
        }
    });

    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.next().await {
            if matches!(msg, Message::Close(_)) {
                break;
            }
        }
    });

    tokio::select! {
        _ = (&mut send_task) => recv_task.abort(),
        _ = (&mut recv_task) => send_task.abort(),
    }
    debug!("WebSocket client disconnected");
}
