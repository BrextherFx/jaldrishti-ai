import type {
  AiStatusResponse,
  AllocationEntry,
  AllocationRunResponse,
  Anomaly,
  ChatMessage,
  DashboardOverview,
  EnergyAlert,
  EnergyOverviewResponse,
  EnergyReading,
  FlowReading,
  ForecastResponse,
  HydraulicsAnalysisResponse,
  OptimiseAllocationRequest,
  ReportsSummaryResponse,
  SettingsPayload,
  SimulateEnergyRequest,
  SimulateLeakRequest,
  SimulationStatus,
  SolarStation,
  SolarStationDetailResponse,
  ZoneDetailResponse,
  ZoneSummary,
} from '@/types'

const BASE = '/api/v1'

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })
  if (!res.ok) {
    const errBody = await res.text()
    throw new Error(errBody || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  getDashboardOverview: () => requestJson<DashboardOverview>('/dashboard/overview'),
  getZones: () => requestJson<ZoneSummary[]>('/zones'),
  getZoneDetail: (id: string) => requestJson<ZoneDetailResponse>(`/zones/${encodeURIComponent(id)}`),
  getReadings: (params?: { zone_id?: string; sensor_id?: string; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params?.zone_id) qs.set('zone_id', params.zone_id)
    if (params?.sensor_id) qs.set('sensor_id', params.sensor_id)
    if (params?.limit) qs.set('limit', String(params.limit))
    const qStr = qs.toString()
    return requestJson<FlowReading[]>(`/monitoring/readings${qStr ? `?${qStr}` : ''}`)
  },
  startSimulation: () => requestJson<SimulationStatus>('/simulation/start', { method: 'POST' }),
  stopSimulation: () => requestJson<SimulationStatus>('/simulation/stop', { method: 'POST' }),
  resetSimulation: () => requestJson<SimulationStatus>('/simulation/reset', { method: 'POST' }),
  controlSimulation: (body: {
    shortage_mode?: boolean
    shortage_factor?: number
    zone_b_anomaly_injected?: boolean
    available_supply_m3_hr?: number
  }) =>
    requestJson<SimulationStatus>('/simulation/control', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getForecast: (horizon?: 'hourly' | 'daily') =>
    requestJson<ForecastResponse>(`/forecast${horizon ? `?horizon=${horizon}` : ''}`),
  runForecast: () => requestJson<ForecastResponse>('/forecast/run', { method: 'POST' }),
  getAnomalies: () => requestJson<Anomaly[]>('/anomalies'),
  detectAnomalies: () => requestJson<Anomaly[]>('/anomalies/detect', { method: 'POST' }),
  updateAnomalyStatus: (id: number, status: string) =>
    requestJson<Anomaly>(`/anomalies/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  optimiseAllocation: (body: OptimiseAllocationRequest) =>
    requestJson<AllocationRunResponse>('/allocation/optimise', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getAllocationHistory: () => requestJson<AllocationEntry[]>('/allocation/history'),
  getAiStatus: () => requestJson<AiStatusResponse>('/ai/status'),
  getAiModels: () => requestJson<string[]>('/ai/models'),
  getReportsSummary: () => requestJson<ReportsSummaryResponse>('/reports/summary'),
  getHydraulicsLeaks: () => requestJson<HydraulicsAnalysisResponse>('/hydraulics/leaks'),
  simulateHydraulicLeak: (payload: SimulateLeakRequest) =>
    requestJson<HydraulicsAnalysisResponse>('/hydraulics/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getEnergyOverview: () => requestJson<EnergyOverviewResponse>('/energy/overview'),
  getEnergyStations: () => requestJson<SolarStation[]>('/energy/stations'),
  getEnergyStationDetail: (id: string) =>
    requestJson<SolarStationDetailResponse>(`/energy/stations/${encodeURIComponent(id)}`),
  getEnergyReadings: (params?: { station_id?: string; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params?.station_id) qs.set('station_id', params.station_id)
    if (params?.limit) qs.set('limit', String(params.limit))
    const qStr = qs.toString()
    return requestJson<EnergyReading[]>(`/energy/readings${qStr ? `?${qStr}` : ''}`)
  },
  getEnergyAlerts: () => requestJson<EnergyAlert[]>('/energy/alerts'),
  simulateEnergy: (payload: SimulateEnergyRequest) =>
    requestJson<EnergyOverviewResponse>('/energy/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSettings: () => requestJson<SettingsPayload>('/settings'),
  updateSettings: (payload: SettingsPayload) =>
    requestJson<SettingsPayload>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  csvExportUrl: `${BASE}/reports/export.csv`,

  async streamAiChat(
    message: string,
    history: ChatMessage[],
    model: string | undefined,
    onToken: (token: string, meta: { mode: 'lm_studio' | 'fallback'; model: string }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const res = await fetch(`${BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        history: history.map((m) => ({ role: m.role, content: m.content })),
        model,
      }),
      signal,
    })
    if (!res.ok || !res.body) {
      throw new Error(`AI chat request failed (${res.status})`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const raw of lines) {
        const line = raw.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const parsed = JSON.parse(payload) as {
            token?: string
            mode?: 'lm_studio' | 'fallback'
            model?: string
          }
          if (parsed.token) {
            onToken(parsed.token, {
              mode: parsed.mode ?? 'lm_studio',
              model: parsed.model ?? 'qwen2.5-3b-instruct',
            })
          }
        } catch {
          // ignore malformed keepalive lines
        }
      }
    }
  },
}
