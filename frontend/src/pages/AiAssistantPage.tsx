import { useEffect, useRef, useState } from 'react'
import { Bot, RefreshCw, Send, ShieldCheck, Sparkles, Square, Terminal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, SelectNative } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { cn, formatNum } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'
import type { ChatMessage } from '@/types'

const EXAMPLE_PROMPTS = [
  'Which zone has the highest predicted water demand?',
  'Why is Zone B showing an abnormal flow?',
  "Explain today's water allocation.",
  'Summarise the current network condition.',
  'Which zones need priority attention?',
]

export function AiAssistantPage() {
  const overview = useJalFlowStore((s) => s.overview)
  const aiStatus = useJalFlowStore((s) => s.aiStatus)
  const refreshAiStatus = useJalFlowStore((s) => s.refreshAiStatus)

  const [selectedModel, setSelectedModel] = useState<string>('')
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      mode: 'lm_studio',
      model: 'JalFlow Intelligence',
      content:
        'Welcome to JalFlow Intelligence (Butibori Nagar Parishad PS 1.2). Ask any question about zone water demand, anomalies, or constrained LP allocation. Every reply is grounded strictly in validated Rust backend telemetry (synthetic demonstration data).',
    },
  ])

  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    refreshAiStatus()
  }, [refreshAiStatus])

  useEffect(() => {
    if (aiStatus?.active_model && !selectedModel) {
      setSelectedModel(aiStatus.active_model)
    }
  }, [aiStatus, selectedModel])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || streaming) return

    const userMsg: ChatMessage = {
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }
    const historySnapshot = [...messages, userMsg]
    setMessages([
      ...historySnapshot,
      {
        role: 'assistant',
        content: '',
        mode: aiStatus?.connected ? 'lm_studio' : 'fallback',
        model: selectedModel || aiStatus?.active_model || 'qwen2.5-3b-instruct',
      },
    ])
    setInput('')
    setStreaming(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl

    try {
      await api.streamAiChat(
        trimmed,
        historySnapshot,
        selectedModel || aiStatus?.active_model,
        (token, meta) => {
          setMessages((prev) => {
            const copy = [...prev]
            const last = copy[copy.length - 1]
            if (last && last.role === 'assistant') {
              copy[copy.length - 1] = {
                ...last,
                content: last.content + token,
                mode: meta.mode,
                model: meta.model,
              }
            }
            return copy
          })
        },
        ctrl.signal,
      )
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) => {
          const copy = [...prev]
          const last = copy[copy.length - 1]
          if (last && last.role === 'assistant') {
            copy[copy.length - 1] = {
              ...last,
              mode: 'fallback',
              content:
                last.content ||
                'Unable to reach backend AI proxy. Verify the Rust server is running; deterministic dashboard analytics remain fully operational.',
            }
          }
          return copy
        })
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#22D3EE]" />
            JalFlow Intelligence — Local AI Assistant
          </h1>
          <p className="text-xs text-muted-foreground">
            Backend-proxied LM Studio integration with deterministic Rust analytics grounding &
            offline fallback
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={aiStatus?.connected ? 'success' : 'warning'}>
            {aiStatus?.connected ? 'LM Studio Connected' : 'LM Studio Offline (Fallback Ready)'}
          </Badge>
          {aiStatus && aiStatus.available_models.length > 0 && (
            <SelectNative
              value={selectedModel || aiStatus.active_model}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-56"
            >
              {aiStatus.available_models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </SelectNative>
          )}
          <Button size="sm" variant="secondary" onClick={() => refreshAiStatus()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Check LM Studio
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Chat Stream Panel */}
        <Card className="lg:col-span-8 flex flex-col h-[640px]">
          <CardHeader className="border-b border-border pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#0EA5E9]" />
                  Operator Conversation
                </CardTitle>
                <CardDescription>
                  Credentials & LM Studio endpoint remain private on the Rust backend
                </CardDescription>
              </div>
              <Badge variant="cyan" className="shrink-0 whitespace-nowrap">
                Temp 0.3 · Max 1200
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="flex-1 overflow-y-auto space-y-4 p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={cn(
                  'flex flex-col max-w-[88%] rounded-xl p-3.5 text-xs leading-relaxed',
                  m.role === 'user'
                    ? 'ml-auto bg-[#0EA5E9]/20 border border-[#0EA5E9]/40 text-foreground'
                    : 'mr-auto bg-muted/80 border border-border text-foreground',
                )}
              >
                <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] text-muted-foreground">
                  <span className="font-semibold uppercase tracking-wider">
                    {m.role === 'user' ? 'Municipal Operator' : 'JalFlow Intelligence'}
                  </span>
                  {m.role === 'assistant' && m.model && (
                    <Badge variant={m.mode === 'fallback' ? 'warning' : 'muted'} className="text-[10px]">
                      {m.mode === 'fallback' ? 'Deterministic Fallback' : m.model}
                    </Badge>
                  )}
                </div>
                <div className="whitespace-pre-wrap">{m.content || (streaming ? 'Thinking...' : '')}</div>
              </div>
            ))}
            <div ref={endRef} />
          </CardContent>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendPrompt(input)
            }}
            className="border-t border-border p-3 flex items-center gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about predicted demand, Zone B alerts, or allocation rationale..."
              disabled={streaming}
            />
            {streaming ? (
              <Button
                type="button"
                variant="danger"
                onClick={() => abortRef.current?.abort()}
              >
                <Square className="h-4 w-4" />
                Stop
              </Button>
            ) : (
              <Button type="submit" disabled={!input.trim()}>
                <Send className="h-4 w-4" />
                Send
              </Button>
            )}
          </form>
        </Card>

        {/* Quick Questions & Grounded Rust Snapshot */}
        <div className="lg:col-span-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Quick Operator Prompts</CardTitle>
              <CardDescription>Click to query live validated system context</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {EXAMPLE_PROMPTS.map((q) => (
                <button
                  key={q}
                  onClick={() => sendPrompt(q)}
                  disabled={streaming}
                  className="w-full rounded-lg border border-border bg-background/80 px-3 py-2 text-left text-xs text-muted-foreground hover:border-[#22D3EE]/60 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                Validated Context Guardrails
              </CardTitle>
              <CardDescription>What the Rust proxy injects into every prompt</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <div className="rounded-lg border border-border bg-background/75 p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span>Available Supply</span>
                  <span className="font-mono-num text-foreground">
                    {formatNum(overview?.available_water_supply_m3_hr)} m³/hr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Predicted Demand</span>
                  <span className="font-mono-num text-[#22D3EE]">
                    {formatNum(overview?.total_predicted_demand_m3_hr)} m³/hr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Active Alerts</span>
                  <span className="font-mono-num text-[#F59E0B]">
                    {overview?.active_anomalies_count ?? 0}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-[11px]">
                <Terminal className="h-4 w-4 shrink-0 text-[#22D3EE] mt-0.5" />
                <span>
                  LLM cannot invent sensor values, alter LP constraints, or run SQL queries. All
                  measurements come strictly from Rust engines.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
