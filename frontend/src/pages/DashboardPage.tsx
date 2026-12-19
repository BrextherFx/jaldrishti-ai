import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, Crosshair, Gauge, Sliders } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/controls'
import { ChartAreaInteractive } from '@/features/dashboard/ChartAreaInteractive'
import { SectionCards } from '@/features/dashboard/SectionCards'
import { ZoneDataTable } from '@/features/dashboard/ZoneDataTable'
import { WaterNetworkMap } from '@/maps/WaterNetworkMap'
import { cn, formatDateTime, formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function DashboardPage() {
  const navigate = useNavigate()
  const overview = useJalFlowStore((s) => s.overview)
  const energyOverview = useJalFlowStore((s) => s.energyOverview)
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-[260px]" />
        <Skeleton className="h-[480px]" />
      </div>
    )
  }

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
    <div className="flex flex-col gap-5">
      {/* Synthetic Notice + Quick Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 shadow-xs">
        <div className="flex min-w-0 items-center gap-2.5 text-xs">
          <Badge variant="cyan">SYNTHETIC DEMO</Badge>
          <span className="truncate text-muted-foreground">{overview.disclaimer}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={() => navigate('/leaks')}>
            <Crosshair className="size-3.5 text-red-500" />
            Leak Pinpoint ({overview.hydraulics?.suspected_leaks_count ?? 0})
          </Button>
          <Button size="sm" variant="secondary" onClick={handleRunShortageWalkthrough}>
            <Sliders className="size-3.5" />
            Shortage Demo
          </Button>
          <Button size="sm" onClick={() => navigate('/ai-assistant')}>
            <Bot className="size-3.5" />
            Ask JalFlow AI
          </Button>
        </div>
      </div>

      {/* Dashboard-01 SectionCards */}
      <SectionCards overview={overview} energyOverview={energyOverview} />

      {/* Dashboard-01 Interactive Area/Bar Chart with ToggleGroup */}
      <ChartAreaInteractive
        overview={overview}
        energyOverview={energyOverview}
        liveFlowHistory={liveFlowHistory}
      />

      {/* Interactive GIS Map + Storage Reserves & System Alerts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <Card className="overflow-hidden">
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <Gauge className="size-4 text-sky-500" />
                Interactive Municipal Water Network Map
              </CardTitle>
              <CardDescription>
                Road-aligned Butibori &amp; MIDC Phase I/II pipelines, roundabouts, flow meters,
                SolarFlow nodes &amp; acoustic leak pins
              </CardDescription>
              <CardAction>
                <Button size="sm" variant="outline" onClick={() => navigate('/map')}>
                  Full GIS View
                  <ArrowRight className="size-3.5" />
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="pt-1">
              <WaterNetworkMap
                overview={overview}
                selectedZoneId={selectedZoneId}
                selectedSensorId={selectedSensorId}
                onSelectZone={setSelectedZoneId}
                onSelectSensor={setSelectedSensorId}
                heightClass="h-[490px]"
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-5 xl:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Storage Tank Reserves</CardTitle>
              <CardDescription>ESR / GSR live synthetic fill percentages</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-64 overflow-y-auto">
              {overview.zones.map((z) => {
                const barColor =
                  z.tank_level_pct < 30
                    ? 'bg-red-500'
                    : z.tank_level_pct < 50
                      ? 'bg-amber-500'
                      : 'bg-sky-500'
                return (
                  <div
                    key={z.id}
                    onClick={() => setSelectedZoneId(z.id)}
                    className="cursor-pointer rounded-lg border border-border bg-background/60 p-2.5 hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate">
                        {z.code} · {z.name.replace(' (Synthetic)', '')}
                      </span>
                      <span className="font-mono-num font-semibold text-cyan-500 shrink-0 ml-2">
                        {formatNum(z.tank_level_pct)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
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

          <Card>
            <CardHeader>
              <CardTitle>Recent Investigation Alerts</CardTitle>
              <CardDescription>Indicators only — not proof of physical leaks</CardDescription>
              <CardAction>
                <Button size="sm" variant="ghost" onClick={() => navigate('/anomalies')}>
                  View all
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-2 max-h-56 overflow-y-auto">
              {overview.recent_alerts.slice(0, 4).map((alert) => (
                <div
                  key={alert.id}
                  onClick={() => navigate('/anomalies')}
                  className="cursor-pointer rounded-lg border border-border bg-background/60 p-2.5 hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {alert.zone_name ?? alert.zone_id}
                    </span>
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
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                    {alert.description}
                  </p>
                  <div className="mt-1 font-mono-num text-[10px] text-muted-foreground">
                    {formatDateTime(alert.detected_at)} · Score {alert.score.toFixed(2)}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dashboard-01 TanStack Zone DataTable */}
      <ZoneDataTable
        zones={overview.zones}
        onInspectZone={(zid) => {
          setSelectedZoneId(zid)
        }}
      />
    </div>
  )
}
