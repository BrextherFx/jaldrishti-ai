import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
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
  blue: 'text-sky-500',
  cyan: 'text-cyan-500',
  green: 'text-emerald-500',
  amber: 'text-amber-500',
  red: 'text-red-500',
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
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: index * 0.025 }}
    >
      <Card className="@container/card h-full">
        <CardHeader>
          <CardDescription>{title}</CardDescription>
          <CardTitle className="font-mono-num text-2xl font-semibold tabular-nums">
            {value}{' '}
            {unit && <span className="text-xs font-normal text-muted-foreground">{unit}</span>}
          </CardTitle>
          <CardAction>
            <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted/60">
              <Icon className={cn('size-4', ACCENT_ICON_MAP[accent])} />
            </div>
          </CardAction>
        </CardHeader>
        {subtitle && (
          <CardFooter className="text-xs text-muted-foreground">
            <span className="truncate">{subtitle}</span>
          </CardFooter>
        )}
      </Card>
    </motion.div>
  )
}
