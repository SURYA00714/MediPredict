import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { Component, forwardRef, type ButtonHTMLAttributes, type ErrorInfo, type ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A58CA] focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none min-h-[40px]',
  {
    variants: {
      variant: {
        primary: 'bg-[#0A58CA] text-white hover:bg-[#084298] shadow-sm',
        secondary: 'bg-white text-[#0F172A] border border-slate-200 hover:bg-slate-50 shadow-sm',
        danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
        ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      },
      size: {
        sm: 'px-3 py-1.5 text-xs min-h-[34px]',
        md: 'px-4 py-2 text-sm',
        lg: 'px-6 py-3 text-base min-h-[46px]',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || isLoading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {isLoading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Safe: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    OK: 'bg-sky-50 text-sky-700 border-sky-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Warning: 'bg-amber-50 text-amber-700 border-amber-200',
    High: 'bg-rose-50 text-rose-700 border-rose-200',
    Critical: 'bg-rose-50 text-rose-700 border-rose-200',
    Expired: 'bg-rose-100 text-rose-800 border-rose-300',
    REORDER: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border',
        styles[status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      )}
    >
      {status}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'neutral' | 'positive' | 'danger';
  icon?: ReactNode;
}) {
  const subColor =
    tone === 'positive' ? 'text-emerald-600' : tone === 'danger' ? 'text-rose-600' : 'text-slate-500';
  const iconBg =
    tone === 'positive'
      ? 'bg-emerald-50 text-emerald-600'
      : tone === 'danger'
      ? 'bg-rose-50 text-rose-600'
      : 'bg-sky-50 text-[#0A58CA]';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm transition-transform duration-150 hover:-translate-y-0.5">
      {icon && (
        <div className={cn('h-9 w-9 rounded-full flex items-center justify-center mb-3', iconBg)}>
          {icon}
        </div>
      )}
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight text-slate-900 font-display">{value}</span>
        {sub && <span className={cn('text-xs font-semibold', subColor)}>{sub}</span>}
      </div>
    </div>
  );
}

export function HeroMetricCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl p-5 bg-gradient-to-br from-[#0A4D8C] to-[#0E7490] text-white shadow-md transition-transform duration-150 hover:-translate-y-0.5">
      <div className="text-xs font-semibold text-sky-100">{label}</div>
      <div className="mt-2 text-2xl font-bold tracking-tight font-display">{value}</div>
      {sub && <div className="mt-2 text-xs text-sky-100/90 font-medium">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center flex flex-col items-center justify-center shadow-sm">
      <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-bold text-rose-900">Unable to load data</h4>
          <p className="text-sm text-rose-700 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </Button>
      )}
    </div>
  );
}

interface EBProps {
  children: ReactNode;
}
interface EBState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<EBProps, EBState> {
  state: EBState = { hasError: false, message: '' };
  static getDerivedStateFromError(err: Error): EBState {
    return { hasError: true, message: err.message };
  }
  componentDidCatch(err: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary:', err, info);
  }
  render() {
    if (this.state.hasError) {
      return <ErrorState message={this.state.message} onRetry={() => this.setState({ hasError: false, message: '' })} />;
    }
    return this.props.children;
  }
}
