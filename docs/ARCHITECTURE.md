# JalFlow AI — System Architecture & API Guide

## 1. Separation of Responsibilities

| Layer | Technology | Responsibility |
|---|---|---|
| **Presentation & GIS** | React 19, TypeScript, Tailwind CSS, MapLibre GL JS, Recharts, Motion | Command-centre dashboard, animated hydraulic network map, interactive forms, PDF download, SSE streaming chat UI |
| **API & Real-time Gateway** | Rust (`axum`, `tower-http`, `utoipa`) | Input validation, REST endpoints (`/api/v1/*`), OpenAPI 3.0 spec (`/docs`), WebSocket broadcast (`/ws/live`) |
| **Water Intelligence Engines** | Rust (`polars`, `good_lp` + `microlp`) | Moving-average & Ridge harmonic demand forecasting with holdout evaluation; Z-score + mass-balance anomaly detection; deterministic constrained LP allocation |
| **Persistence** | SQLite (`sqlx` parameterized queries) | Zones, sensors, historical & live synthetic readings, demand forecasts, anomaly investigation alerts, allocation run audit log |
| **Local AI Gateway** | Rust (`reqwest`) → LM Studio (`http://127.0.0.1:1234/v1`) | Private backend-only proxy to `qwen2.5-3b-instruct` with validated context injection and deterministic offline fallback |

## 2. Deterministic AI Guardrails

- LM Studio never computes water telemetry, forecasts, or allocations.
- LM Studio cannot execute SQL queries or mutate system state.
- Every chat request builds a fresh `SYSTEM CONTEXT — VALIDATED RUST BACKEND SNAPSHOT` directly from SQLite & Rust analytics and instructs the model to cite only those exact synthetic figures.
- When LM Studio is unreachable or times out (60s limit), the backend emits a clean deterministic fallback response summarizing live metrics.

## 3. REST API Summary (`/api/v1`)

- `GET /health` — Backend readiness probe
- `GET /dashboard/overview` — Full command-centre overview (KPIs, zones, sensors, reservoirs, pumps, pipelines, alerts)
- `GET /zones`, `GET /zones/{id}` — Zone summary & detailed sensor history
- `GET /monitoring/readings` — Filtered flow/tank readings (`zone_id`, `sensor_id`, `limit`)
- `POST /simulation/start`, `POST /simulation/stop`, `POST /simulation/reset`, `POST /simulation/control` — Synthetic telemetry controls
- `GET /forecast`, `POST /forecast/run` — Forecast horizons (hourly & daily) and holdout evaluation (`MAE`, `RMSE`, `MAPE`)
- `GET /anomalies`, `POST /anomalies/detect`, `PATCH /anomalies/{id}/status` — Anomaly investigation lifecycle
- `GET /hydraulics/leaks`, `POST /hydraulics/simulate` — Bernoulli, Continuity, Darcy–Weisbach & Acoustic wave propagation leak localization
- `GET /energy/overview`, `GET /energy/stations`, `GET /energy/stations/{id}`, `GET /energy/readings`, `GET /energy/alerts`, `POST /energy/simulate` — SolarFlow ESP32 + solar/battery monitoring (isolated from water hydraulics)
- `GET /map/tiles/{z}/{x}/{y}` — Server-side CARTO Dark Matter basemap tile proxy
- `POST /allocation/optimise`, `GET /allocation/history` — Constrained LP optimisation & audit log
- `GET /ai/status`, `GET /ai/models`, `POST /ai/chat` — LM Studio status, model discovery & SSE chat proxy
- `GET /reports/summary`, `GET /reports/export.csv` — Aggregated JSON report & Polars CSV download
- `GET /settings`, `PUT /settings` — System & LM Studio configuration
- `GET /ws/live` — Live WebSocket event stream (`flow_updated`, `tank_updated`, `anomaly_detected`, `allocation_updated`, `system_status`)
