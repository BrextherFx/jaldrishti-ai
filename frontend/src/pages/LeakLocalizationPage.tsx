import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Gauge,
  Map as MapIcon,
  Play,
  RotateCcw,
  ShieldAlert,
  Waves,
} from 'lucide-react'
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
import { Input, SelectNative, Slider } from '@/components/ui/controls'
import { cn, formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function LeakLocalizationPage() {
  const navigate = useNavigate()
  const overview = useJalFlowStore((s) => s.overview)
  const simulateHydraulicLeak = useJalFlowStore((s) => s.simulateHydraulicLeak)

  const segments = overview?.hydraulics?.segments ?? []

  const [selectedPipeId, setSelectedPipeId] = useState<string>('pipe-b2')
  const [deltaTMs, setDeltaTMs] = useState<number>(-695)
  const [waveSpeed, setWaveSpeed] = useState<number>(1180)
  const [leakSeverityPct, setLeakSeverityPct] = useState<number>(22)
  const [submitting, setSubmitting] = useState(false)

  const selectedPipe = useMemo(
    () => segments.find((s) => s.pipe_id === selectedPipeId) ?? segments[0] ?? null,
    [segments, selectedPipeId],
  )

  // Sync control inputs when user selects a different pipe segment
  useEffect(() => {
    if (!selectedPipe) return
    setDeltaTMs(Math.round(selectedPipe.acoustic_delta_t_ms))
    setWaveSpeed(Math.round(selectedPipe.wave_speed_c_m_s))
    setLeakSeverityPct(Math.max(8, Math.round(selectedPipe.flow_loss_pct)))
  }, [selectedPipe?.pipe_id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!overview || !selectedPipe) return null

  const maxDtMs = Math.round((selectedPipe.length_m / Math.max(waveSpeed, 200)) * 1000)
  // Live preview calculation matching Rust backend formula: x = (L - c * delta_t) / 2
  const previewX = Math.max(
    0,
    Math.min(
      selectedPipe.length_m,
      (selectedPipe.length_m - waveSpeed * (deltaTMs / 1000)) / 2,
    ),
  )
  const previewRatioPct = (previewX / Math.max(selectedPipe.length_m, 1)) * 100

  const handleApplyLeak = async (active: boolean) => {
    setSubmitting(true)
    try {
      await simulateHydraulicLeak({
        pipe_id: selectedPipe.pipe_id,
        active,
        delta_t_ms: deltaTMs,
        wave_speed_c_m_s: waveSpeed,
        leak_loss_pct: leakSeverityPct,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const pressureChartData = segments.map((s) => ({
    pipe: s.pipe_id.replace('pipe-', '').toUpperCase(),
    'Darcy Expected ΔP (kPa)': s.darcy_expected_drop_kpa,
    'Measured ΔP (kPa)': s.measured_pressure_drop_kpa,
  }))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <Crosshair className="h-5 w-5 text-[#22D3EE]" />
            Hydraulic & Acoustic Leak Localization
          </h1>
          <p className="text-xs text-muted-foreground">
            Bernoulli energy head, Continuity mass balance, Darcy–Weisbach friction drop, and
            acoustic cross-correlation wave propagation
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="cyan">
            {overview.hydraulics.suspected_leaks_count} Suspected Segment(s)
          </Badge>
          <Button size="sm" variant="secondary" onClick={() => navigate('/map')}>
            <MapIcon className="h-3.5 w-3.5" />
            View Pin on Map
          </Button>
        </div>
      </div>

      {/* Safety Framing Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3.5 text-xs text-[#FDE68A]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
        <div>
          <strong>Engineering Interpretation:</strong> {overview.hydraulics.disclaimer}
        </div>
      </div>

      {/* 4 Physics Principles Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>1. Bernoulli&apos;s Principle (Energy Head)</CardDescription>
            <CardTitle className="font-mono-num text-base text-[#22D3EE]">
              H = P/(ρg) + v²/(2g) + z
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Upstream Head (H₁)</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.bernoulli_head_up_m)} m
              </span>
            </div>
            <div className="flex justify-between">
              <span>Downstream Head (H₂)</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.bernoulli_head_down_m)} m
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Head Loss (ΔH)</span>
              <span className="font-mono-num text-[#FBBF24]">
                {formatNum(selectedPipe.energy_head_loss_m)} m
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>2. Continuity Equation (Flow Balance)</CardDescription>
            <CardTitle className="font-mono-num text-base text-[#38BDF8]">
              ΔQ = Q_in − Q_out = A·Δv
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Q_in / Q_out</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.upstream_flow_m3_hr)} /{' '}
                {formatNum(selectedPipe.downstream_flow_m3_hr)} m³/h
              </span>
            </div>
            <div className="flex justify-between">
              <span>Velocity (v₁ → v₂)</span>
              <span className="font-mono-num text-foreground">
                {selectedPipe.velocity_in_m_s.toFixed(2)} →{' '}
                {selectedPipe.velocity_out_m_s.toFixed(2)} m/s
              </span>
            </div>
            <div className="flex justify-between">
              <span>Flow Loss Residual (ΔQ)</span>
              <span
                className={cn(
                  'font-mono-num font-semibold',
                  selectedPipe.flow_loss_pct > 10 ? 'text-[#F87171]' : 'text-[#4ADE80]',
                )}
              >
                {formatNum(selectedPipe.continuity_delta_q_m3_hr)} m³/hr (
                {formatNum(selectedPipe.flow_loss_pct)}%)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>3. Darcy–Weisbach Friction Loss</CardDescription>
            <CardTitle className="font-mono-num text-base text-foreground">
              h_f = f · (L/D) · (v²/2g)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Expected Friction ΔP</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.darcy_expected_drop_kpa)} kPa
              </span>
            </div>
            <div className="flex justify-between">
              <span>Measured Pressure Drop</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.measured_pressure_drop_kpa)} kPa
              </span>
            </div>
            <div className="flex justify-between">
              <span>Excess Anomaly Residual</span>
              <span
                className={cn(
                  'font-mono-num font-semibold',
                  selectedPipe.excess_pressure_drop_kpa > 15
                    ? 'text-[#F87171]'
                    : 'text-[#4ADE80]',
                )}
              >
                +{formatNum(selectedPipe.excess_pressure_drop_kpa)} kPa
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>4. Acoustic Wave Propagation</CardDescription>
            <CardTitle className="font-mono-num text-base text-[#F87171]">
              x = (L − c · Δt) / 2
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Sensor Spacing (L)</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.length_m, 0)} m
              </span>
            </div>
            <div className="flex justify-between">
              <span>Wave Speed (c) · Δt</span>
              <span className="font-mono-num text-foreground">
                {formatNum(selectedPipe.wave_speed_c_m_s, 0)} m/s ·{' '}
                {formatNum(selectedPipe.acoustic_delta_t_ms)} ms
              </span>
            </div>
            <div className="flex justify-between">
              <span>Distance from Sensor A (x)</span>
              <span className="font-mono-num font-semibold text-[#22D3EE]">
                {formatNum(selectedPipe.estimated_leak_distance_m, 0)} m
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Acoustic Schematic + Simulator Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Waves className="h-4 w-4 text-[#22D3EE]" />
                  Acoustic Cross-Correlation Wave Propagation Schematic
                </CardTitle>
                <CardDescription>
                  {selectedPipe.pipe_name} ({selectedPipe.material} · DN{selectedPipe.diameter_mm})
                </CardDescription>
              </div>
              <Badge variant={selectedPipe.suspected_leak ? 'danger' : 'success'}>
                {selectedPipe.suspected_leak ? 'SUSPECTED LEAK PINPOINTED' : 'NOMINAL GRADIENT'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Underground Pipe & Sensor Schematic (Inspired by Image 3) */}
            <div className="relative rounded-xl border border-border bg-background p-5">
              <div className="mb-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#0EA5E9]/50 bg-[#0EA5E9]/15 font-mono-num text-[11px] font-bold text-[#38BDF8]">
                    A
                  </span>
                  <div>
                    <div className="font-medium text-foreground">Upstream Sensor A</div>
                    <div className="font-mono-num text-[10px] text-muted-foreground">
                      {formatNum(selectedPipe.upstream_pressure_kpa)} kPa ·{' '}
                      {formatNum(selectedPipe.upstream_flow_m3_hr)} m³/hr
                    </div>
                  </div>
                </div>
                <div className="text-center font-mono-num text-[11px] text-muted-foreground">
                  L = {formatNum(selectedPipe.length_m, 0)} m
                </div>
                <div className="flex items-center gap-2 text-right">
                  <div>
                    <div className="font-medium text-foreground">Downstream Sensor B</div>
                    <div className="font-mono-num text-[10px] text-muted-foreground">
                      {formatNum(selectedPipe.downstream_pressure_kpa)} kPa ·{' '}
                      {formatNum(selectedPipe.downstream_flow_m3_hr)} m³/hr
                    </div>
                  </div>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#22D3EE]/50 bg-[#22D3EE]/15 font-mono-num text-[11px] font-bold text-[#22D3EE]">
                    B
                  </span>
                </div>
              </div>

              {/* Pipeline Track + Dynamic Leak Marker */}
              <div className="relative my-8 h-6 flex items-center">
                {/* Pipe cylinder */}
                <div className="h-3 w-full rounded-full border border-border bg-muted overflow-hidden relative">
                  <div
                    className="h-full bg-gradient-to-r from-[#0EA5E9]/45 via-[#22D3EE]/45 to-[#0EA5E9]/25"
                    style={{ width: `${previewRatioPct}%` }}
                  />
                </div>

                {/* Acoustic Pinpoint Marker */}
                <div
                  className="absolute -top-6 -translate-x-1/2 flex flex-col items-center transition-all duration-150"
                  style={{ left: `${previewRatioPct}%` }}
                >
                  <span className="whitespace-nowrap rounded-md border border-[#EF4444]/60 bg-[#EF4444]/20 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#F87171]">
                    x = {formatNum(previewX, 0)} m
                  </span>
                  <div className="mt-1 h-4 w-0.5 bg-[#EF4444]" />
                  <div className="h-3.5 w-3.5 rounded-full border-2 border-[#09090B] bg-[#EF4444] shadow-[0_0_12px_#EF4444]" />
                </div>
              </div>

              {/* Wave Propagation Distances Footer */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono-num">
                  ← Acoustic travel to A: <strong className="text-foreground">{formatNum(previewX, 0)} m</strong>
                </span>
                <span className="font-mono-num text-[#22D3EE]">
                  ({previewRatioPct.toFixed(1)}% along segment)
                </span>
                <span className="font-mono-num">
                  Acoustic travel to B:{' '}
                  <strong className="text-foreground">
                    {formatNum(Math.max(0, selectedPipe.length_m - previewX), 0)} m
                  </strong>{' '}
                  →
                </span>
              </div>
            </div>

            {/* Interactive Controls */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Pipeline Segment</label>
                <SelectNative
                  value={selectedPipeId}
                  onChange={(e) => setSelectedPipeId(e.target.value)}
                >
                  {segments.map((s) => (
                    <option key={s.pipe_id} value={s.pipe_id}>
                      {s.pipe_name} ({formatNum(s.length_m, 0)} m)
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Calibrated Wave Speed c (m/s)
                </label>
                <Input
                  type="number"
                  min={200}
                  max={1600}
                  step={20}
                  value={waveSpeed}
                  onChange={(e) => setWaveSpeed(Number(e.target.value) || 1180)}
                  className="font-mono-num"
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Arrival Time Difference Δt (ms)</span>
                  <span className="font-mono-num font-semibold text-[#22D3EE]">
                    {deltaTMs} ms
                  </span>
                </div>
                <Slider
                  value={[deltaTMs]}
                  min={-maxDtMs}
                  max={maxDtMs}
                  step={5}
                  onValueChange={(v) => setDeltaTMs(v[0] ?? 0)}
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Simulated Continuity Flow Loss (%)</span>
                  <span className="font-mono-num font-semibold text-[#F87171]">
                    {leakSeverityPct}%
                  </span>
                </div>
                <Slider
                  value={[leakSeverityPct]}
                  min={5}
                  max={45}
                  step={1}
                  onValueChange={(v) => setLeakSeverityPct(v[0] ?? 20)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button onClick={() => handleApplyLeak(true)} disabled={submitting}>
                <Play className="h-3.5 w-3.5" />
                {submitting ? 'Computing...' : 'Pinpoint & Apply Leak on Map'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleApplyLeak(false)}
                disabled={submitting}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Segment Leak
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Darcy-Weisbach Expected vs Measured Pressure Drop Comparison Chart */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-[#0EA5E9]" />
              Darcy–Weisbach Expected vs Measured ΔP
            </CardTitle>
            <CardDescription>
              Pressure drop divergence across all 8 synthetic pipeline segments (kPa)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={pressureChartData}
                margin={{ top: 10, right: 8, left: -14, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="pipe" stroke="var(--muted-foreground)" fontSize={11} />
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
                <Bar dataKey="Darcy Expected ΔP (kPa)" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Measured ΔP (kPa)" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* All 8 Pipeline Segments Hydraulic Audit Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#22D3EE]" />
            Pipeline Network Hydraulic Matrix
          </CardTitle>
          <CardDescription>
            Click any pipeline segment to inspect its Bernoulli, Continuity, Darcy–Weisbach, and
            Acoustic telemetry above
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2.5 pr-3">Pipeline Segment</th>
                <th className="py-2.5 pr-3">Spec</th>
                <th className="py-2.5 pr-3">Length L</th>
                <th className="py-2.5 pr-3">Continuity ΔQ</th>
                <th className="py-2.5 pr-3">Darcy vs Meas. ΔP</th>
                <th className="py-2.5 pr-3">Bernoulli ΔH</th>
                <th className="py-2.5 pr-3">Acoustic x</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {segments.map((seg) => (
                <tr
                  key={seg.pipe_id}
                  onClick={() => setSelectedPipeId(seg.pipe_id)}
                  className={cn(
                    'cursor-pointer transition-colors hover:bg-muted/70',
                    seg.pipe_id === selectedPipeId && 'bg-muted',
                  )}
                >
                  <td className="py-2.5 pr-3 font-medium text-foreground">
                    <div>{seg.pipe_name}</div>
                    <div className="font-mono-num text-[10px] text-muted-foreground">{seg.pipe_id}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">
                    {seg.material} · DN{seg.diameter_mm}
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num">{formatNum(seg.length_m, 0)} m</td>
                  <td
                    className={cn(
                      'py-2.5 pr-3 font-mono-num font-semibold',
                      seg.flow_loss_pct > 10 ? 'text-[#F87171]' : 'text-foreground',
                    )}
                  >
                    {formatNum(seg.continuity_delta_q_m3_hr)} m³/hr ({formatNum(seg.flow_loss_pct)}%)
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num">
                    {formatNum(seg.darcy_expected_drop_kpa)} /{' '}
                    <span className={seg.excess_pressure_drop_kpa > 15 ? 'text-[#F87171]' : ''}>
                      {formatNum(seg.measured_pressure_drop_kpa)} kPa
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num">
                    {formatNum(seg.energy_head_loss_m)} m
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num text-[#22D3EE]">
                    {seg.suspected_leak
                      ? `${formatNum(seg.estimated_leak_distance_m, 0)} m`
                      : '—'}
                  </td>
                  <td className="py-2.5">
                    {seg.suspected_leak ? (
                      <Badge variant="danger">
                        <AlertTriangle className="h-3 w-3" />
                        SUSPECTED ({formatNum(seg.confidence_pct, 0)}%)
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        NOMINAL
                      </Badge>
                    )}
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
