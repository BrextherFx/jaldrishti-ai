import { AlertTriangle, Droplets, ShieldCheck, Sun, TrendingDown, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { formatNum } from '@/lib/utils'
import type { DashboardOverview, EnergyOverviewResponse } from '@/types'

interface SectionCardsProps {
  overview: DashboardOverview
  energyOverview: EnergyOverviewResponse | null
}

export function SectionCards({ overview, energyOverview }: SectionCardsProps) {
  const coveragePct =
    overview.total_predicted_demand_m3_hr > 0
      ? Math.min(
          100,
          ((overview.total_allocated_supply_m3_hr / overview.total_predicted_demand_m3_hr) * 100),
        )
      : 100

  const supplyBalancePct =
    overview.total_predicted_demand_m3_hr > 0
      ? ((overview.available_water_supply_m3_hr - overview.total_predicted_demand_m3_hr) /
          overview.total_predicted_demand_m3_hr) *
        100
      : 0

  const leakCount = overview.hydraulics?.suspected_leaks_count ?? 0

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Available Water Supply</CardDescription>
          <CardTitle className="font-mono-num text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {formatNum(overview.available_water_supply_m3_hr)} <span className="text-sm font-normal text-muted-foreground">m³/hr</span>
          </CardTitle>
          <CardAction>
            <Badge variant={overview.simulation.shortage_mode ? 'warning' : 'outline'}>
              {supplyBalancePct >= 0 ? <TrendingUp /> : <TrendingDown />}
              {supplyBalancePct >= 0 ? '+' : ''}
              {formatNum(supplyBalancePct, 1)}% vs demand
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1 text-xs">
          <div className="line-clamp-1 flex items-center gap-1.5 font-medium text-foreground">
            <Droplets className="size-3.5 text-sky-500" />
            Average tank reserve {formatNum(overview.avg_tank_level_pct)}%
          </div>
          <div className="text-muted-foreground">
            {overview.reservoirs.length} reservoirs &amp; {overview.pump_stations.length} booster stations active
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Predicted Demand &amp; Consumption</CardDescription>
          <CardTitle className="font-mono-num text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {formatNum(overview.total_predicted_demand_m3_hr)} <span className="text-sm font-normal text-muted-foreground">m³/hr</span>
          </CardTitle>
          <CardAction>
            <Badge variant={coveragePct >= 95 ? 'outline' : 'warning'}>
              {coveragePct >= 95 ? <TrendingUp /> : <TrendingDown />}
              {formatNum(coveragePct, 1)}% served
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1 text-xs">
          <div className="line-clamp-1 flex items-center gap-1.5 font-medium text-foreground">
            Measured flow {formatNum(overview.total_consumption_m3_hr)} m³/hr
          </div>
          <div className="text-muted-foreground">
            Unmet shortfall: {formatNum(overview.total_unmet_demand_m3_hr)} m³/hr across {overview.active_distribution_zones} zones
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Network Health &amp; Telemetry</CardDescription>
          <CardTitle className="font-mono-num text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {formatNum(overview.network_health_score)} <span className="text-sm font-normal text-muted-foreground">/ 100</span>
          </CardTitle>
          <CardAction>
            <Badge variant={overview.network_health_score >= 80 ? 'success' : 'warning'}>
              <ShieldCheck />
              {overview.active_distribution_zones} Zones
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1 text-xs">
          <div className="line-clamp-1 flex items-center gap-1.5 font-medium text-foreground">
            {overview.sensors.length} simulated meters &amp; {overview.pipelines.length} roads
          </div>
          <div className="text-muted-foreground">
            {overview.network_health_score >= 80
              ? 'Operating within nominal hydraulic envelope'
              : 'Degraded zone conditions — review alerts'}
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Alerts &amp; SolarFlow Generation</CardDescription>
          <CardTitle className="font-mono-num text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {overview.active_anomalies_count} <span className="text-sm font-normal text-muted-foreground">Alerts</span>
          </CardTitle>
          <CardAction>
            <Badge variant={leakCount > 0 ? 'warning' : 'outline'}>
              <AlertTriangle />
              {leakCount} leak pin(s)
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1 text-xs">
          <div className="line-clamp-1 flex items-center gap-1.5 font-medium text-foreground">
            <Sun className="size-3.5 text-amber-500" />
            SolarFlow {formatNum(energyOverview?.total_solar_generation_watts ?? 0)} W · {formatNum(energyOverview?.avg_battery_percentage ?? 0)}% SoC
          </div>
          <div className="text-muted-foreground">
            Investigation indicators only — not proof of physical leaks
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
