import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0EA5E9]/50 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[#0EA5E9] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-[#0284C7]',
        secondary:
          'bg-[#18181B] text-[#FAFAFA] border border-[#27272A] hover:border-[#3F3F46] hover:bg-[#27272A]/60',
        outline:
          'border border-[#27272A] bg-transparent text-[#E4E4E7] hover:bg-[#18181B] hover:border-[#3F3F46]',
        ghost: 'text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]',
        danger: 'bg-[#EF4444]/12 text-[#F87171] border border-[#EF4444]/35 hover:bg-[#EF4444]/20',
        cyan: 'bg-[#22D3EE]/12 text-[#22D3EE] border border-[#22D3EE]/35 hover:bg-[#22D3EE]/20',
      },
      size: {
        default: 'h-8.5 px-3.5 py-1.5',
        sm: 'h-8 rounded-lg px-2.5 text-xs',
        lg: 'h-9.5 rounded-lg px-5 text-sm',
        icon: 'h-8.5 w-8.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'
