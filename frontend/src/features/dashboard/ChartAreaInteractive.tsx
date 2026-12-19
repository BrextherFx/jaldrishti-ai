import * as React from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { SelectNative } from '@/components/ui/controls'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { DashboardOverview, EnergyOverviewResponse } from '@/types'

interface ChartAreaInteractiveProps {
  overview: DashboardOverview
  energyOverview: EnergyOverviewResponse | null
  liveFlowHistory: {
    timestamp: string
    supply: number
    demand: number
    consumption: number
  }[]
}

export function ChartAreaInteractive({
  overview,
  energyOverview,
  liveFlowHistory,
}: ChartAreaInteractiveProps) {
  const [view, setView] = React.useState<'stream' | 'zones' | 'solar'>('stream')

  const zoneData = overview.zones.map((z) => ({
    name: z.code,
    Allocated: z.allocated_supply,
    Demand: z.predicted_demand,
    Consumed: z.current_consumption,
  }))

  const solarData = (energyOverview?.stations ?? []).map((s) => ({
    name: s.id,
    GenerationW: s.solar_generation_watts,
    LoadW: s.energy_consumption_watts,
    BatteryPct: s.battery_percentage,
  }))

  const subtitle =
    view === 'stream'
      ? 'Real-time WebSocket stream of supply, forecast demand, and measured consumption (m³/hr)'
      : view === 'zones'
        ? 'Zone-by-zone LP allocated supply vs forecast demand across all 8 Butibori sectors (m³/hr)'
        : 'Distributed SolarFlow ESP32 station generation vs load across SOL-A through SOL-H (W)'

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle>
          {view === 'stream'
            ? 'Live Network Flow & Demand Stream'
            : view === 'zones'
              ? 'Zone Supply vs Forecast Demand'
              : 'SolarFlow Generation vs Station Load'}
        </CardTitle>
        <CardDescription>{subtitle}</CardDescription>
        <CardAction>
          <ToggleGroup
            type="single"
            value={view}
            onValueChange={(v) => {
              if (v === 'stream' || v === 'zones' || v === 'solar') setView(v)
            }}
            variant="outline"
            className="hidden @[640px]/card:flex"
          >
            <ToggleGroupItem value="stream">Live Stream</ToggleGroupItem>
            <ToggleGroupItem value="zones">Zone Balance</ToggleGroupItem>
            <ToggleGroupItem value="solar">SolarFlow W</ToggleGroupItem>
          </ToggleGroup>
          <SelectNative
            value={view}
            onChange={(e) => setView(e.target.value as 'stream' | 'zones' | 'solar')}
            className="flex w-36 @[640px]/card:hidden"
            aria-label="Select chart mode"
          >
            <option value="stream">Live Stream</option>
            <option value="zones">Zone Balance</option>
            <option value="solar">SolarFlow W</option>
          </SelectNative>
        </CardAction>
      </CardHeader>

      <CardContent className="h-[260px] pt-2">
        <ResponsiveContainer width="100%" height="100%">
          {view === 'stream' ? (
            <AreaChart data={liveFlowHistory} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="fillSupply" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="fillDemand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis
                dataKey="timestamp"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  borderColor: 'var(--border)',
                  borderRadius: '8px',
                  color: 'var(--popover-foreground)',
                  fontSize: '12px',
                }}
              />
              <Area
                dataKey="supply"
                name="Available Supply (m³/hr)"
                type="monotone"
                fill="url(#fillSupply)"
                stroke="#0ea5e9"
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Area
                dataKey="demand"
                name="Predicted Demand (m³/hr)"
                type="monotone"
                fill="url(#fillDemand)"
                stroke="#22d3ee"
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Area
                dataKey="consumption"
                name="Consumption (m³/hr)"
                type="monotone"
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                isAnimationActive={false}
              />
            </AreaChart>
          ) : view === 'zones' ? (
            <BarChart data={zoneData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  borderColor: 'var(--border)',
                  borderRadius: '8px',
                  color: 'var(--popover-foreground)',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="Allocated"
                name="LP Allocated (m³/hr)"
                fill="#0ea5e9"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="Demand"
                name="Forecast Demand (m³/hr)"
                fill="#22d3ee"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          ) : (
            <BarChart data={solarData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                stroke="var(--muted-foreground)"
                fontSize={11}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  borderColor: 'var(--border)',
                  borderRadius: '8px',
                  color: 'var(--popover-foreground)',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="GenerationW"
                name="Solar Output (W)"
                fill="#f59e0b"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="LoadW"
                name="ESP32 Load (W)"
                fill="#22d3ee"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
