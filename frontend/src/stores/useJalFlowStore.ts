import { create } from 'zustand'
import { api } from '@/lib/api'
import type {
  AiStatusResponse,
  AllocationEntry,
  AllocationRunResponse,
  Anomaly,
  DashboardOverview,
  EnergyOverviewResponse,
  ForecastResponse,
  HydraulicsAnalysisResponse,
  OptimiseAllocationRequest,
  PipelineInfo,
  Sensor,
  SimulateEnergyRequest,
  SimulateLeakRequest,
  SimulationStatus,
  ZoneSummary,
} from '@/types'

interface JalFlowState {
  overview: DashboardOverview | null
  energyOverview: EnergyOverviewResponse | null
  forecast: ForecastResponse | null
  anomalies: Anomaly[]
  latestAllocationRun: AllocationRunResponse | null
  allocationHistory: AllocationEntry[]
  aiStatus: AiStatusResponse | null
  wsConnected: boolean
  sidebarCollapsed: boolean
  theme: 'dark' | 'light'
  selectedZoneId: string | null
  selectedSensorId: string | null
  isLoading: boolean
  error: string | null
  liveFlowHistory: {
    timestamp: string
    supply: number
    demand: number
    consumption: number
  }[]

  setSidebarCollapsed: (v: boolean) => void
  setTheme: (theme: 'dark' | 'light') => void
  toggleTheme: () => void
  setSelectedZoneId: (id: string | null) => void
  setSelectedSensorId: (id: string | null) => void
  setWsConnected: (v: boolean) => void

  loadInitialData: () => Promise<void>
  refreshOverview: () => Promise<void>
  refreshForecast: (runNew?: boolean) => Promise<void>
  refreshAnomalies: (detect?: boolean) => Promise<void>
  refreshAiStatus: () => Promise<void>
  refreshAllocationHistory: () => Promise<void>

  toggleSimulation: () => Promise<void>
  controlScenario: (opts: {
    shortage_mode?: boolean
    shortage_factor?: number
    zone_b_anomaly_injected?: boolean
    available_supply_m3_hr?: number
  }) => Promise<void>
  resetSimulation: () => Promise<void>
  optimiseAllocation: (req: OptimiseAllocationRequest) => Promise<AllocationRunResponse>
  updateAnomalyStatus: (id: number, status: string) => Promise<void>
  simulateHydraulicLeak: (req: SimulateLeakRequest) => Promise<HydraulicsAnalysisResponse>
  simulateEnergy: (req: SimulateEnergyRequest) => Promise<EnergyOverviewResponse>

  applyFlowUpdate: (payload: {
    timestamp: string
    available_supply_m3_hr: number
    total_consumption_m3_hr: number
    total_predicted_demand_m3_hr: number
    network_health_score: number
    zones: ZoneSummary[]
    sensors: Sensor[]
    pipelines: PipelineInfo[]
  }) => void
  applyTankUpdate: (tanks: { zone_id: string; sensor_id: string; tank_level_pct: number }[]) => void
  applyAnomalyDetected: (anomaly: Anomaly) => void
  applyAllocationUpdated: (run: AllocationRunResponse) => void
  applySystemStatus: (sim: SimulationStatus, lmConnected: boolean) => void
  applyHydraulicsUpdated: (hydraulics: HydraulicsAnalysisResponse) => void
  applyEnergyUpdated: (energyOverview: EnergyOverviewResponse) => void
}

