import { useEffect, useState } from 'react'
import { CheckCircle2, Play, ShieldAlert, Sliders } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Slider } from '@/components/ui/controls'
import { cn, formatDateTime, formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'
import type { AllocationRunResponse } from '@/types'

interface EditableZoneConfig {
  zone_id: string
  code: string
  name: string
  requested_demand: number
  priority_weight: number
  minimum_service_requirement: number
}

export function AllocationPage() {
  const overview = useJalFlowStore((s) => s.overview)
  const latestAllocationRun = useJalFlowStore((s) => s.latestAllocationRun)
  const allocationHistory = useJalFlowStore((s) => s.allocationHistory)
  const optimiseAllocation = useJalFlowStore((s) => s.optimiseAllocation)

  const [availableSupply, setAvailableSupply] = useState<number>(480)
  const [zoneConfigs, setZoneConfigs] = useState<EditableZoneConfig[]>([])
  const [optimising, setOptimising] = useState(false)
  const [lastRun, setLastRun] = useState<AllocationRunResponse | null>(null)

  useEffect(() => {
    if (!overview) return
    if (zoneConfigs.length === 0) {
      setAvailableSupply(Math.round(overview.available_water_supply_m3_hr))
      setZoneConfigs(
        overview.zones.map((z) => ({
          zone_id: z.id,
          code: z.code,
          name: z.name,
          requested_demand: Math.round(z.predicted_demand * 10) / 10,
          priority_weight: z.priority_weight,
          minimum_service_requirement: z.minimum_service_requirement,
        })),
      )
    }
  }, [overview, zoneConfigs.length])

  useEffect(() => {
    if (latestAllocationRun) {
      setLastRun(latestAllocationRun)
    }
  }, [latestAllocationRun])

  const handleOptimise = async () => {
    setOptimising(true)
    try {
      const run = await optimiseAllocation({
        available_supply: availableSupply,
        zones: zoneConfigs.map((z) => ({
          zone_id: z.zone_id,
          priority_weight: z.priority_weight,
          minimum_service_requirement: z.minimum_service_requirement,
          requested_demand: z.requested_demand,
        })),
      })
      setLastRun(run)
    } finally {
      setOptimising(false)
    }
  }

  const updateZoneField = (
    zoneId: string,
    field: 'priority_weight' | 'minimum_service_requirement' | 'requested_demand',
    val: number,
  ) => {
    setZoneConfigs((prev) =>
      prev.map((z) => (z.zone_id === zoneId ? { ...z, [field]: val } : z)),
    )
  }

  const totalDemand = zoneConfigs.reduce((a, z) => a + z.requested_demand, 0)
  const totalMin = zoneConfigs.reduce(
    (a, z) => a + Math.min(z.minimum_service_requirement, z.requested_demand),
    0,
  )

  // Chart data comparing Proportional Before vs Optimised LP After
  const activeAllocations =
    lastRun?.allocations ??
    (allocationHistory.length > 0
      ? allocationHistory.filter((a) => a.run_id === allocationHistory[0].run_id)
      : [])

  const comparisonChart = activeAllocations.map((a) => ({
    zone: a.zone_id.toUpperCase(),
    Demand: a.requested_demand,
    'Before (Proportional)': a.baseline_proportional_supply,
    'After (Rust LP)': a.allocated_supply,
  }))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Sliders className="h-5 w-5 text-[#22D3EE]" />
            Constrained Water Allocation Engine (Rust LP)
          </h1>
          <p className="text-xs text-muted-foreground">
            Deterministic Linear Programming (`good_lp` + `microlp`) minimising weighted unmet demand
            subject to supply & essential service constraints
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setAvailableSupply(1480)}>
            Surplus (1480 m³/hr)
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAvailableSupply(920)}>
            Shortage (920 m³/hr)
          </Button>
          <Button size="sm" variant="danger" onClick={() => setAvailableSupply(540)}>
            Severe Deficit (540 m³/hr)
          </Button>
          <Button size="default" onClick={handleOptimise} disabled={optimising}>
            <Play className="h-4 w-4" />
            {optimising ? 'Solving LP...' : 'Optimise Water Allocation'}
          </Button>
        </div>
      </div>

      {/* Supply Control & Solver Diagnostics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Available Supply & Scenario Input</CardTitle>
            <CardDescription>
              Adjust total supply available from reservoirs & treatment plant (m³/hr)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <Slider
                  value={[availableSupply]}
                  min={250}
                  max={2000}
                  step={10}
                  onValueChange={(v) => setAvailableSupply(v[0] ?? 920)}
                />
              </div>
              <Input
                type="number"
                value={availableSupply}
                onChange={(e) => setAvailableSupply(Number(e.target.value) || 0)}
                className="w-28 font-mono-num text-right"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg border border-border bg-background/80 p-2.5">
                <div className="text-muted-foreground">Available</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-[#0EA5E9]">
                  {formatNum(availableSupply)} m³/hr
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background/80 p-2.5">
                <div className="text-muted-foreground">Total Forecast</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-[#22D3EE]">
                  {formatNum(totalDemand)} m³/hr
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background/80 p-2.5">
                <div className="text-muted-foreground">Essential Min Sum</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-foreground">
                  {formatNum(totalMin)} m³/hr
                </div>
              </div>
            </div>

            {lastRun && (
              <div
                className={cn(
                  'rounded-xl border p-3 text-xs leading-relaxed',
                  lastRun.minimum_service_feasible
                    ? 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#DCFCE7]'
                    : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FECACA]',
                )}
              >
                <div className="mb-1 flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5">
                    {lastRun.minimum_service_feasible ? (
                      <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                    )}
                    Solver: {lastRun.solver_status}
                  </span>
                  <span className="font-mono-num">
                    Weighted Unmet: {formatNum(lastRun.weighted_unmet_before)} →{' '}
                    {formatNum(lastRun.weighted_unmet_after)}
                  </span>
                </div>
                <p>{lastRun.explanation}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Before-and-After Allocation Comparison Chart */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Before vs After Optimisation Comparison</CardTitle>
            <CardDescription>
              Naive Proportional Cut vs Priority-Constrained Rust LP Solution (m³/hr)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="zone" stroke="var(--muted-foreground)" fontSize={11} />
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
                <Bar dataKey="Demand" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Before (Proportional)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="After (Rust LP)" fill="#22D3EE" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Zone Configuration & Optimised Output Table */}
      <Card>
        <CardHeader>
          <CardTitle>Zone Priorities, Minimum Service Floors & LP Allocation Result</CardTitle>
          <CardDescription>
            Edit zone demand, priority weights, or minimum essential thresholds, then click Optimise
            Water Allocation
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 pr-3">Zone</th>
                  <th className="py-2.5 pr-3">Forecast Demand (m³/hr)</th>
                  <th className="py-2.5 pr-3">Priority Weight</th>
                  <th className="py-2.5 pr-3">Min Essential (m³/hr)</th>
                  <th className="py-2.5 pr-3">Baseline Proportional</th>
                  <th className="py-2.5 pr-3">Optimised LP Supply</th>
                  <th className="py-2.5 pr-3">Unmet Demand</th>
                  <th className="py-2.5">Coverage & Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {zoneConfigs.map((cfg) => {
                  const res = activeAllocations.find((a) => a.zone_id === cfg.zone_id)
                  return (
                    <tr key={cfg.zone_id} className="hover:bg-muted/35">
                      <td className="py-3 pr-3 font-medium text-foreground">
                        <div>{cfg.code}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {cfg.name.replace(' (Synthetic)', '')}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          type="number"
                          step="1"
                          value={cfg.requested_demand}
                          onChange={(e) =>
                            updateZoneField(
                              cfg.zone_id,
                              'requested_demand',
                              Math.max(0, Number(e.target.value) || 0),
                            )
                          }
                          className="w-24 font-mono-num"
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          type="number"
                          step="0.05"
                          min="0.1"
                          max="2.0"
                          value={cfg.priority_weight}
                          onChange={(e) =>
                            updateZoneField(
                              cfg.zone_id,
                              'priority_weight',
                              Math.max(0.1, Math.min(2.0, Number(e.target.value) || 0.5)),
                            )
                          }
                          className="w-20 font-mono-num"
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          type="number"
                          step="5"
                          value={cfg.minimum_service_requirement}
                          onChange={(e) =>
                            updateZoneField(
                              cfg.zone_id,
                              'minimum_service_requirement',
                              Math.max(0, Number(e.target.value) || 0),
                            )
                          }
                          className="w-24 font-mono-num"
                        />
                      </td>
                      <td className="py-3 pr-3 font-mono-num text-[#F59E0B]">
                        {res ? `${formatNum(res.baseline_proportional_supply)} m³/hr` : '—'}
                      </td>
                      <td className="py-3 pr-3 font-mono-num font-bold text-[#22D3EE]">
                        {res ? `${formatNum(res.allocated_supply)} m³/hr` : '—'}
                      </td>
                      <td
                        className={cn(
                          'py-3 pr-3 font-mono-num font-semibold',
                          (res?.unmet_demand ?? 0) > 0.1 ? 'text-[#EF4444]' : 'text-[#22C55E]',
                        )}
                      >
                        {res ? `${formatNum(res.unmet_demand)} m³/hr` : '—'}
                      </td>
                      <td className="py-3 max-w-xs">
                        {res ? (
                          <div className="space-y-1">
                            <Badge variant={res.coverage_pct >= 99 ? 'success' : 'warning'}>
                              {formatNum(res.coverage_pct)}% served
                            </Badge>
                            <div className="text-[11px] text-muted-foreground">{res.notes}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Historical Allocation Runs */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Allocation Run Audit Log</CardTitle>
          <CardDescription>Persisted in SQLite `allocations` table</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">Zone</th>
                <th className="py-2 pr-3">Supply Pool</th>
                <th className="py-2 pr-3">Demand</th>
                <th className="py-2 pr-3">Allocated</th>
                <th className="py-2 pr-3">Unmet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {allocationHistory.slice(0, 12).map((row) => (
                <tr key={row.id}>
                  <td className="py-2 pr-3 font-mono-num text-muted-foreground">
                    {formatDateTime(row.created_at)}
                  </td>
                  <td className="py-2 pr-3 font-medium">{row.zone_name ?? row.zone_id}</td>
                  <td className="py-2 pr-3 font-mono-num">{formatNum(row.available_supply)} m³/hr</td>
                  <td className="py-2 pr-3 font-mono-num">{formatNum(row.requested_demand)} m³/hr</td>
                  <td className="py-2 pr-3 font-mono-num text-[#22D3EE]">
                    {formatNum(row.allocated_supply)} m³/hr
                  </td>
                  <td className="py-2 pr-3 font-mono-num text-[#F59E0B]">
                    {formatNum(row.unmet_demand)} m³/hr
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
