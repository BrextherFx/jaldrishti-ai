# JalFlow AI — Intelligent Water Distribution for Smarter Cities

**Problem Statement:** PS 1.2 — Smart Water Supply System for Butibori Nagar Parishad  
**Architecture:** React + TypeScript + Vite + MapLibre GL JS frontend · Rust + Axum + SQLite (SQLx) + Polars + `good_lp` backend · LM Studio (`qwen2.5-3b-instruct`) local AI proxy

> **Synthetic Demonstration Disclaimer:** All telemetry, zone geometries around Butibori (`~20.95°N, 79.00°E`), reservoir capacities, pipeline layouts, forecasts, and anomaly alerts in this application are **illustrative synthetic demonstration data** (`is_simulated = true`). They must not be treated as actual Butibori Nagar Parishad municipal measurements or verified physical pipeline GIS coordinates.

---

## Key Capabilities

1. **Dark Municipal Command Centre (`/dashboard`)**
   - Live KPIs: Available Water Supply, Predicted Demand, Active Zones, Water Consumption, Network Health Score, and Active Anomaly Investigation Alerts.
   - Real-time WebSocket stream (`/ws/live`) pushing synthetic sensor ticks, tank level updates, anomaly alerts, and allocation results every 3 seconds.
2. **Interactive Animated GIS Network Map (`/map`)**
   - Built with **MapLibre GL JS** and **CARTO Dark Matter** basemap tiles proxied through the Rust backend (`/api/v1/map/tiles/{z}/{x}/{y}` so API keys remain private on the server), centered on Butibori & MIDC Phase I/II (`~20.93°N, 78.97°E`).
   - Covers **8 distribution zones** using real Google/OSM locality names (Butibori Town, MIDC Phase I Bharkas, Takalghat Town, NH-44 Civil Hub, MIDC Phase II J-Layout A/B, Pipri C/D & BSF Area, Mandawa & Kanholibara Rd, Kolar & Umred Rd East), **12 road-following pipelines** aligned to actual OSRM street geometries and **6 map roundabouts/chowks**, animated flow particles, pulsing flow meters, suspected acoustic leak pins, and a right-side Inspector.
3. **Hydraulic & Acoustic Leak Localization (`/leaks`)**
   - Deterministic physics engine combining **Bernoulli's Principle** ($H = P/(\rho g) + v^2/(2g) + z$), **Continuity Equation** ($\Delta Q = Q_{\text{in}} - Q_{\text{out}}$), **Darcy–Weisbach Friction Drop** ($h_f = f (L/D) (v^2/2g)$), and **Acoustic Cross-Correlation Wave Propagation** ($x = (L - c \cdot \Delta t)/2$).
   - Interactive acoustic schematic and simulator pinpointing suspected leak coordinates directly onto pipeline segments on the MapLibre GIS map.
4. **SolarFlow Energy Intelligence (`/energy`)**
   - Distributed solar-powered IoT telemetry module (**ESP32** + solar panel + LiFePO4 battery + flow/pressure/level sensors + wireless communication) across 8 monitoring nodes (`SOL-A` through `SOL-H`).
   - Simulates day/night solar curves, battery charging/discharging, backup autonomy hours, connectivity status, and low-battery alerts (`solar_stations`, `energy_readings`), strictly isolated from water flow calculations and displayed on the MapLibre map (`solar_monitoring_stations` `#F59E0B` layer).
5. **Live Monitoring (`/monitoring`)**
   - Tracks 32 synthetic sensors across 8 distribution zones (`inlet_flow`, `tank_level`, `outlet_flow`, `zone_consumption`) with zone & time-range filtering (`6h`, `24h`, `72h`).
4. **Demand Forecasting (`/forecasting`)**
   - Rust + **Polars** rolling moving-average baseline compared against a **Ridge Harmonic Autoregressive Regression** model (`ridge-harmonic-ar1-v1.0`).
   - Evaluates both models on withheld synthetic holdout observations (`MAE`, `RMSE`, `MAPE`), separates measured historical values from estimated predictions, and outputs 24-hour hourly + 7-day daily forecasts with 90% intervals.
5. **Anomaly Detection (`/anomalies`)**
   - Combines statistical Z-scores, Polars rolling-average deviation, distribution mass-balance residuals (`outlet_flow` vs `zone_consumption`), and a composite multivariate isolation index.
   - Explicitly framed as **investigation indicators**, never proof of a physical leak, with status workflow (`open` → `investigating` → `resolved` / `dismissed`).
