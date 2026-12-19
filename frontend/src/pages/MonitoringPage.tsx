import { useEffect, useMemo, useState } from 'react'
import { Activity, Droplets, Filter, RefreshCw } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SelectNative } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { cn, formatDateTime, formatNum, formatShortTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'
import type { FlowReading, Sensor } from '@/types'

export function MonitoringPage() {
  const overview = useJalFlowStore((s) => s.overview)
  const [zoneFilter, setZoneFilter] = useState<string>('all')
  const [rangeFilter, setRangeFilter] = useState<'6h' | '24h' | '72h'>('24h')
  const [selectedSensor, setSelectedSensor] = useState<Sensor | null>(null)
  const [readings, setReadings] = useState<FlowReading[]>([])
  const [loading, setLoading] = useState(false)

  const loadReadings = async () => {
    setLoading(true)
    try {
      const limit = rangeFilter === '6h' ? 400 : rangeFilter === '24h' ? 800 : 1600
      const data = await api.getReadings({
        zone_id: zoneFilter === 'all' ? undefined : zoneFilter,
        limit,
      })
      setReadings(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReadings()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoneFilter, rangeFilter, overview?.updated_at])

  const filteredSensors = useMemo(() => {
    if (!overview) return []
    const list =
      zoneFilter === 'all'
        ? overview.sensors
        : overview.sensors.filter((s) => s.zone_id === zoneFilter)
    return list
  }, [overview, zoneFilter])

  useEffect(() => {
    if (!selectedSensor && filteredSensors.length > 0) {
      setSelectedSensor(filteredSensors[0])
    } else if (selectedSensor) {
      const fresh = overview?.sensors.find((s) => s.id === selectedSensor.id)
      if (fresh) setSelectedSensor(fresh)
    }
  }, [filteredSensors, overview?.sensors, selectedSensor])

  // Build pivoted chart series by timestamp for selected zone or first zone
  const chartData = useMemo(() => {
    const targetZone = zoneFilter === 'all' ? 'zone-a' : zoneFilter
    const byTs = new Map<
      string,
      {
        time: string
        rawTs: string
        inlet?: number
        outlet?: number
        consumption?: number
        tank?: number
      }
    >()

    const ordered = [...readings].reverse()
    for (const r of ordered) {
      if (r.zone_id !== targetZone) continue
      const existing = byTs.get(r.timestamp) ?? {
        time: formatShortTime(r.timestamp),
        rawTs: r.timestamp,
      }
      if (r.sensor_type === 'inlet_flow' || r.sensor_type === 'reservoir_inlet') {
        existing.inlet = r.flow_rate
      } else if (r.sensor_type === 'outlet_flow') {
        existing.outlet = r.flow_rate
      } else if (r.sensor_type === 'zone_consumption') {
        existing.consumption = r.flow_rate
      } else if (r.sensor_type === 'tank_level') {
        existing.tank = r.flow_rate
      }
      byTs.set(r.timestamp, existing)
    }
    return Array.from(byTs.values()).slice(-48)
  }, [readings, zoneFilter])

  if (!overview) return null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#22D3EE]" />
            Live Water Monitoring
          </h1>
          <p className="text-xs text-muted-foreground">
            Inlet, outlet, tank level & zone consumption across 16 synthetic monitoring points
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
          </div>
          <SelectNative
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="w-52"
          >
            <option value="all">All Distribution Zones</option>
            {overview.zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} — {z.name.replace(' (Synthetic)', '')}
              </option>
            ))}
          </SelectNative>
          <SelectNative
            value={rangeFilter}
            onChange={(e) => setRangeFilter(e.target.value as '6h' | '24h' | '72h')}
            className="w-36"
          >
            <option value="6h">Last 6 Hours</option>
            <option value="24h">Last 24 Hours</option>
            <option value="72h">All 72 Hours</option>
          </SelectNative>
          <Button size="sm" variant="secondary" onClick={loadReadings} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Historical Multi-Signal Flow Chart + Tank Level Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>
              Historical Flow Balance —{' '}
              {zoneFilter === 'all'
                ? 'Zone A (Select a zone above to switch)'
                : overview.zones.find((z) => z.id === zoneFilter)?.name}
            </CardTitle>
            <CardDescription>
              Inlet vs Outlet vs Zone Consumption (m³/hr · Synthetic Telemetry)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="time" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--popover)',
                    borderColor: 'var(--border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="inlet"
                  name="Inlet Flow (m³/hr)"
                  stroke="#0EA5E9"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="outlet"
                  name="Outlet Flow (m³/hr)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="consumption"
                  name="Zone Consumption (m³/hr)"
                  stroke="#22D3EE"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Selected Sensor Detail</CardTitle>
            <CardDescription>Click any monitoring point below to inspect</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectedSensor ? (
              <>
                <div className="rounded-xl border border-[#0EA5E9]/35 bg-background/80 p-3.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="cyan">{selectedSensor.id}</Badge>
                    <Badge variant="success">SYNTHETIC ONLINE</Badge>
                  </div>
                  <div className="mt-2 text-sm font-semibold">{selectedSensor.name}</div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-mono-num text-3xl font-bold text-[#22D3EE]">
                      {formatNum(selectedSensor.latest_value)}
                    </span>
                    <span className="text-xs text-muted-foreground">{selectedSensor.unit}</span>
                  </div>
                  <div className="mt-2 text-[11px] text-muted-foreground">
                    Updated: {formatDateTime(selectedSensor.latest_timestamp)}
                  </div>
                </div>
                <div className="space-y-1.5 rounded-xl border border-border bg-muted/40 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Zone ID</span>
                    <span className="font-mono-num">{selectedSensor.zone_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sensor Role</span>
                    <span className="capitalize">
                      {selectedSensor.sensor_type.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Coordinates (Approx.)</span>
                    <span className="font-mono-num">
                      {selectedSensor.latitude.toFixed(4)}, {selectedSensor.longitude.toFixed(4)}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Select a monitoring point.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Monitoring Points Grid */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#0EA5E9]" />
            Simulated Sensor Matrix ({filteredSensors.length} Active Meters)
          </CardTitle>
          <CardDescription>
            Every reading is tagged `is_simulated = true` in SQLite
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {filteredSensors.map((s) => {
              const active = selectedSensor?.id === s.id
              return (
                <button
                  key={s.id}
                  onClick={() => setSelectedSensor(s)}
                  className={cn(
                    'flex flex-col justify-between rounded-xl border p-3 text-left transition-all cursor-pointer',
                    active
                      ? 'border-[#22D3EE] bg-muted shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                      : 'border-border bg-background/75 hover:border-[#0EA5E9]/50',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-semibold text-[#22D3EE]">
                      {s.id}
                    </span>
                    <Badge variant="muted" className="text-[10px]">
                      {s.sensor_type.replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="mt-2 text-xs font-medium text-foreground">{s.name}</div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="font-mono-num text-lg font-bold text-foreground">
                      {formatNum(s.latest_value)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{s.unit}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
