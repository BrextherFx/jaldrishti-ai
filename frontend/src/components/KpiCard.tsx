import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface KpiCardProps {
  title: string
  value: string
  unit?: string
  subtitle?: string
  icon: LucideIcon
  accent?: 'blue' | 'cyan' | 'green' | 'amber' | 'red'
  index?: number
}

const ACCENT_ICON_MAP = {
  blue: 'text-[#38BDF8]',
  cyan: 'text-[#22D3EE]',
  green: 'text-[#4ADE80]',
  amber: 'text-[#FBBF24]',
  red: 'text-[#F87171]',
}

export function KpiCard({
  title,
  value,
  unit,
  subtitle,
  icon: Icon,
  accent = 'blue',
  index = 0,
}: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: index * 0.03 }}
      className="glass-panel rounded-xl p-4 hover:border-[#3F3F46] transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-medium text-[#A1A1AA]">{title}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono-num text-2xl font-semibold tracking-tight text-[#FAFAFA]">
              {value}
            </span>
            {unit && <span className="text-xs font-normal text-[#71717A]">{unit}</span>}
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#18181B]">
          <Icon className={cn('h-4 w-4', ACCENT_ICON_MAP[accent])} />
        </div>
      </div>
      {subtitle && <div className="mt-2 truncate text-[11px] text-[#71717A]">{subtitle}</div>}
    </motion.div>
  )
}