6. **Constrained Water Allocation Engine (`/allocation`)**
   - Deterministic Linear Programming via **`good_lp`** (`microlp` pure-Rust solver) minimising weighted unmet demand across zones subject to:
     - Total allocation $\le$ available supply
     - $0 \le \text{allocated}_i \le \text{demand}_i$
     - Respecting minimum essential service requirements (with priority-weighted slack relaxation diagnostics if total minimum requirements exceed emergency supply).
   - Displays **Before vs After** comparison (Naive Proportional Cut vs Optimised Rust LP).
7. **JalFlow Intelligence Local AI Assistant (`/ai-assistant`)**
   - Backend-proxied SSE streaming integration with **LM Studio** (`http://127.0.0.1:1234/v1`, model `qwen2.5-3b-instruct`, temperature `0.3`, max tokens `1200`).
   - Grounded strictly in verified Rust backend snapshots; never exposes private LLM settings to the browser, never executes SQL or modifies allocations, and provides a deterministic Rust fallback when LM Studio is offline.
8. **Reports & Exports (`/reports`)**
   - Daily supply, zone consumption, forecast, anomaly, and allocation audit reports with **Polars CSV export** (`/api/v1/reports/export.csv`) and client-side **PDF export**.
9. **Settings (`/settings`)**
   - React Hook Form + Zod validated settings for LM Studio endpoint/model/parameters, simulation interval, supply override, shortage mode, and dataset reset.

---

## Project Structure

```text
JalDrishti-AI/
├── backend/                  # Rust + Axum + SQLite + Polars + good_lp server
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs           # Server entry point, CORS, Swagger UI, background sim
│       ├── config/           # Environment configuration
│       ├── models/           # Domain & OpenAPI schemas + WS event types
│       ├── database/         # SQLite schema, parameterized SQLx queries, synthetic seeding
│       ├── simulation/       # Synthetic diurnal telemetry loop & scenario controls
│       ├── forecasting/      # Polars moving-avg baseline & Ridge regression + holdout eval
│       ├── anomaly/          # Statistical threshold, rolling deviation & isolation scoring
│       ├── optimisation/     # Deterministic LP water allocation solver (good_lp)
│       ├── analytics/        # Dashboard overview, zone summaries & report aggregation
│       ├── llm/              # Private LM Studio proxy, model discovery & fallback
│       ├── websocket/        # /ws/live broadcast handler
│       ├── routes/           # /api/v1/* REST endpoints & OpenAPI spec
│       └── services/         # Shared AppState
├── frontend/                 # React + TypeScript + Vite + Tailwind + MapLibre GL JS
│   ├── package.json
│   ├── vite.config.ts        # Vite dev server + /api & /ws proxy to Rust backend
│   └── src/
│       ├── components/       # CommandLayout, KpiCard & shadcn-style UI primitives
│       ├── pages/            # Dashboard, Monitoring, Map, Forecasting, Anomalies, Allocation, AI, Reports, Settings
│       ├── maps/             # Animated MapLibre GL JS WaterNetworkMap
│       ├── hooks/            # useLiveWebSocket
│       ├── stores/           # Zustand store
│       ├── lib/              # Typed REST/SSE API client & formatting helpers
│       ├── types/            # TypeScript domain definitions
│       └── styles/           # Dark municipal theme & MapLibre styles
├── data/
│   ├── butibori_synthetic_network.json   # Illustrative synthetic network topology
│   └── jalflow.db                        # SQLite database (auto-created on backend startup)
└── docs/
    └── ARCHITECTURE.md       # Detailed system architecture & API notes
```

---

## Prerequisites

- **Rust Toolchain** (`rustc` + `cargo`, tested with `rustc 1.100.0`)
- **Node.js & npm** (tested with Node `v24.19.0` / npm `11.17.0`)
- **LM Studio** *(optional for live local LLM; app continues working with deterministic fallback if offline)*

---

## Running Locally

### 1. Start LM Studio (Optional — Local AI Assistant)
1. Open **LM Studio** and load **`qwen2.5-3b-instruct`** (or another OpenAI-compatible chat model).
2. Start the Local Server on port **`1234`** (`http://127.0.0.1:1234/v1`), or run via CLI:
   ```powershell
   lms server start --port 1234
   lms load qwen2.5-3b-instruct
   ```
