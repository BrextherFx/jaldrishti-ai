import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Crosshair, Search, ShieldAlert, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, SelectNative, Switch } from '@/components/ui/controls'
import { formatDateTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function AnomaliesPage() {
  const navigate = useNavigate()
  const overview = useJalFlowStore((s) => s.overview)
  const anomalies = useJalFlowStore((s) => s.anomalies)
  const refreshAnomalies = useJalFlowStore((s) => s.refreshAnomalies)
  const updateAnomalyStatus = useJalFlowStore((s) => s.updateAnomalyStatus)
  const controlScenario = useJalFlowStore((s) => s.controlScenario)

  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [scanning, setScanning] = useState(false)

  const filtered = useMemo(() => {
    return anomalies.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const hay = `${a.zone_name ?? ''} ${a.zone_id} ${a.anomaly_type} ${a.description}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [anomalies, statusFilter, searchQuery])

  const handleScan = async () => {
    setScanning(true)
    try {
      await refreshAnomalies(true)
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#F59E0B]" />
            Anomaly Detection & Distribution Loss Indicators
          </h1>
          <p className="text-xs text-muted-foreground">
            Statistical Z-score + Polars rolling-average deviation + multivariate isolation index
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
            <span className="text-muted-foreground">Zone B Anomaly Demo</span>
            <Switch
              checked={overview?.simulation.zone_b_anomaly_injected ?? false}
              onCheckedChange={(checked) =>
                controlScenario({ zone_b_anomaly_injected: checked })
              }
            />
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/leaks')}>
            <Crosshair className="h-3.5 w-3.5" />
            Hydraulic Leak Localization
          </Button>
          <Button size="sm" onClick={handleScan} disabled={scanning}>
            <Sparkles className="h-3.5 w-3.5" />
            {scanning ? 'Scanning Telemetry...' : 'Run Detection Sweep'}
          </Button>
        </div>
      </div>

      {/* Explicit Safety Framing Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-xs text-[#FDE68A]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
        <div>
          <strong>Operational Interpretation Rule:</strong> An anomaly alert is a statistical{' '}
          <strong>investigation indicator</strong> (e.g., outlet-vs-consumption divergence or
          rolling-window Z-score spike) on synthetic telemetry — <strong>never proof of a physical pipe leak</strong>. Always dispatch field inspection or verify meter calibration before action.
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by zone, sensor, type, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <SelectNative
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-44"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="investigating">Investigating</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </SelectNative>
      </div>

      {/* Alert List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-[#22C55E]" />
              <div className="mt-2 text-sm font-medium">No matching anomaly investigation alerts</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Adjust filters or enable the Zone B synthetic divergence toggle to test detection.
              </p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((a) => (
            <Card key={a.id} className="hover:border-[#0EA5E9]/40 transition-colors">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        a.severity === 'critical'
                          ? 'danger'
                          : a.severity === 'high'
                            ? 'warning'
                            : 'cyan'
                      }
                    >
                      {a.severity.toUpperCase()}
                    </Badge>
                    <CardTitle className="text-sm">
                      {a.zone_name ?? a.zone_id} · {a.anomaly_type.replace('_', ' ')}
                    </CardTitle>
                    {a.sensor_id && (
                      <Badge variant="muted" className="font-mono-num">
                        {a.sensor_id}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs text-muted-foreground">
                      Score: <strong className="text-foreground">{a.score.toFixed(2)}</strong>
                    </span>
                    <Badge
                      variant={
                        a.status === 'resolved'
                          ? 'success'
                          : a.status === 'investigating'
                            ? 'cyan'
                            : a.status === 'open'
                              ? 'danger'
                              : 'muted'
                      }
                    >
                      {a.status.toUpperCase()}
                    </Badge>
                  </div>
                </div>
                <CardDescription>Detected at {formatDateTime(a.detected_at)}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
                  {a.description}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {a.status !== 'investigating' && (
                    <Button
                      size="sm"
                      variant="cyan"
                      onClick={() => updateAnomalyStatus(a.id, 'investigating')}
                    >
                      Investigate
                    </Button>
                  )}
                  {a.status !== 'resolved' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateAnomalyStatus(a.id, 'resolved')}
                    >
                      Mark Resolved
                    </Button>
                  )}
                  {a.status !== 'dismissed' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => updateAnomalyStatus(a.id, 'dismissed')}
                    >
                      Dismiss
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
