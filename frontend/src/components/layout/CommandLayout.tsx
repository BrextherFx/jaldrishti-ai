import { useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Droplets,
  FileText,
  Gauge,
  LayoutDashboard,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Sun,
  TrendingUp,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn, formatShortTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/monitoring', label: 'Live Monitoring', icon: Activity },
  { to: '/map', label: 'Water Network Map', icon: MapIcon },
  { to: '/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
  { to: '/allocation', label: 'Water Allocation', icon: Sliders },
]

const DIAGNOSTICS_NAV = [
  { to: '/anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { to: '/leaks', label: 'Leak Localization', icon: Crosshair },
  { to: '/energy', label: 'SolarFlow Energy', icon: Sun },
  { to: '/ai-assistant', label: 'AI Assistant', icon: Bot },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function CommandLayout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [notifOpen, setNotifOpen] = useState(false)
  const [navSearch, setNavSearch] = useState('')

  const overview = useJalFlowStore((s) => s.overview)
  const energyOverview = useJalFlowStore((s) => s.energyOverview)
  const aiStatus = useJalFlowStore((s) => s.aiStatus)
  const wsConnected = useJalFlowStore((s) => s.wsConnected)
  const sidebarCollapsed = useJalFlowStore((s) => s.sidebarCollapsed)
  const setSidebarCollapsed = useJalFlowStore((s) => s.setSidebarCollapsed)
  const toggleSimulation = useJalFlowStore((s) => s.toggleSimulation)
  const controlScenario = useJalFlowStore((s) => s.controlScenario)
  const resetSimulation = useJalFlowStore((s) => s.resetSimulation)

  const activeAlerts =
    overview?.recent_alerts.filter((a) => a.status === 'open' || a.status === 'investigating') ?? []
  const suspectedLeaksCount = overview?.hydraulics?.suspected_leaks_count ?? 0
  const lowBatteryAlerts = energyOverview?.low_battery_alerts_count ?? 0

  const q = navSearch.trim().toLowerCase()
  const filteredPrimary = useMemo(
    () => (q ? PRIMARY_NAV.filter((n) => n.label.toLowerCase().includes(q)) : PRIMARY_NAV),
    [q],
  )
  const filteredDiagnostics = useMemo(
    () => (q ? DIAGNOSTICS_NAV.filter((n) => n.label.toLowerCase().includes(q)) : DIAGNOSTICS_NAV),
    [q],
  )

  const renderNavLink = (item: (typeof PRIMARY_NAV)[number]) => {
    const Icon = item.icon
    const active = location.pathname === item.to
    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={cn(
          'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
          active
            ? 'bg-[#18181B] text-[#FAFAFA] border border-[#27272A] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
            : 'text-[#A1A1AA] border border-transparent hover:bg-[#18181B]/60 hover:text-[#FAFAFA]',
        )}
      >
        <Icon
          className={cn(
            'h-4 w-4 shrink-0 transition-colors',
            active ? 'text-[#22D3EE]' : 'text-[#71717A] group-hover:text-[#FAFAFA]',
          )}
        />
        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        {!sidebarCollapsed && item.to === '/anomalies' && activeAlerts.length > 0 && (
          <span className="ml-auto rounded-full border border-[#EF4444]/35 bg-[#EF4444]/15 px-1.5 py-0.2 font-mono-num text-[10px] font-semibold text-[#F87171]">
            {activeAlerts.length}
          </span>
        )}
        {!sidebarCollapsed && item.to === '/leaks' && suspectedLeaksCount > 0 && (
          <span className="ml-auto rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-1.5 py-0.2 font-mono-num text-[10px] font-semibold text-[#FBBF24]">
            {suspectedLeaksCount}
          </span>
        )}
        {!sidebarCollapsed && item.to === '/energy' && lowBatteryAlerts > 0 && (
          <span className="ml-auto rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-1.5 py-0.2 font-mono-num text-[10px] font-semibold text-[#FBBF24]">
            {lowBatteryAlerts}
          </span>
        )}
      </NavLink>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#09090B] text-[#FAFAFA]">
      {/* Unslop Obsidian Navigation Rail */}
      <motion.aside
        animate={{ width: sidebarCollapsed ? 72 : 248 }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        className="sticky top-0 z-30 flex h-screen shrink-0 flex-col border-r border-[#27272A] bg-[#09090B]"
      >
        <div className="flex h-14 items-center justify-between border-b border-[#27272A] px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#18181B] text-[#22D3EE]">
              <Droplets className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-[#FAFAFA]">
                  JalFlow AI
                </div>
                <div className="truncate text-[11px] text-[#71717A]">
                  Butibori Municipal Grid
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="rounded-md p-1 text-[#71717A] hover:bg-[#18181B] hover:text-[#FAFAFA] cursor-pointer"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Clean Sidebar Filter Input (Ember / Unslop inspired) */}
        {!sidebarCollapsed && (
          <div className="px-3 pt-3">
            <div className="relative flex items-center">
              <Search className="absolute left-2.5 h-3.5 w-3.5 text-[#71717A]" />
              <input
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Filter modules..."
                className="h-8 w-full rounded-lg border border-[#27272A] bg-[#111114] pl-8 pr-2 text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#0EA5E9] focus:outline-none"
              />
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          <div className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                Operations
              </div>
            )}
            {filteredPrimary.map(renderNavLink)}
          </div>

          <div className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                Diagnostics & Intelligence
              </div>
            )}
            {filteredDiagnostics.map(renderNavLink)}
          </div>
        </nav>

        {/* Quiet System Telemetry Footer */}
        <div className="border-t border-[#27272A] p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-lg border border-[#27272A] bg-[#111114] px-3 py-2.5 text-[11px]">
              <div className="flex items-center justify-between text-[#FAFAFA] font-medium">
                <span>PS 1.2 · Synthetic Mode</span>
                <span className="font-mono-num text-[10px] text-[#22D3EE]">
                  T+{overview?.simulation.tick_count ?? 0}
                </span>
              </div>
              <p className="mt-1 text-[#71717A] leading-snug">
                Simulated telemetry only. Not verified municipal sensor readings.
              </p>
            </div>
          ) : (
            <div className="flex justify-center">
              <span className="h-2 w-2 rounded-full bg-[#22D3EE]" />
            </div>
          )}
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Crisp Single-Row Top Command Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#27272A] bg-[#09090B]/95 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-sm font-semibold tracking-tight text-[#FAFAFA]">
              Butibori Water Command
            </span>
            <Badge variant="cyan">SYNTHETIC DATA</Badge>
            <span className="hidden xl:inline text-xs text-[#71717A] whitespace-nowrap">
              Deterministic Rust Analytics
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant={overview?.simulation.shortage_mode ? 'danger' : 'secondary'}
              onClick={() =>
                controlScenario({
                  shortage_mode: !(overview?.simulation.shortage_mode ?? false),
                  shortage_factor: 0.62,
                })
              }
              title="Toggle 38% supply shortage demonstration scenario"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {overview?.simulation.shortage_mode ? 'Shortage Active' : 'Shortage Demo'}
              </span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              onClick={toggleSimulation}
              title="Pause or resume synthetic telemetry generation"
            >
              {overview?.simulation.running ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span className="hidden xl:inline">Live Sim</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[#22C55E]" />
                  <span className="hidden xl:inline">Paused</span>
                </>
              )}
            </Button>

            <Button
              size="icon"
              variant="ghost"
              onClick={resetSimulation}
              title="Reset synthetic simulation dataset"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>

            <div className="hidden xl:flex items-center gap-2 border-l border-[#27272A] pl-2">
              <Badge variant={wsConnected ? 'success' : 'warning'}>
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    wsConnected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]',
                  )}
                />
                {wsConnected ? 'WS Live' : 'Reconnecting'}
              </Badge>
              <Badge
                variant={aiStatus?.connected ? 'default' : 'muted'}
                className="cursor-pointer"
                onClick={() => navigate('/ai-assistant')}
              >
                {aiStatus?.connected ? aiStatus.active_model : 'LLM Fallback'}
              </Badge>
            </div>

            <div className="hidden sm:flex shrink-0 whitespace-nowrap items-center rounded-lg border border-[#27272A] bg-[#111114] px-2.5 py-1 font-mono-num text-xs text-[#22D3EE]">
              {formatShortTime(overview?.simulation.simulated_clock)} IST
            </div>

            <div className="relative">
              <Button
                size="icon"
                variant="secondary"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="System Notifications"
              >
                <Bell className="h-4 w-4" />
                {activeAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#EF4444] font-mono-num text-[10px] font-bold text-white">
                    {activeAlerts.length}
                  </span>
                )}
              </Button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-80 rounded-xl border border-[#27272A] bg-[#111114] p-3 shadow-2xl z-50"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-[#27272A] pb-2">
                      <span className="text-xs font-semibold">Investigation Alerts</span>
                      <button
                        onClick={() => {
                          setNotifOpen(false)
                          navigate('/anomalies')
                        }}
                        className="text-[11px] text-[#22D3EE] hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {activeAlerts.length === 0 ? (
                        <div className="py-4 text-center text-xs text-[#71717A]">
                          No open investigation alerts.
                        </div>
                      ) : (
                        activeAlerts.slice(0, 5).map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-[#27272A] bg-[#09090B] p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#FAFAFA] truncate">
                                {a.zone_name ?? a.zone_id}
                              </span>
                              <Badge
                                variant={
                                  a.severity === 'critical'
                                    ? 'danger'
                                    : a.severity === 'high'
                                      ? 'warning'
                                      : 'cyan'
                                }
                              >
                                {a.severity}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] text-[#A1A1AA]">
                              {a.description}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
