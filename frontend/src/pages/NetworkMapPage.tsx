import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, Droplets, Gauge, Sliders, Waves } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/controls'
import { WaterNetworkMap } from '@/maps/WaterNetworkMap'
import { formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function NetworkMapPage() {
  const navigate = useNavigate()
  const overview = useJalFlowStore((s) => s.overview)
  const selectedZoneId = useJalFlowStore((s) => s.selectedZoneId)
  const selectedSensorId = useJalFlowStore((s) => s.selectedSensorId)
  const setSelectedZoneId = useJalFlowStore((s) => s.setSelectedZoneId)
  const setSelectedSensorId = useJalFlowStore((s) => s.setSelectedSensorId)

  // Time-of-day simulation scrubber (0-23h illustrative multiplier preview)
  const [hourCursor, setHourCursor] = useState<number>(new Date().getHours())

  if (!overview) return null

  const flowDistData = overview.zones.map((z) => ({
    zone: z.code,
    flow: z.current_outlet_flow,
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Waves className="h-5 w-5 text-[#22D3EE]" />
            Water Network GIS Command View
          </h1>
          <p className="text-xs text-muted-foreground">
            Butibori, Takalghat &amp; MIDC Phase I/II (~20.93°N, 78.97°E) · Road-aligned pipelines
            &amp; map roundabouts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="cyan">SYNTHETIC TOPOLOGY</Badge>
          <Button size="sm" variant="secondary" onClick={() => navigate('/allocation')}>
            <Sliders className="h-3.5 w-3.5" />
            Optimise Allocation
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-9 space-y-3">
          <WaterNetworkMap
            overview={overview}
            selectedZoneId={selectedZoneId}
            selectedSensorId={selectedSensorId}
            onSelectZone={setSelectedZoneId}
            onSelectSensor={setSelectedSensorId}
            heightClass="h-[620px]"
            immersive
          />

          {/* Bottom Timeline Scrubber (Inspired by Screenshot 3) */}
          <div className="glass-panel flex flex-wrap items-center gap-4 rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#22D3EE]">
              <Activity className="h-4 w-4" />
              <span>Diurnal Window Reference</span>
            </div>
            <div className="flex-1 min-w-[200px]">
              <Slider
                value={[hourCursor]}
                min={0}
                max={23}
                step={1}
                onValueChange={(v) => setHourCursor(v[0] ?? 0)}
              />
            </div>
            <div className="font-mono-num text-xs text-foreground">
              {String(hourCursor).padStart(2, '0')}:00 IST ·{' '}
              <span className="text-muted-foreground">
                Total Outlet{' '}
                {formatNum(
                  overview.zones.reduce((a, z) => a + z.current_outlet_flow, 0),
                )}{' '}
                m³/hr
              </span>
            </div>
          </div>
        </div>

        {/* Right Floating Network Insights Panel (Inspired by Screenshot 3) */}
        <div className="xl:col-span-3 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#0EA5E9]" />
                Network Insights
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="rounded-lg border border-border bg-background/70 p-3">
                <div className="text-muted-foreground">Average Storage Reserve</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[#22D3EE]">
                  {formatNum(overview.avg_tank_level_pct)}%
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#22D3EE]"
                    style={{ width: `${overview.avg_tank_level_pct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Zone Outlet Flows (m³/hr)
                </div>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={flowDistData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                      <XAxis dataKey="zone" stroke="var(--muted-foreground)" fontSize={10} />
                      <YAxis stroke="var(--muted-foreground)" fontSize={10} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--popover)',
                          borderColor: 'var(--border)',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="flow" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Zone Quick Select
                </div>
                {overview.zones.map((z) => (
                  <button
                    key={z.id}
                    onClick={() => setSelectedZoneId(z.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2 text-left hover:border-[#0EA5E9]/50 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="font-medium text-foreground">{z.code}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {formatNum(z.current_consumption)} m³/hr consumed
                      </div>
                    </div>
                    <Badge
                      variant={
                        z.status === 'critical'
                          ? 'danger'
                          : z.status === 'warning'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {z.status}
                    </Badge>
                  </button>
                ))}
              </div>

              <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Gauge className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Active Pumps ({overview.pump_stations.length})
                </div>
                {overview.pump_stations.map((p) => (
                  <div key={p.id} className="flex justify-between text-[11px]">
                    <span className="truncate text-muted-foreground">{p.name.replace('Synthetic ', '')}</span>
                    <span className="font-mono-num text-[#22C55E]">
                      {formatNum(p.current_flow_m3_hr, 0)} m³/h
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