export const useJalFlowStore = create<JalFlowState>((set, get) => ({
  overview: null,
  energyOverview: null,
  forecast: null,
  anomalies: [],
  latestAllocationRun: null,
  allocationHistory: [],
  aiStatus: null,
  wsConnected: false,
  sidebarCollapsed: false,
  theme: (typeof window !== 'undefined' && window.localStorage.getItem('jalflow-theme') === 'light'
    ? 'light'
    : 'dark') as 'dark' | 'light',
  selectedZoneId: null,
  selectedSensorId: null,
  isLoading: false,
  error: null,
  liveFlowHistory: [],

  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      window.localStorage.setItem('jalflow-theme', theme)
    }
    set({ theme })
  },
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark'
    get().setTheme(next)
  },
  setSelectedZoneId: (id) => set({ selectedZoneId: id, selectedSensorId: null }),
  setSelectedSensorId: (id) => set({ selectedSensorId: id }),
  setWsConnected: (v) => set({ wsConnected: v }),

  loadInitialData: async () => {
    set({ isLoading: true, error: null })
    try {
      const [overview, energyOverview, forecast, anomalies, allocHistory, aiStatus] = await Promise.all([
        api.getDashboardOverview(),
        api.getEnergyOverview(),
        api.getForecast(),
        api.getAnomalies(),
        api.getAllocationHistory(),
        api.getAiStatus(),
      ])
      const timeBuckets = new Map<string, { demand: number; consumption: number }>()
      for (const pt of forecast.historical_comparison) {
        if (pt.is_forecast || pt.observed_measured === null) continue
        const cur = timeBuckets.get(pt.timestamp) ?? { demand: 0, consumption: 0 }
        cur.demand += pt.regression_estimate
        cur.consumption += pt.observed_measured
        timeBuckets.set(pt.timestamp, cur)
      }
      const histPoints = Array.from(timeBuckets.entries())
        .slice(-10)
        .map(([iso, vals]) => ({
          timestamp: new Date(iso).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }),
          supply: overview.available_water_supply_m3_hr,
          demand: Math.round(vals.demand * 10) / 10,
          consumption: Math.round(vals.consumption * 10) / 10,
        }))

      const ts = new Date(overview.updated_at).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      set({
        overview,
        energyOverview,
        forecast,
        anomalies,
        allocationHistory: allocHistory,
        aiStatus,
        isLoading: false,
        liveFlowHistory:
          histPoints.length >= 2
            ? [
                ...histPoints,
                {
                  timestamp: ts,
                  supply: overview.available_water_supply_m3_hr,
                  demand: overview.total_predicted_demand_m3_hr,
                  consumption: overview.total_consumption_m3_hr,
                },
              ]
            : [
                {
                  timestamp: ts,
                  supply: overview.available_water_supply_m3_hr,
                  demand: overview.total_predicted_demand_m3_hr,
                  consumption: overview.total_consumption_m3_hr,
                },
              ],
      })
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to connect to JalFlow Rust backend',
      })
    }
  },

  refreshOverview: async () => {
    const overview = await api.getDashboardOverview()
    set({ overview })
  },

  refreshForecast: async (runNew = false) => {
    const forecast = runNew ? await api.runForecast() : await api.getForecast()
    set({ forecast })
  },

  refreshAnomalies: async (detect = false) => {
    const anomalies = detect ? await api.detectAnomalies() : await api.getAnomalies()
    set({ anomalies })
    await get().refreshOverview()
  },

  refreshAiStatus: async () => {
    const aiStatus = await api.getAiStatus()
    set({ aiStatus })
  },

  refreshAllocationHistory: async () => {
    const allocationHistory = await api.getAllocationHistory()
    set({ allocationHistory })
  },

  toggleSimulation: async () => {
    const running = get().overview?.simulation.running ?? true
    const sim = running ? await api.stopSimulation() : await api.startSimulation()
    set((s) => ({
      overview: s.overview ? { ...s.overview, simulation: sim } : s.overview,
    }))
  },

  controlScenario: async (opts) => {
    const sim = await api.controlSimulation(opts)
    const overview = await api.getDashboardOverview()
    const anomalies = await api.getAnomalies()
    set({
      overview: { ...overview, simulation: sim },
      anomalies,
    })
  },

  resetSimulation: async () => {
    await api.resetSimulation()
    await get().loadInitialData()
  },

  optimiseAllocation: async (req) => {
    const run = await api.optimiseAllocation(req)
    const history = await api.getAllocationHistory()
    const overview = await api.getDashboardOverview()
    set({
      latestAllocationRun: run,
      allocationHistory: history,
      overview,
    })
    return run
  },

  updateAnomalyStatus: async (id, status) => {
    const updated = await api.updateAnomalyStatus(id, status)
    set((s) => ({
      anomalies: s.anomalies.map((a) => (a.id === id ? updated : a)),
    }))
    await get().refreshOverview()
  },

  simulateHydraulicLeak: async (req) => {
    const hydraulics = await api.simulateHydraulicLeak(req)
    set((s) => ({
      overview: s.overview ? { ...s.overview, hydraulics } : s.overview,
    }))
    return hydraulics
  },

  simulateEnergy: async (req) => {
    const energyOverview = await api.simulateEnergy(req)
    set((s) => ({
      energyOverview,
      overview: s.overview ? { ...s.overview, solar_stations: energyOverview.stations } : s.overview,
    }))
    return energyOverview
  },

  applyFlowUpdate: (payload) => {
    set((s) => {
      const ts = new Date(payload.timestamp).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      const nextHist = [
        ...s.liveFlowHistory.slice(-23),
        {
          timestamp: ts,
          supply: payload.available_supply_m3_hr,
          demand: payload.total_predicted_demand_m3_hr,
          consumption: payload.total_consumption_m3_hr,
        },
      ]
      if (!s.overview) return { liveFlowHistory: nextHist }
      const avgTank =
        payload.zones.length > 0
          ? payload.zones.reduce((acc, z) => acc + z.tank_level_pct, 0) / payload.zones.length
          : s.overview.avg_tank_level_pct
      return {
        liveFlowHistory: nextHist,
        overview: {
          ...s.overview,
          available_water_supply_m3_hr: payload.available_supply_m3_hr,
          total_consumption_m3_hr: payload.total_consumption_m3_hr,
          total_predicted_demand_m3_hr: payload.total_predicted_demand_m3_hr,
          network_health_score: payload.network_health_score,
          avg_tank_level_pct: Math.round(avgTank * 100) / 100,
          zones: payload.zones,
          sensors: payload.sensors,
          pipelines: payload.pipelines,
          updated_at: payload.timestamp,
        },
      }
    })
  },

  applyTankUpdate: (tanks) => {
    set((s) => {
      if (!s.overview) return {}
      const map = new Map(tanks.map((t) => [t.zone_id, t.tank_level_pct]))
      const zones = s.overview.zones.map((z) => ({
        ...z,
        tank_level_pct: map.get(z.id) ?? z.tank_level_pct,
      }))
      return {
        overview: { ...s.overview, zones },
      }
    })
  },

  applyAnomalyDetected: (anomaly) => {
    set((s) => {
      const exists = s.anomalies.some((a) => a.id === anomaly.id)
      const anomalies = exists
        ? s.anomalies.map((a) => (a.id === anomaly.id ? anomaly : a))
        : [anomaly, ...s.anomalies]
      const activeCount = anomalies.filter(
        (a) => a.status === 'open' || a.status === 'investigating',
      ).length
      const criticalCount = anomalies.filter(
        (a) => (a.status === 'open' || a.status === 'investigating') && a.severity === 'critical',
      ).length
      return {
        anomalies,
        overview: s.overview
          ? {
              ...s.overview,
              recent_alerts: anomalies.slice(0, 15),
              active_anomalies_count: activeCount,
              critical_anomalies_count: criticalCount,
            }
          : null,
      }
    })
  },

  applyAllocationUpdated: (run) => {
    set((s) => ({
      latestAllocationRun: run,
      overview: s.overview
        ? {
            ...s.overview,
            total_allocated_supply_m3_hr: run.total_allocated_supply,
            total_unmet_demand_m3_hr: run.total_unmet_demand,
          }
        : null,
    }))
  },

  applySystemStatus: (sim, lmConnected) => {
    set((s) => ({
      overview: s.overview ? { ...s.overview, simulation: sim } : null,
      aiStatus: s.aiStatus ? { ...s.aiStatus, connected: lmConnected } : s.aiStatus,
    }))
  },

  applyHydraulicsUpdated: (hydraulics) => {
    set((s) => ({
      overview: s.overview ? { ...s.overview, hydraulics } : null,
    }))
  },

  applyEnergyUpdated: (energyOverview) => {
    set((s) => ({
      energyOverview,
      overview: s.overview ? { ...s.overview, solar_stations: energyOverview.stations } : s.overview,
    }))
  },
}))
