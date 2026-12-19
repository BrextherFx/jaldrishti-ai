import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#0EA5E9]/35 bg-[#0EA5E9]/12 text-[#38BDF8]',
        cyan: 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#22D3EE]',
        success: 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#4ADE80]',
        warning: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]',
        danger: 'border-[#EF4444]/35 bg-[#EF4444]/10 text-[#F87171]',
        muted: 'border-[#27272A] bg-[#18181B] text-[#A1A1AA]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
