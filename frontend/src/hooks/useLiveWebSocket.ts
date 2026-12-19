import { useEffect } from 'react'
import { useJalFlowStore } from '@/stores/useJalFlowStore'
import type {
  AllocationRunResponse,
  Anomaly,
  EnergyOverviewResponse,
  HydraulicsAnalysisResponse,
  PipelineInfo,
  Sensor,
  SimulationStatus,
  ZoneSummary,
} from '@/types'

type WsEnvelope =
  | {
      event: 'flow_updated'
      data: {
        timestamp: string
        tick: number
        available_supply_m3_hr: number
        total_consumption_m3_hr: number
        total_predicted_demand_m3_hr: number
        network_health_score: number
        zones: ZoneSummary[]
        sensors: Sensor[]
        pipelines: PipelineInfo[]
      }
    }
  | {
      event: 'tank_updated'
      data: {
        timestamp: string
        tanks: { zone_id: string; sensor_id: string; tank_level_pct: number }[]
      }
    }
  | {
      event: 'anomaly_detected'
      data: {
        timestamp: string
        anomaly: Anomaly
      }
    }
  | {
      event: 'allocation_updated'
      data: {
        timestamp: string
        run: AllocationRunResponse
      }
    }
  | {
      event: 'system_status'
      data: {
        timestamp: string
        simulation: SimulationStatus
        lm_studio_connected: boolean
      }
    }
  | {
      event: 'hydraulics_updated'
      data: {
        timestamp: string
        hydraulics: HydraulicsAnalysisResponse
      }
    }
  | {
      event: 'energy_updated'
      data: {
        timestamp: string
        overview: EnergyOverviewResponse
      }
    }

export function useLiveWebSocket() {
  const setWsConnected = useJalFlowStore((s) => s.setWsConnected)
  const applyFlowUpdate = useJalFlowStore((s) => s.applyFlowUpdate)
  const applyTankUpdate = useJalFlowStore((s) => s.applyTankUpdate)
  const applyAnomalyDetected = useJalFlowStore((s) => s.applyAnomalyDetected)
  const applyAllocationUpdated = useJalFlowStore((s) => s.applyAllocationUpdated)
  const applySystemStatus = useJalFlowStore((s) => s.applySystemStatus)
  const applyHydraulicsUpdated = useJalFlowStore((s) => s.applyHydraulicsUpdated)
  const applyEnergyUpdated = useJalFlowStore((s) => s.applyEnergyUpdated)

  useEffect(() => {
    let ws: WebSocket | null = null
    let closed = false
    let retryTimer: number | undefined

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${protocol}//${window.location.host}/ws/live`
      ws = new WebSocket(wsUrl)

      ws.onopen = () => {
        setWsConnected(true)
      }

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as WsEnvelope
          switch (msg.event) {
            case 'flow_updated':
              applyFlowUpdate(msg.data)
              break
            case 'tank_updated':
              applyTankUpdate(msg.data.tanks)
              break
            case 'anomaly_detected':
              applyAnomalyDetected(msg.data.anomaly)
              break
            case 'allocation_updated':
              applyAllocationUpdated(msg.data.run)
              break
            case 'system_status':
              applySystemStatus(msg.data.simulation, msg.data.lm_studio_connected)
              break
            case 'hydraulics_updated':
              applyHydraulicsUpdated(msg.data.hydraulics)
              break
            case 'energy_updated':
              applyEnergyUpdated(msg.data.overview)
              break
          }
        } catch {
          // ignore malformed frames
        }
      }

      ws.onclose = () => {
        setWsConnected(false)
        if (!closed) {
          retryTimer = window.setTimeout(connect, 2500)
        }
      }

      ws.onerror = () => {
        ws?.close()
      }
    }

    connect()

    return () => {
      closed = true
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      ws?.close()
    }
  }, [
    setWsConnected,
    applyFlowUpdate,
    applyTankUpdate,
    applyAnomalyDetected,
    applyAllocationUpdated,
    applySystemStatus,
    applyHydraulicsUpdated,
    applyEnergyUpdated,
  ])
}
