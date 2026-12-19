import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CommandLayout } from '@/components/layout/CommandLayout'
import { TooltipProvider } from '@/components/ui/controls'
import { useLiveWebSocket } from '@/hooks/useLiveWebSocket'
import { AiAssistantPage } from '@/pages/AiAssistantPage'
import { AllocationPage } from '@/pages/AllocationPage'
import { AnomaliesPage } from '@/pages/AnomaliesPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { EnergyPage } from '@/pages/EnergyPage'
import { ForecastingPage } from '@/pages/ForecastingPage'
import { LeakLocalizationPage } from '@/pages/LeakLocalizationPage'
import { MonitoringPage } from '@/pages/MonitoringPage'
import { NetworkMapPage } from '@/pages/NetworkMapPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useJalFlowStore } from '@/stores/useJalFlowStore'

function AppShell() {
  const loadInitialData = useJalFlowStore((s) => s.loadInitialData)
  const error = useJalFlowStore((s) => s.error)

  useLiveWebSocket()

  useEffect(() => {
    loadInitialData()
  }, [loadInitialData])

  return (
    <CommandLayout>
      {error && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FECACA]">
          <span>Backend Connection Error: {error}</span>
          <button
            onClick={() => loadInitialData()}
            className="rounded bg-[#EF4444]/20 px-2.5 py-1 font-semibold hover:bg-[#EF4444]/30 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/map" element={<NetworkMapPage />} />
        <Route path="/forecasting" element={<ForecastingPage />} />
        <Route path="/anomalies" element={<AnomaliesPage />} />
        <Route path="/leaks" element={<LeakLocalizationPage />} />
        <Route path="/energy" element={<EnergyPage />} />
        <Route path="/allocation" element={<AllocationPage />} />
        <Route path="/ai-assistant" element={<AiAssistantPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </CommandLayout>
  )
}

export default function App() {
  return (
    <TooltipProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </TooltipProvider>
  )
}