3. Verify model discovery:
   ```powershell
   Invoke-RestMethod http://127.0.0.1:1234/v1/models
   ```

### 2. Run the Rust Backend (`:8080`)
From the `backend/` directory:
```powershell
cd backend
cargo run
```
On first launch, the backend automatically creates `../data/jalflow.db`, applies the SQLite schema, seeds the 4 synthetic zones, 16 sensors, and 72 hours of historical synthetic readings, runs initial forecasting, anomaly detection, and allocation optimisation, and starts the WebSocket telemetry loop.

- **REST API Base:** `http://127.0.0.1:8080/api/v1`
- **Swagger / OpenAPI UI:** `http://127.0.0.1:8080/docs`
- **OpenAPI JSON:** `http://127.0.0.1:8080/api/v1/openapi.json`
- **WebSocket Live Feed:** `ws://127.0.0.1:8080/ws/live`

#### Optional Environment Variables
| Variable | Default | Description |
|---|---|---|
| `JALFLOW_HOST` | `127.0.0.1` | Bind host |
| `JALFLOW_PORT` | `8080` | Bind port |
| `DATABASE_URL` | `sqlite://../data/jalflow.db?mode=rwc` | SQLite connection string |
| `LM_STUDIO_BASE_URL` | `http://127.0.0.1:1234/v1` | Private backend LM Studio URL |
| `LM_STUDIO_MODEL` | `qwen2.5-3b-instruct` | Default LM Studio model ID |
| `CARTO_API_KEY` | *(configured in backend)* | Optional override for CARTO Basemaps Dark Matter tile proxy |
| `SIMULATION_INTERVAL_MS` | `3000` | Live synthetic tick interval |

### 3. Run the React Frontend (`:5173`)
From the `frontend/` directory:
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser. Vite proxies `/api/*` and `/ws/*` seamlessly to `http://127.0.0.1:8080`.

For a production build:
```powershell
cd frontend
npm run build
```

---

## Testing & Verification

### Backend Unit & Integration Tests
```powershell
cd backend
cargo test
```
Covers LP allocation constraints (surplus, constrained shortage, infeasible emergency minimum relaxation), Polars rolling moving average, Polars Z-score spike detection, and end-to-end in-memory SQLite seeding + forecasting + anomaly + optimisation execution.

### Frontend Typecheck & Production Build
```powershell
cd frontend
npm run build
```

---

## Water Shortage Demonstration Scenario

1. Open **Dashboard** (`/dashboard`) and click **`Run Shortage Allocation Demo`** (or **`Shortage Demo`** in the top header bar).
2. The simulator lowers available reservoir supply by ~38% (`~471 m³/hr`) while maintaining Zone B's synthetic distribution divergence alert.
3. On **Water Allocation** (`/allocation`), adjust priority weights (e.g., `1.00` for Zone D Healthcare/Civic Hub, `0.65` for Zone B MIDC Industrial) and click **`Optimise Water Allocation`**.
4. Inspect the **Before vs After** bar chart: naive proportional cutting starves essential healthcare demand, whereas the Rust LP solver preserves 100% of Zone D and all essential minimum floors across zones.
5. Open **AI Assistant** (`/ai-assistant`) and click `"Explain today's water allocation."` or `"Why is Zone B showing an abnormal flow?"` to get an explanation grounded strictly in the live Rust telemetry snapshot.

---

## Presentations (`docs/`)

- [JALSETU_JalFlow_Hackathon_Presentation.pptx](docs/JALSETU_JalFlow_Hackathon_Presentation.pptx) — 12-slide full Hackathon Pitch Deck covering PS 1.2 Butibori, system architecture, road-aligned MapLibre GIS, hydraulic & acoustic leak localization, Polars forecasting, `good_lp` allocation, SolarFlow energy, local Qwen2.5-3B AI, and phased cost plan (generated by [docs/build_hackathon_deck.py](docs/build_hackathon_deck.py)).
- [JALSETU_Butibori_Project_Cost_Deck.pptx](docs/JALSETU_Butibori_Project_Cost_Deck.pptx) — 10-slide detailed Cost & Expenditure breakdown (`₹4.36 Lakh` 1 km pilot, `₹99.36 Lakh` 130-station municipal rollout, `₹6.06 Lakh/yr` illustrative OPEX, `₹1,29,66,000` 5-year TCO) (generated by [docs/build_jalsetu_deck.py](docs/build_jalsetu_deck.py)).
