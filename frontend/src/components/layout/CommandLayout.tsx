import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  ChevronRight,
  ChevronsUpDown,
  Crosshair,
  Droplets,
  FileText,
  Gauge,
  LayoutDashboard,
  Map as MapIcon,
  Moon,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Settings,
  Sliders,
  Sun,
  TrendingUp,
  Waves,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { cn, formatShortTime } from '@/lib/utils'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

const MUNICIPAL_NETWORKS = [
  {
    id: 'all',
    name: 'Butibori Parishad',
    plan: 'PS 1.2 · 8-Zone Grid',
    icon: Droplets,
    route: '/dashboard',
  },
  {
    id: 'midc',
    name: 'MIDC Phase I & II',
    plan: 'Industrial Corridor',
    icon: Waves,
    route: '/map',
  },
  {
    id: 'solar',
    name: 'SolarFlow Telemetry',
    plan: '8 ESP32 Solar Nodes',
    icon: Sun,
    route: '/energy',
  },
]

const PAGE_META: Record<string, { title: string; group: string }> = {
  '/dashboard': { title: 'Dashboard', group: 'Home' },
  '/monitoring': { title: 'Live Monitoring', group: 'Operations' },
  '/map': { title: 'Water Network Map', group: 'Operations' },
  '/forecasting': { title: 'Demand Forecasting', group: 'Water Intelligence' },
  '/allocation': { title: 'Water Allocation', group: 'Water Intelligence' },
  '/anomalies': { title: 'Anomaly Detection', group: 'Water Intelligence' },
  '/leaks': { title: 'Leak Localization', group: 'Water Intelligence' },
  '/energy': { title: 'SolarFlow Energy', group: 'Energy & AI' },
  '/ai-assistant': { title: 'AI Assistant', group: 'Energy & AI' },
  '/reports': { title: 'Reports & Exports', group: 'Documents' },
  '/settings': { title: 'System Settings', group: 'System' },
}

