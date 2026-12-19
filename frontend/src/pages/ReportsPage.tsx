import { useEffect, useState } from 'react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { formatDateTime, formatNum } from '@/lib/utils'
import type { ReportsSummaryResponse } from '@/types'

export function ReportsPage() {
  const [report, setReport] = useState<ReportsSummaryResponse | null>(null)
  const [loading, setLoading] = useState(false)

  const loadReport = async () => {
    setLoading(true)
    try {
      const data = await api.getReportsSummary()
      setReport(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReport()
  }, [])

  const exportPdf = () => {
    if (!report) return
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.text('JalFlow AI — Municipal Water Management Report', 14, 18)
    doc.setFontSize(9)
    doc.text(`PS 1.2: Butibori Nagar Parishad | Generated: ${formatDateTime(report.generated_at)}`, 14, 25)
    doc.text(`DISCLAIMER: ${report.disclaimer}`, 14, 31)

    autoTable(doc, {
      startY: 38,
      head: [['Daily Supply (m3)', 'Daily Forecast (m3)', 'Daily Consumed (m3)', 'Daily Unmet (m3)']],
      body: [[
        formatNum(report.daily_supply_m3, 0),
        formatNum(report.daily_demand_m3, 0),
        formatNum(report.daily_consumption_m3, 0),
        formatNum(report.daily_unmet_m3, 0),
      ]],
    })

    autoTable(doc, {
      startY: (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
        ? ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8)
        : 65,
      head: [['Zone', 'Cons. (m3/h)', 'Forecast (m3/h)', 'Allocated (m3/h)', 'Unmet (m3/h)', 'Tank (%)', 'Status']],
      body: report.zones.map((z) => [
        z.code,
        formatNum(z.current_consumption),
        formatNum(z.predicted_demand),
        formatNum(z.allocated_supply),
        formatNum(z.unmet_demand),
        `${formatNum(z.tank_level_pct)}%`,
        z.status.toUpperCase(),
      ]),
    })

    autoTable(doc, {
      startY: (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
        ? ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8)
        : 120,
      head: [['Zone', 'Severity', 'Type', 'Score', 'Status']],
      body: report.anomalies.slice(0, 10).map((a) => [
        a.zone_id,
        a.severity.toUpperCase(),
        a.anomaly_type,
        a.score.toFixed(2),
        a.status,
      ]),
    })

    doc.save('jalflow_butibori_synthetic_report.pdf')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#22D3EE]" />
            Municipal Reports & Exports
          </h1>
          <p className="text-xs text-muted-foreground">
            Daily supply, zone consumption, demand forecast, anomaly summary & LP allocation audits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={loadReport} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data
          </Button>
          <a href={api.csvExportUrl} download>
            <Button size="sm" variant="cyan">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV (Polars)
            </Button>
          </a>
          <Button size="sm" onClick={exportPdf} disabled={!report}>
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </Button>
        </div>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <CardDescription>Daily Water Supply</CardDescription>
                <CardTitle className="font-mono-num text-2xl text-[#0EA5E9]">
                  {formatNum(report.daily_supply_m3, 0)} m³/day
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Daily Predicted Demand</CardDescription>
                <CardTitle className="font-mono-num text-2xl text-[#22D3EE]">
                  {formatNum(report.daily_demand_m3, 0)} m³/day
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Daily Measured Consumption</CardDescription>
                <CardTitle className="font-mono-num text-2xl text-[#22C55E]">
                  {formatNum(report.daily_consumption_m3, 0)} m³/day
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Daily Projected Unmet</CardDescription>
                <CardTitle className="font-mono-num text-2xl text-[#F59E0B]">
                  {formatNum(report.daily_unmet_m3, 0)} m³/day
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardContent className="pt-4">
              <Tabs defaultValue="zones">
                <TabsList className="mb-4 flex-wrap">
                  <TabsTrigger value="zones">Zone Consumption</TabsTrigger>
                  <TabsTrigger value="forecast">Demand Forecast</TabsTrigger>
                  <TabsTrigger value="anomalies">Anomaly Summary</TabsTrigger>
                  <TabsTrigger value="allocations">Allocation Audit</TabsTrigger>
                </TabsList>

                <TabsContent value="zones" className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Population (Est.)</th>
                        <th className="py-2 pr-3">Consumption</th>
                        <th className="py-2 pr-3">Daily Est.</th>
                        <th className="py-2 pr-3">Tank Reserve</th>
                        <th className="py-2 pr-3">Loss Indicator</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.zones.map((z) => (
                        <tr key={z.id}>
                          <td className="py-2.5 pr-3 font-medium">{z.name}</td>
                          <td className="py-2.5 pr-3 font-mono-num">
                            {z.population_estimate.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-num">
                            {formatNum(z.current_consumption)} m³/hr
                          </td>
                          <td className="py-2.5 pr-3 font-mono-num">
                            {formatNum(z.current_consumption * 24, 0)} m³/day
                          </td>
                          <td className="py-2.5 pr-3 font-mono-num">{formatNum(z.tank_level_pct)}%</td>
                          <td className="py-2.5 pr-3 font-mono-num">
                            {formatNum(z.distribution_loss_pct)}%
                          </td>
                          <td className="py-2.5">
                            <Badge variant={z.status === 'normal' ? 'success' : 'warning'}>
                              {z.status.toUpperCase()}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="forecast" className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Horizon</th>
                        <th className="py-2 pr-3">Timestamp</th>
                        <th className="py-2 pr-3">Predicted (m³/hr)</th>
                        <th className="py-2 pr-3">MA Baseline</th>
                        <th className="py-2">Model</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.forecasts.slice(0, 20).map((f) => (
                        <tr key={f.id}>
                          <td className="py-2 pr-3 font-medium">{f.zone_name ?? f.zone_id}</td>
                          <td className="py-2 pr-3 capitalize">{f.horizon_type}</td>
                          <td className="py-2 pr-3 font-mono-num">
                            {formatDateTime(f.forecast_timestamp)}
                          </td>
                          <td className="py-2 pr-3 font-mono-num text-[#22D3EE]">
                            {formatNum(f.predicted_demand)}
                          </td>
                          <td className="py-2 pr-3 font-mono-num">{formatNum(f.baseline_ma_demand)}</td>
                          <td className="py-2 font-mono-num text-muted-foreground">{f.model_version}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="anomalies" className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 pr-3">Detected</th>
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Severity</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.anomalies.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2 pr-3 font-mono-num">{formatDateTime(a.detected_at)}</td>
                          <td className="py-2 pr-3 font-medium">{a.zone_name ?? a.zone_id}</td>
                          <td className="py-2 pr-3 uppercase">{a.severity}</td>
                          <td className="py-2 pr-3 uppercase">{a.status}</td>
                          <td className="py-2 text-muted-foreground">{a.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="allocations" className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 pr-3">Created</th>
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Demand</th>
                        <th className="py-2 pr-3">Allocated</th>
                        <th className="py-2 pr-3">Unmet</th>
                        <th className="py-2">Coverage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.allocations.map((al) => (
                        <tr key={al.id}>
                          <td className="py-2 pr-3 font-mono-num">{formatDateTime(al.created_at)}</td>
                          <td className="py-2 pr-3 font-medium">{al.zone_name ?? al.zone_id}</td>
                          <td className="py-2 pr-3 font-mono-num">
                            {formatNum(al.requested_demand)} m³/hr
                          </td>
                          <td className="py-2 pr-3 font-mono-num text-[#22D3EE]">
                            {formatNum(al.allocated_supply)} m³/hr
                          </td>
                          <td className="py-2 pr-3 font-mono-num text-[#F59E0B]">
                            {formatNum(al.unmet_demand)} m³/hr
                          </td>
                          <td className="py-2 font-mono-num">{formatNum(al.coverage_pct)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
