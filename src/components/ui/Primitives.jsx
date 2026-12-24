import React from 'react';
import { cn } from '../../utils/cn';

const BUTTON_VARIANTS = {
  primary:
    'bg-primary text-primary-foreground shadow-primary-glow hover:bg-[#AD1924] active:scale-[0.98] disabled:bg-surface-high disabled:text-ink-muted disabled:shadow-none',
  secondary:
    'bg-obsidian text-white hover:bg-obsidian-elevated active:scale-[0.98] disabled:opacity-50',
  tonal:
    'bg-primary-container text-primary-on-container hover:bg-primary hover:text-white active:scale-[0.98]',
  outline:
    'border border-outline bg-surface-lowest text-ink hover:border-ink/40 hover:bg-surface-low active:scale-[0.98]',
  ghost:
    'text-ink-muted hover:bg-surface-low hover:text-ink active:scale-[0.98]',
  glass:
    'border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/18 active:scale-[0.98]',
};

const BUTTON_SIZES = {
  sm: 'min-h-9 px-3.5 text-xs gap-1.5 rounded-full',
  md: 'min-h-11 px-5 text-sm gap-2 rounded-full',
  lg: 'min-h-12 px-7 text-base gap-2.5 rounded-full',
  icon: 'size-11 rounded-full p-0',
};

export const Button = React.forwardRef(
  ({ variant = 'primary', size = 'md', className, type = 'button', children, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-all duration-200 ease-m3-emphasized select-none disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        BUTTON_SIZES[size] || BUTTON_SIZES.md,
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
);
Button.displayName = 'Button';

const BADGE_VARIANTS = {
  primary: 'bg-primary text-primary-foreground',
  tonal: 'bg-primary-container text-primary-on-container',
  gold: 'bg-gold-soft text-[#7C5A18] border border-gold/25',
  neutral: 'bg-surface-low text-ink-muted border border-outline-variant',
  dark: 'bg-white/10 text-white/90 border border-white/15 backdrop-blur-md',
};

export const Badge = ({ variant = 'neutral', className, children }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold leading-none',
      BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral,
      className
    )}
  >
    {children}
  </span>
);

export const Separator = ({ className }) => (
  <div role="separator" className={cn('h-px w-full bg-outline-variant', className)} />
);

export const EmptyState = ({ icon: Icon, title, description, actionLabel, onAction }) => (
  <div className="tonal-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
    {Icon && (
      <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-surface-low text-ink-muted">
        <Icon className="size-8 stroke-[1.75]" />
      </div>
    )}
    <h3 className="text-xl font-bold tracking-tight text-ink">{title}</h3>
    {description && (
      <p className="mt-2 max-w-md text-sm leading-6 text-ink-muted">{description}</p>
    )}
    {actionLabel && onAction && (
      <Button variant="primary" size="md" onClick={onAction} className="mt-6">
        {actionLabel}
      </Button>
    )}
  </div>
);

export const ProductCardSkeleton = () => (
  <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest">
    <div className="aspect-[4/3] w-full animate-pulse bg-surface-container" />
    <div className="flex flex-col gap-2.5 p-3 sm:p-4">
      <div className="h-3 w-1/3 animate-pulse rounded-full bg-surface-container" />
      <div className="h-4 w-5/6 animate-pulse rounded-full bg-surface-container" />
      <div className="h-4 w-2/3 animate-pulse rounded-full bg-surface-container" />
      <div className="mt-2 h-10 w-full animate-pulse rounded-full bg-surface-container sm:h-11" />
    </div>
  </div>
);