export function CommandLayout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [notifOpen, setNotifOpen] = useState(false)
  const [activeNetwork, setActiveNetwork] = useState(MUNICIPAL_NETWORKS[0])

  const overview = useJalFlowStore((s) => s.overview)
  const energyOverview = useJalFlowStore((s) => s.energyOverview)
  const aiStatus = useJalFlowStore((s) => s.aiStatus)
  const wsConnected = useJalFlowStore((s) => s.wsConnected)
  const theme = useJalFlowStore((s) => s.theme)
  const toggleTheme = useJalFlowStore((s) => s.toggleTheme)
  const toggleSimulation = useJalFlowStore((s) => s.toggleSimulation)
  const controlScenario = useJalFlowStore((s) => s.controlScenario)
  const resetSimulation = useJalFlowStore((s) => s.resetSimulation)

  // Ensure HTML class matches store theme on mount
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const activeAlerts =
    overview?.recent_alerts.filter((a) => a.status === 'open' || a.status === 'investigating') ?? []
  const suspectedLeaksCount = overview?.hydraulics?.suspected_leaks_count ?? 0
  const lowBatteryAlerts = energyOverview?.low_battery_alerts_count ?? 0
  const meta = PAGE_META[location.pathname] ?? { title: 'Dashboard', group: 'JalFlow AI' }

  const isIntelRoute = ['/forecasting', '/allocation', '/anomalies', '/leaks'].includes(
    location.pathname,
  )

  return (
    <SidebarProvider>
      <Sidebar variant="inset" collapsible="icon">
        {/* Sidebar-07 Team/Municipality Switcher Header */}
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <activeNetwork.icon className="size-4" />
                    </div>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">{activeNetwork.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {activeNetwork.plan}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-60 rounded-lg"
                  align="start"
                  side="right"
                  sideOffset={4}
                >
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    Municipal Networks (Synthetic)
                  </DropdownMenuLabel>
                  {MUNICIPAL_NETWORKS.map((net) => (
                    <DropdownMenuItem
                      key={net.id}
                      onClick={() => {
                        setActiveNetwork(net)
                        navigate(net.route)
                      }}
                      className="gap-2 p-2"
                    >
                      <div className="flex size-6 items-center justify-center rounded-md border border-border">
                        <net.icon className="size-3.5 shrink-0" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">{net.name}</span>
                        <span className="text-[10px] text-muted-foreground">{net.plan}</span>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          {/* Dashboard-01 Primary Quick Action + Core Group */}
          <SidebarGroup>
            <SidebarGroupLabel>Home</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/dashboard'}
                  tooltip="Dashboard"
                >
                  <NavLink to="/dashboard">
                    <LayoutDashboard />
                    <span>Dashboard</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/monitoring'}
                  tooltip="Live Monitoring"
                >
                  <NavLink to="/monitoring">
                    <Activity />
                    <span>Live Monitoring</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/map'}
                  tooltip="Water Network Map"
                >
                  <NavLink to="/map">
                    <MapIcon />
                    <span>Water Network Map</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>

          {/* Sidebar-07 & Sidebar-03 Collapsible Nested Water Intelligence Group */}
          <SidebarGroup>
            <SidebarGroupLabel>Water Intelligence</SidebarGroupLabel>
            <SidebarMenu>
              <Collapsible asChild defaultOpen={true} className="group/collapsible">
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      isActive={isIntelRoute}
                      tooltip="Analytics & Diagnostics"
                    >
                      <Sliders />
                      <span>Analytics &amp; Physics</span>
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          asChild
                          isActive={location.pathname === '/forecasting'}
                        >
                          <NavLink to="/forecasting">
                            <TrendingUp />
                            <span>Demand Forecasting</span>
                          </NavLink>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          asChild
                          isActive={location.pathname === '/allocation'}
                        >
                          <NavLink to="/allocation">
                            <Sliders />
                            <span>Water Allocation</span>
                          </NavLink>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          asChild
                          isActive={location.pathname === '/anomalies'}
                          className="whitespace-nowrap"
                        >
                          <NavLink to="/anomalies">
                            <AlertTriangle />
                            <span className="truncate">Anomalies</span>
                            {activeAlerts.length > 0 && (
                              <span className="ml-auto shrink-0 rounded-full bg-red-500/15 px-1.5 font-mono-num text-[10px] font-semibold text-red-500">
                                {activeAlerts.length}
                              </span>
                            )}
                          </NavLink>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          asChild
                          isActive={location.pathname === '/leaks'}
                          className="whitespace-nowrap"
                        >
                          <NavLink to="/leaks">
                            <Crosshair />
                            <span className="truncate">Leak Pinpoint</span>
                            {suspectedLeaksCount > 0 && (
                              <span className="ml-auto shrink-0 rounded-full bg-amber-500/15 px-1.5 font-mono-num text-[10px] font-semibold text-amber-500">
                                {suspectedLeaksCount}
                              </span>
                            )}
                          </NavLink>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            </SidebarMenu>
          </SidebarGroup>

          {/* Documents, SolarFlow & Local AI Group */}
          <SidebarGroup>
            <SidebarGroupLabel>Energy &amp; Documents</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/energy'}
                  tooltip="SolarFlow Energy"
                >
                  <NavLink to="/energy">
                    <Sun />
                    <span>SolarFlow Energy</span>
                    {lowBatteryAlerts > 0 && (
                      <span className="ml-auto rounded-full bg-amber-500/15 px-1.5 font-mono-num text-[10px] font-semibold text-amber-500">
                        {lowBatteryAlerts}
                      </span>
                    )}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/ai-assistant'}
                  tooltip="AI Assistant"
                >
                  <NavLink to="/ai-assistant">
                    <Bot />
                    <span>JalFlow Assistant</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/reports'}
                  tooltip="Reports"
                >
                  <NavLink to="/reports">
                    <FileText />
                    <span>Reports</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>

          {/* Bottom Secondary Settings Group */}
          <SidebarGroup className="mt-auto">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location.pathname === '/settings'}
                  tooltip="Settings"
                >
                  <NavLink to="/settings">
                    <Settings />
                    <span>Settings</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>

        {/* Sidebar-07 / Dashboard-01 Operator Profile Footer */}
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted font-mono-num text-xs font-semibold">
                      BN
                    </div>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">Municipal Operator</span>
                      <span className="truncate text-xs text-muted-foreground">
                        PS 1.2 · Tick #{overview?.simulation.tick_count ?? 0}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56 rounded-lg" side="right" align="end">
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    JalFlow Workspace
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => navigate('/settings')}>
                    <Settings className="size-4" />
                    System &amp; LM Studio Settings
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/reports')}>
                    <FileText className="size-4" />
                    Export Municipal Reports
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={toggleTheme}>
                    {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
                    Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={resetSimulation} variant="destructive">
                    <RotateCcw className="size-4" />
                    Reset Synthetic Telemetry
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {/* Main Inset Content Shell (Dashboard-01 + Sidebar-07) */}
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden md:block">
                  <BreadcrumbLink
                    href="/dashboard"
                    onClick={(e) => {
                      e.preventDefault()
                      navigate('/dashboard')
                    }}
                  >
                    {meta.group}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{meta.title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <Badge variant="cyan" className="ml-1 hidden sm:inline-flex">
              SYNTHETIC DATA
            </Badge>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant={overview?.simulation.shortage_mode ? 'danger' : 'outline'}
              onClick={() =>
                controlScenario({
                  shortage_mode: !(overview?.simulation.shortage_mode ?? false),
                  shortage_factor: 0.62,
                })
              }
              title="Toggle 38% supply shortage demonstration scenario"
            >
              <Gauge className="size-3.5" />
              <span className="hidden lg:inline">
                {overview?.simulation.shortage_mode ? 'Shortage Active' : 'Shortage Demo'}
              </span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={toggleSimulation}
              title="Pause or resume synthetic telemetry generation"
            >
              {overview?.simulation.running ? (
                <>
                  <Pause className="size-3.5 text-cyan-500" />
                  <span className="hidden xl:inline">Live Sim</span>
                </>
              ) : (
                <>
                  <Play className="size-3.5 text-emerald-500" />
                  <span className="hidden xl:inline">Paused</span>
                </>
              )}
            </Button>

            <div className="hidden xl:flex items-center gap-1.5 border-l border-border pl-1.5">
              <Badge variant={wsConnected ? 'success' : 'warning'}>
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    wsConnected ? 'bg-emerald-500' : 'bg-amber-500',
                  )}
                />
                {wsConnected ? 'WS Live' : 'Reconnecting'}
              </Badge>
              <Badge
                variant={aiStatus?.connected ? 'outline' : 'muted'}
                className="cursor-pointer"
                onClick={() => navigate('/ai-assistant')}
              >
                {aiStatus?.connected ? aiStatus.active_model : 'LLM Fallback'}
              </Badge>
            </div>

            <div className="hidden sm:flex shrink-0 whitespace-nowrap items-center rounded-md border border-border bg-muted/50 px-2 py-1 font-mono-num text-xs text-foreground">
              {formatShortTime(overview?.simulation.simulated_clock)} IST
            </div>

            <Button
              size="icon"
              variant="outline"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <div className="relative">
              <Button
                size="icon"
                variant="outline"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="System Notifications"
              >
                <Bell className="size-4" />
                {activeAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-destructive font-mono-num text-[10px] font-bold text-white">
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
                    className="absolute right-0 mt-2 w-80 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl z-50"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
                      <span className="text-xs font-semibold">Investigation Alerts</span>
                      <button
                        onClick={() => {
                          setNotifOpen(false)
                          navigate('/anomalies')
                        }}
                        className="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {activeAlerts.length === 0 ? (
                        <div className="py-4 text-center text-xs text-muted-foreground">
                          No open investigation alerts.
                        </div>
                      ) : (
                        activeAlerts.slice(0, 5).map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-border bg-background p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium truncate">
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
                            <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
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

            <Button size="sm" onClick={() => navigate('/allocation')} className="hidden md:inline-flex">
              <PlusCircle className="size-3.5" />
              Optimise
            </Button>
          </div>
        </header>

        <div className="flex flex-1 flex-col @container/main">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            className="flex flex-1 flex-col gap-4 p-4 lg:p-6"
          >
            {children}
          </motion.div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
