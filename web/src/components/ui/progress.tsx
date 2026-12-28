import { cn } from '../../lib/utils';

/** Thin usage meter. Value is clamped to 0-100; the label beside it states the real numbers. */
export function Progress({
  value,
  className,
  tone = 'default',
}: {
  value: number;
  className?: string;
  tone?: 'default' | 'warning';
}) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-secondary', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div
        className={cn('h-full rounded-full transition-all', tone === 'warning' ? 'bg-amber-500' : 'bg-primary')}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
