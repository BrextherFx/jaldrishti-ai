import { useMemo, useState } from 'react'
import { Play, TrendingUp } from 'lucide-react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SelectNative, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/controls'
import { formatDateTime, formatNum, formatShortTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

export function ForecastingPage() {
  const overview = useJalFlowStore((s) => s.overview)
  const forecast = useJalFlowStore((s) => s.forecast)
  const refreshForecast = useJalFlowStore((s) => s.refreshForecast)

  const [selectedZone, setSelectedZone] = useState<string>('zone-a')
  const [horizonTab, setHorizonTab] = useState<'hourly' | 'daily'>('hourly')
  const [running, setRunning] = useState(false)

  const handleRerun = async () => {
    setRunning(true)
    try {
      await refreshForecast(true)
    } finally {
      setRunning(false)
    }
  }

  const comparisonChartData = useMemo(() => {
    if (!forecast) return []
    return forecast.historical_comparison
      .filter((p) => p.zone_id === selectedZone)
      .map((p) => ({
        time: formatShortTime(p.timestamp),
        observed: p.observed_measured,
        movingAvg: p.moving_average_estimate,
        regression: p.regression_estimate,
        kind: p.is_forecast ? 'Estimated Forecast' : 'Backtest vs Measured',
      }))
  }, [forecast, selectedZone])

  const horizonRows = useMemo(() => {
    if (!forecast) return []
    return forecast.forecasts.filter(
      (f) => f.zone_id === selectedZone && f.horizon_type === horizonTab,
    )
  }, [forecast, selectedZone, horizonTab])

  const evalMetric = useMemo(() => {
    return forecast?.evaluations.find((e) => e.zone_id === selectedZone) ?? null
  }, [forecast, selectedZone])

  if (!overview || !forecast) return null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#22D3EE]" />
            Demand Forecasting & Model Evaluation
          </h1>
          <p className="text-xs text-muted-foreground">{forecast.note}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectNative
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="w-60"
          >
            {overview.zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} — {z.name.replace(' (Synthetic)', '')}
              </option>
            ))}
          </SelectNative>
          <Button size="sm" onClick={handleRerun} disabled={running}>
            <Play className="h-3.5 w-3.5" />
            {running ? 'Running Rust Regression...' : 'Run Forecast Model'}
          </Button>
        </div>
      </div>

      {/* Model Evaluation Cards (Evaluated on withheld synthetic holdout observations) */}
      {evalMetric && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardDescription>Ridge Regression MAE (Holdout n={evalMetric.holdout_points})</CardDescription>
              <CardTitle className="font-mono-num text-2xl text-[#22D3EE]">
                {formatNum(evalMetric.regression_mae)} m³/hr
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              vs Moving Avg baseline: {formatNum(evalMetric.moving_avg_mae)} m³/hr
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Regression RMSE</CardDescription>
              <CardTitle className="font-mono-num text-2xl text-[#0EA5E9]">
                {formatNum(evalMetric.regression_rmse)} m³/hr
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              vs Moving Avg RMSE: {formatNum(evalMetric.moving_avg_rmse)} m³/hr
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Regression MAPE Error</CardDescription>
              <CardTitle className="font-mono-num text-2xl text-[#22C55E]">
                {formatNum(evalMetric.regression_mape)}%
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              vs Moving Avg MAPE: {formatNum(evalMetric.moving_avg_mape)}%
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Active Model Architecture</CardDescription>
              <CardTitle className="font-mono-num text-sm text-foreground">
                {evalMetric.model_version}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Polars rolling window + cyclic harmonics + AR(1)
            </CardContent>
          </Card>
        </div>
      )}

      {/* Measured vs Moving Average vs Regression Chart */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Measured Synthetic History vs Estimated Predictions</CardTitle>
            <CardDescription>
              Solid cyan = measured consumption · Dashed amber = Ridge regression · Dotted slate =
              Moving-average baseline
            </CardDescription>
          </div>
          <Badge variant="cyan">ESTIMATED VS MEASURED</Badge>
        </CardHeader>
        <CardContent className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={comparisonChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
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
                dataKey="observed"
                name="Measured Synthetic Value"
                stroke="#22D3EE"
                fill="#22D3EE"
                fillOpacity={0.14}
                strokeWidth={2.2}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="regression"
                name="Regression Forecast Estimate"
                stroke="#F59E0B"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="movingAvg"
                name="Moving Average Baseline"
                stroke="var(--muted-foreground)"
                strokeWidth={1.6}
                strokeDasharray="2 3"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Hourly vs Daily Forecast Horizons */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Zone Forecast Horizon Schedule</CardTitle>
              <CardDescription>
                90% confidence intervals computed from holdout residual RMSE
              </CardDescription>
            </div>
            <Tabs value={horizonTab} onValueChange={(v) => setHorizonTab(v as 'hourly' | 'daily')}>
              <TabsList>
                <TabsTrigger value="hourly">Next 24 Hours (Hourly)</TabsTrigger>
                <TabsTrigger value="daily">Next 7 Days (Daily)</TabsTrigger>
              </TabsList>
              <TabsContent value="hourly" />
              <TabsContent value="daily" />
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 pr-4">Forecast Timestamp</th>
                  <th className="py-2.5 pr-4">Regression Prediction</th>
                  <th className="py-2.5 pr-4">Daily Equivalent</th>
                  <th className="py-2.5 pr-4">MA Baseline</th>
                  <th className="py-2.5 pr-4">90% Interval</th>
                  <th className="py-2.5">Data Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {horizonRows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/40">
                    <td className="py-2 pr-4 font-mono-num">
                      {formatDateTime(row.forecast_timestamp)}
                    </td>
                    <td className="py-2 pr-4 font-mono-num font-semibold text-[#22D3EE]">
                      {formatNum(row.predicted_demand)} m³/hr
                    </td>
                    <td className="py-2 pr-4 font-mono-num text-foreground">
                      {formatNum(row.predicted_demand * 24, 0)} m³/day
                    </td>
                    <td className="py-2 pr-4 font-mono-num text-muted-foreground">
                      {formatNum(row.baseline_ma_demand)} m³/hr
                    </td>
                    <td className="py-2 pr-4 font-mono-num text-muted-foreground">
                      {formatNum(row.lower_bound)} – {formatNum(row.upper_bound)} m³/hr
                    </td>
                    <td className="py-2">
                      <Badge variant="muted">ESTIMATED · SYNTHETIC</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
