import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { CheckCircle2, RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, SelectNative, Switch } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

const settingsSchema = z.object({
  lm_studio_base_url: z.string().url('Must be a valid http:// or https:// URL'),
  lm_studio_model: z.string().min(1, 'Model identifier is required'),
  lm_studio_temperature: z.number().min(0).max(1.5),
  lm_studio_max_tokens: z.number().int().min(128).max(4096),
  simulation_interval_ms: z.number().int().min(1000).max(30000),
  available_supply_m3_hr: z.number().min(200).max(2500),
  shortage_mode: z.boolean(),
  shortage_factor: z.number().min(0.25).max(1.0),
  zone_b_anomaly_injected: z.boolean(),
  carto_api_key_configured: z.boolean().optional(),
  carto_api_key_override: z.string().optional().nullable(),
})

type SettingsFormValues = z.infer<typeof settingsSchema>

export function SettingsPage() {
  const aiStatus = useJalFlowStore((s) => s.aiStatus)
  const refreshAiStatus = useJalFlowStore((s) => s.refreshAiStatus)
  const resetSimulation = useJalFlowStore((s) => s.resetSimulation)
  const loadInitialData = useJalFlowStore((s) => s.loadInitialData)

  const [savedBanner, setSavedBanner] = useState(false)

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      lm_studio_base_url: 'http://127.0.0.1:1234/v1',
      lm_studio_model: 'qwen2.5-3b-instruct',
      lm_studio_temperature: 0.3,
      lm_studio_max_tokens: 1200,
      simulation_interval_ms: 3000,
      available_supply_m3_hr: 1480,
      shortage_mode: false,
      shortage_factor: 0.62,
      zone_b_anomaly_injected: true,
      carto_api_key_configured: true,
      carto_api_key_override: '',
    },
  })

  useEffect(() => {
    api.getSettings().then((s) => {
      form.reset(s)
    })
  }, [form])

  const onSubmit = async (values: SettingsFormValues) => {
    await api.updateSettings({
      ...values,
      carto_api_key_configured: values.carto_api_key_configured ?? true,
      carto_api_key_override: values.carto_api_key_override?.trim()
        ? values.carto_api_key_override.trim()
        : null,
    })
    await Promise.all([refreshAiStatus(), loadInitialData()])
    setSavedBanner(true)
    setTimeout(() => setSavedBanner(false), 3000)
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-[#22D3EE]" />
            System, Simulation & LM Studio Settings
          </h1>
          <p className="text-xs text-muted-foreground">
            Backend-only AI gateway config & synthetic Butibori simulation controls
          </p>
        </div>

        <Button
          variant="danger"
          size="sm"
          onClick={async () => {
            await resetSimulation()
            const fresh = await api.getSettings()
            form.reset(fresh)
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset All Synthetic Data
        </Button>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/15 px-4 py-2.5 text-xs text-[#DCFCE7]">
          <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
          Settings saved and synced to Rust backend.
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>LM Studio Local Inference Settings</CardTitle>
                <CardDescription>
                  Accessed exclusively by the Rust backend; never exposed to browser clients
                </CardDescription>
              </div>
              <Badge variant={aiStatus?.connected ? 'success' : 'warning'}>
                {aiStatus?.connected ? 'Online' : 'Offline'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">LM Studio Base URL</label>
              <Input {...form.register('lm_studio_base_url')} />
              {form.formState.errors.lm_studio_base_url && (
                <p className="text-[11px] text-[#EF4444]">
                  {form.formState.errors.lm_studio_base_url.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Active Model ID</label>
              {aiStatus && aiStatus.available_models.length > 0 ? (
                <SelectNative {...form.register('lm_studio_model')}>
                  {aiStatus.available_models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </SelectNative>
              ) : (
                <Input {...form.register('lm_studio_model')} />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Temperature (0.0 – 1.5)</label>
              <Input
                type="number"
                step="0.05"
                {...form.register('lm_studio_temperature', { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Max Tokens</label>
              <Input
                type="number"
                step="64"
                {...form.register('lm_studio_max_tokens', { valueAsNumber: true })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Synthetic Network Simulation Settings</CardTitle>
            <CardDescription>
              Control telemetry cadence, reservoir supply output, and test scenarios
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Simulation Tick Interval (ms)
              </label>
              <Input
                type="number"
                step="500"
                {...form.register('simulation_interval_ms', { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Base Available Supply (m³/hr)
              </label>
              <Input
                type="number"
                step="10"
                {...form.register('available_supply_m3_hr', { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Shortage Supply Factor (0.25 – 1.0)
              </label>
              <Input
                type="number"
                step="0.05"
                {...form.register('shortage_factor', { valueAsNumber: true })}
              />
            </div>

            <div className="flex flex-col justify-end space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-border bg-background/70 px-3 py-2 text-xs">
                <span>Shortage Demonstration Mode</span>
                <Switch
                  checked={form.watch('shortage_mode')}
                  onCheckedChange={(v) => form.setValue('shortage_mode', v)}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border bg-background/70 px-3 py-2 text-xs">
                <span>Zone B Synthetic Flow Divergence</span>
                <Switch
                  checked={form.watch('zone_b_anomaly_injected')}
                  onCheckedChange={(v) => form.setValue('zone_b_anomaly_injected', v)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>CARTO Basemaps Tile Proxy</CardTitle>
                <CardDescription>
                  Server-side tile proxy keeps your CARTO Basemaps API key out of browser code
                </CardDescription>
              </div>
              <Badge variant={form.watch('carto_api_key_configured') ? 'success' : 'warning'}>
                {form.watch('carto_api_key_configured') ? 'API Key Configured' : 'Unconfigured'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Update CARTO Basemaps API Key (leave blank to keep active key)
            </label>
            <Input
              type="password"
              placeholder="cb1_..."
              {...form.register('carto_api_key_override')}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg">
            <Save className="h-4 w-4" />
            Save Settings
          </Button>
        </div>
      </form>
    </div>
  )
}
