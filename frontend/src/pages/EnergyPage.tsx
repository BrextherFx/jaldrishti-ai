import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Battery,
  BatteryCharging,
  BatteryWarning,
  Cpu,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Wifi,
  Zap,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { KpiCard } from '@/components/KpiCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { cn, formatDateTime, formatNum, formatShortTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'
import type { SolarStationDetailResponse } from '@/types'

export function EnergyPage() {
  const energyOverview = useJalFlowStore((s) => s.energyOverview)
  const simulateEnergy = useJalFlowStore((s) => s.simulateEnergy)

  const [selectedStationId, setSelectedStationId] = useState<string>('SOL-A')
  const [stationDetail, setStationDetail] = useState<SolarStationDetailResponse | null>(null)

  useEffect(() => {
    if (!selectedStationId) return
    api
      .getEnergyStationDetail(selectedStationId)
      .then(setStationDetail)
      .catch(() => {})
  }, [selectedStationId, energyOverview?.updated_at])

  const chartData = useMemo(() => {
    if (!stationDetail) return []
    return [...stationDetail.readings]
      .reverse()
      .slice(-48)
      .map((r) => ({
        time: formatShortTime(r.timestamp),
        solarW: r.solar_generation_watts,
        loadW: r.energy_consumption_watts,
        batteryPct: r.battery_percentage,
      }))
  }, [stationDetail])

  if (!energyOverview) {
    return (
      <div className="glass-panel rounded-xl p-8 text-center text-sm text-muted-foreground">
        Loading SolarFlow telemetry...
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header & Simulation Scenario Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <Sun className="h-5 w-5 text-[#F59E0B]" />
            SolarFlow — Distributed Solar Energy Intelligence
          </h1>
          <p className="text-xs text-muted-foreground">
            Autonomous ESP32 + LiFePO4 battery telemetry nodes powering distributed water monitoring
            (isolated from water hydraulics)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
            <Moon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Night Override (0 W)</span>
            <Switch
              checked={energyOverview.simulation.night_override}
              onCheckedChange={(v) => simulateEnergy({ night_override: v })}
            />
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
            <BatteryWarning className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Low-Battery Demo</span>
            <Switch
              checked={energyOverview.simulation.low_battery_demo}
              onCheckedChange={(v) => simulateEnergy({ low_battery_demo: v })}
            />
          </div>
          <Button
            size="sm"
            variant={energyOverview.simulation.cloud_attenuation > 0.8 ? 'cyan' : 'secondary'}
            onClick={() => simulateEnergy({ cloud_attenuation: 1.0 })}
          >
            Clear Sky
          </Button>
          <Button
            size="sm"
            variant={energyOverview.simulation.cloud_attenuation <= 0.5 ? 'cyan' : 'secondary'}
            onClick={() => simulateEnergy({ cloud_attenuation: 0.35 })}
          >
            Cloud Shade (35%)
          </Button>
        </div>
      </div>

      {/* Explicit Simulated Energy Disclaimer */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#FDE68A]">
        <div className="flex items-center gap-2">
          <Badge variant="warning">SIMULATED ENERGY</Badge>
          <span>{energyOverview.disclaimer}</span>
        </div>
        <span className="font-mono-num text-[11px] text-[#F59E0B]">
          Hardware Spec: Solar + Battery + ESP32 + Flow/Pressure/Level + Wireless
        </span>
      </div>

      {/* 6 Solar Generation Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          index={0}
          title="Solar Generation"
          value={formatNum(energyOverview.total_solar_generation_watts)}
          unit="W"
          subtitle={`Capacity: ${formatNum(energyOverview.total_panel_capacity_watts, 0)} Wp`}
          icon={Sun}
          accent="amber"
        />
        <KpiCard
          index={1}
          title="Fleet Avg Battery"
          value={formatNum(energyOverview.avg_battery_percentage)}
          unit="%"
          subtitle={`Bank: ${formatNum(energyOverview.total_battery_capacity_wh, 0)} Wh`}
          icon={BatteryCharging}
          accent={energyOverview.avg_battery_percentage >= 50 ? 'green' : 'amber'}
        />
        <KpiCard
          index={2}
          title="ESP32 & Sensor Load"
          value={formatNum(energyOverview.total_energy_consumption_watts)}
          unit="W"
          subtitle="Flow + Pressure + Level + TX"
          icon={Zap}
          accent="cyan"
        />
        <KpiCard
          index={3}
          title="Avg Battery Backup"
          value={formatNum(energyOverview.avg_estimated_backup_hours)}
          unit="hrs"
          subtitle="At 85% usable DoD"
          icon={Battery}
          accent="blue"
        />
        <KpiCard
          index={4}
          title="Station Connectivity"
          value={`${energyOverview.online_stations}/${energyOverview.total_stations}`}
          unit="Online"
          subtitle="LoRaWAN / 4G / Wi-Fi"
          icon={Wifi}
          accent={
            energyOverview.online_stations === energyOverview.total_stations ? 'green' : 'amber'
          }
        />
        <KpiCard
          index={5}
          title="Energy Alerts"
          value={String(energyOverview.low_battery_alerts_count)}
          unit="Active"
          subtitle="Low battery & link checks"
          icon={AlertTriangle}
          accent={energyOverview.low_battery_alerts_count > 0 ? 'red' : 'green'}
        />
      </div>

      {/* Generation vs Consumption & Battery History Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>
                Solar Generation vs Consumption — {stationDetail?.station.name ?? selectedStationId}
              </CardTitle>
              <CardDescription>
                Simulated day/night solar curve (W) vs ESP32 + telemetry load (W)
              </CardDescription>
            </div>
            <Badge variant="warning">{selectedStationId}</Badge>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="solarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <Area
                  type="monotone"
                  dataKey="solarW"
                  name="Solar Generation (W)"
                  stroke="#F59E0B"
                  fill="url(#solarGrad)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="loadW"
                  name="Station Load (W)"
                  stroke="#22D3EE"
                  fill="none"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Battery State-of-Charge & Low-Battery Alerts</CardTitle>
            <CardDescription>Simulated charge/discharge profile (%) & fleet warnings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="time" stroke="var(--muted-foreground)" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="var(--muted-foreground)" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--popover)',
                      borderColor: 'var(--border)',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="batteryPct"
                    name="Battery SoC (%)"
                    stroke="#22C55E"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 max-h-36 overflow-y-auto">
              {energyOverview.alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 p-2.5 text-xs text-[#DCFCE7]">
                  <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                  All 8 solar stations operating above 30% battery reserve.
                </div>
              ) : (
                energyOverview.alerts.map((al) => (
                  <div
                    key={al.id}
                    onClick={() => setSelectedStationId(al.station_id)}
                    className="cursor-pointer rounded-lg border border-border bg-background p-2.5 text-xs hover:border-[#F59E0B]/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{al.station_name}</span>
                      <Badge variant={al.severity === 'critical' ? 'danger' : 'warning'}>
                        {al.severity.toUpperCase()} · {formatNum(al.battery_percentage, 0)}%
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{al.message}</p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 8 Battery Status & ESP32 Hardware Station Cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Distributed Solar Monitoring Stations (Click to inspect history)
          </h2>
          <span className="text-xs text-muted-foreground">
            Architecture ready for physical ESP32 MQTT / REST ingestion
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {energyOverview.stations.map((st) => {
            const active = st.id === selectedStationId
            const barColor =
              st.battery_percentage < 20
                ? 'bg-[#EF4444]'
                : st.battery_percentage < 30
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#22C55E]'
            return (
              <button
                key={st.id}
                onClick={() => setSelectedStationId(st.id)}
                className={cn(
                  'glass-panel flex flex-col justify-between rounded-xl p-4 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/40'
                    : 'hover:border-[#3F3F46]',
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-semibold text-[#F59E0B]">
                      {st.id}
                    </span>
                    <Badge
                      variant={
                        st.connectivity_status === 'online'
                          ? 'success'
                          : st.connectivity_status === 'intermittent'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      <Radio className="h-3 w-3" />
                      {st.connectivity_status}
                    </Badge>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-foreground">{st.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <Cpu className="h-3 w-3" />
                    <span>
                      {st.controller_type} · {st.connectivity_protocol} ({st.rssi_dbm} dBm)
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Battery Charge</span>
                    <span className="font-mono-num font-semibold text-foreground">
                      {formatNum(st.battery_percentage)}% ({formatNum(st.estimated_backup_hours)}h)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', barColor)}
                      style={{ width: `${Math.min(100, Math.max(4, st.battery_percentage))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-lg border border-border bg-background px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Solar Gen</div>
                      <div className="font-mono-num font-semibold text-[#F59E0B]">
                        {formatNum(st.solar_generation_watts)} W
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-background px-2.5 py-1.5">
                      <div className="text-[10px] text-muted-foreground">Node Load</div>
                      <div className="font-mono-num font-semibold text-[#22D3EE]">
                        {formatNum(st.energy_consumption_watts)} W
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Energy Generation History Table for Selected Station */}
      {stationDetail && (
        <Card>
          <CardHeader>
            <CardTitle>
              Energy Generation History — {stationDetail.station.name} ({stationDetail.station.id})
            </CardTitle>
            <CardDescription>
              Panel {stationDetail.station.panel_capacity_watts} Wp · Battery{' '}
              {stationDetail.station.battery_capacity_wh} Wh · Attached Sensors:{' '}
              {stationDetail.station.hardware_modules.join(', ')}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Solar Generation (W)</th>
                  <th className="py-2 pr-4">Battery SoC (%)</th>
                  <th className="py-2 pr-4">Consumption (W)</th>
                  <th className="py-2">Source Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {stationDetail.readings.slice(0, 12).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-4 font-mono-num text-muted-foreground">
                      {formatDateTime(r.timestamp)}
                    </td>
                    <td className="py-2 pr-4 font-mono-num font-semibold text-[#F59E0B]">
                      {formatNum(r.solar_generation_watts)} W
                    </td>
                    <td className="py-2 pr-4 font-mono-num text-[#4ADE80]">
                      {formatNum(r.battery_percentage)}%
                    </td>
                    <td className="py-2 pr-4 font-mono-num text-[#22D3EE]">
                      {formatNum(r.energy_consumption_watts)} W
                    </td>
                    <td className="py-2">
                      <Badge variant="muted">SIMULATED</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
