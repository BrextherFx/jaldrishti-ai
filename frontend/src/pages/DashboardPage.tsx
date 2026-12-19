import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Crosshair,
  Droplets,
  Gauge,
  MapPin,
  ShieldCheck,
  Sliders,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { KpiCard } from '@/components/KpiCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/controls'
import { WaterNetworkMap } from '@/maps/WaterNetworkMap'
import { cn, formatDateTime, formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function DashboardPage() {
  const navigate = useNavigate()
  const overview = useJalFlowStore((s) => s.overview)
  const liveFlowHistory = useJalFlowStore((s) => s.liveFlowHistory)
  const selectedZoneId = useJalFlowStore((s) => s.selectedZoneId)
  const selectedSensorId = useJalFlowStore((s) => s.selectedSensorId)
  const setSelectedZoneId = useJalFlowStore((s) => s.setSelectedZoneId)
  const setSelectedSensorId = useJalFlowStore((s) => s.setSelectedSensorId)
  const controlScenario = useJalFlowStore((s) => s.controlScenario)
  const optimiseAllocation = useJalFlowStore((s) => s.optimiseAllocation)

  if (!overview) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-[500px]" />
      </div>
    )
  }

  const zoneComparisonData = overview.zones.map((z) => ({
    name: z.code,
    Supply: z.allocated_supply,
    Demand: z.predicted_demand,
    Consumed: z.current_consumption,
  }))

  const handleRunShortageWalkthrough = async () => {
    await controlScenario({
      shortage_mode: true,
      shortage_factor: 0.62,
      zone_b_anomaly_injected: true,
    })
    await optimiseAllocation({ available_supply: 917.6 })
    navigate('/allocation')
  }

  return (
    <div className="space-y-5">
      {/* Synthetic Demonstration Banner + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#111114] px-4 py-2.5">
        <div className="flex items-center gap-2.5 text-xs min-w-0">
          <Badge variant="cyan">SYNTHETIC DEMO</Badge>
          <span className="truncate text-[#A1A1AA]">{overview.disclaimer}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button size="sm" variant="secondary" onClick={() => navigate('/leaks')}>
            <Crosshair className="h-3.5 w-3.5 text-[#F87171]" />
            Leak Pinpoint ({overview.hydraulics?.suspected_leaks_count ?? 0})
          </Button>
          <Button size="sm" variant="cyan" onClick={handleRunShortageWalkthrough}>
            <Sliders className="h-3.5 w-3.5" />
            Run Shortage Allocation Demo
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/ai-assistant')}>
            <Bot className="h-3.5 w-3.5" />
            Ask JalFlow AI
          </Button>
        </div>
      </div>

      {/* 6 Top Command KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          index={0}
          title="Available Supply"
          value={formatNum(overview.available_water_supply_m3_hr)}
          unit="m³/hr"
          subtitle={`Tank Avg: ${formatNum(overview.avg_tank_level_pct)}%`}
          icon={Droplets}
          accent={overview.simulation.shortage_mode ? 'amber' : 'blue'}
        />
        <KpiCard
          index={1}
          title="Predicted Demand"
          value={formatNum(overview.total_predicted_demand_m3_hr)}
          unit="m³/hr"
          subtitle={`Unmet: ${formatNum(overview.total_unmet_demand_m3_hr)} m³/hr`}
          icon={TrendingUp}
          accent="cyan"
        />
        <KpiCard
          index={2}
          title="Active Zones"
          value={String(overview.active_distribution_zones)}
          unit="Zones"
          subtitle={`${overview.sensors.length} Simulated Meters`}
          icon={MapPin}
          accent="green"
        />
        <KpiCard
          index={3}
          title="Water Consumption"
          value={formatNum(overview.total_consumption_m3_hr)}
          unit="m³/hr"
          subtitle={`${formatNum(overview.total_consumption_m3_hr * 24, 0)} m³/day est.`}
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          index={4}
          title="Network Health"
          value={formatNum(overview.network_health_score)}
          unit="/ 100"
          subtitle={
            overview.network_health_score >= 80
              ? 'Nominal operating envelope'
              : 'Degraded — inspect alerts'
          }
          icon={ShieldCheck}
          accent={overview.network_health_score >= 80 ? 'green' : 'amber'}
        />
        <KpiCard
          index={5}
          title="Active Anomalies"
          value={String(overview.active_anomalies_count)}
          unit="Alerts"
          subtitle={`${overview.critical_anomalies_count} critical · investigation only`}
          icon={AlertTriangle}
          accent={overview.active_anomalies_count > 0 ? 'red' : 'green'}
        />
      </div>

      {/* Central Interactive GIS Network Map + Right Analytics Column */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-[#27272A] pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Gauge className="h-4 w-4 text-[#22D3EE]" />
                  Interactive Municipal Water Network Map
                </CardTitle>
                <CardDescription>
                  Click any zone, storage tank, reservoir, or flow meter to inspect live synthetic
                  telemetry
                </CardDescription>
              </div>
              <Button size="sm" variant="secondary" onClick={() => navigate('/map')}>
                Full GIS View
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="p-3">
              <WaterNetworkMap
                overview={overview}
                selectedZoneId={selectedZoneId}
                selectedSensorId={selectedSensorId}
                onSelectZone={setSelectedZoneId}
                onSelectSensor={setSelectedSensorId}
                heightClass="h-[510px]"
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-5 xl:col-span-4">
          {/* Supply & Demand Comparison */}
          <Card>
            <CardHeader>
              <CardTitle>Zone Supply vs Forecast Demand</CardTitle>
              <CardDescription>Allocated supply vs predicted demand (m³/hr)</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={zoneComparisonData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} />
                  <XAxis dataKey="name" stroke="#A1A1AA" fontSize={11} />
                  <YAxis stroke="#A1A1AA" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111114',
                      borderColor: '#27272A',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Supply" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Demand" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Tank Storage Reserve Gauges */}
          <Card>
            <CardHeader>
              <CardTitle>Storage Tank Reserves (Synthetic)</CardTitle>
              <CardDescription>ESR / GSR live fill percentages</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {overview.zones.map((z) => {
                const barColor =
                  z.tank_level_pct < 30
                    ? 'bg-[#EF4444]'
                    : z.tank_level_pct < 50
                      ? 'bg-[#F59E0B]'
                      : 'bg-gradient-to-r from-[#268BFF] to-[#22D3EE]'
                return (
                  <div
                    key={z.id}
                    onClick={() => setSelectedZoneId(z.id)}
                    className="cursor-pointer rounded-lg border border-[#27272A] bg-[#09090B] p-2.5 hover:border-[#3F3F46] transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#FAFAFA]">
                        {z.code} · {z.name.replace(' (Synthetic)', '')}
                      </span>
                      <span className="font-mono-num font-semibold text-[#22D3EE]">
                        {formatNum(z.tank_level_pct)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#18181B]">
                      <div
                        className={cn('h-full rounded-full transition-all duration-500', barColor)}
                        style={{ width: `${Math.min(100, Math.max(4, z.tank_level_pct))}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Bottom Row: Live Telemetry Trend + Recent System Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Live Supply, Demand & Consumption Stream</CardTitle>
            <CardDescription>
              Real-time WebSocket telemetry feed from Rust simulation engine (m³/hr)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={liveFlowHistory} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradSupply" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#268BFF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#268BFF" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradCons" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} />
                <XAxis dataKey="timestamp" stroke="#A1A1AA" fontSize={11} />
                <YAxis stroke="#A1A1AA" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111114',
                    borderColor: '#27272A',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="supply"
                  name="Available Supply"
                  stroke="#268BFF"
                  fill="url(#gradSupply)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="demand"
                  name="Predicted Demand"
                  stroke="#F59E0B"
                  fill="none"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="consumption"
                  name="Measured Consumption"
                  stroke="#22D3EE"
                  fill="url(#gradCons)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent System Alerts</CardTitle>
              <CardDescription>Investigation indicators (not proof of physical leaks)</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate('/anomalies')}>
              Inspect
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-64 overflow-y-auto">
            {overview.recent_alerts.slice(0, 5).map((alert) => (
              <div
                key={alert.id}
                onClick={() => navigate('/anomalies')}
                className="cursor-pointer rounded-lg border border-[#27272A] bg-[#09090B] p-3 hover:border-[#3F3F46] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F1F5F9]">
                    {alert.zone_name ?? alert.zone_id}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        alert.severity === 'critical'
                          ? 'danger'
                          : alert.severity === 'high'
                            ? 'warning'
                            : 'cyan'
                      }
                    >
                      {alert.severity.toUpperCase()}
                    </Badge>
                    <Badge variant="muted">{alert.status}</Badge>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  {alert.description}
                </p>
                <div className="mt-1.5 font-mono-num text-[10px] text-[#64748B]">
                  Detected {formatDateTime(alert.detected_at)} · Score {alert.score.toFixed(2)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
