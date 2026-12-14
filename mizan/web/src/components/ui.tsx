import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ArrowLeftRight, Banknote, Baby, Bike, Bus, Car, Clapperboard, Code, Coffee, CreditCard, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, House, Laptop, Music, PawPrint, Phone, Plane, Scissors, Shirt, ShoppingBag, ShoppingBasket, ShieldCheck, Sparkles, Tag, Trophy, Undo2, Utensils, Wallet, Wrench, X, Zap, Gamepad2, BookOpen, Briefcase, Gem, Hammer, Pill, Wifi, Inbox, Trash2, Scale, type LucideIcon } from 'lucide-react';
import { usePrefs, useData } from '../lib/store';
import { INFLOW, NEUTRAL } from '../lib/analytics';

/** Icons the owner can pick for a custom category. */
export const ICON_PRESETS: Record<string, [LucideIcon, string]> = {
  tag: [Tag, '#64748B'], 'paw-print': [PawPrint, '#B8860B'], gift: [Gift, '#EC4899'], plane: [Plane, '#3B82F6'], dumbbell: [Dumbbell, '#E4572E'], music: [Music, '#8B5CF6'],
  gamepad: [Gamepad2, '#6366F1'], book: [BookOpen, '#0EA5A4'], baby: [Baby, '#F97316'], shirt: [Shirt, '#8B5CF6'], scissors: [Scissors, '#EC4899'], wrench: [Wrench, '#64748B'],
  phone: [Phone, '#3B82F6'], wifi: [Wifi, '#0EA5A4'], pill: [Pill, '#EC4899'], gem: [Gem, '#D9B55E'], briefcase: [Briefcase, '#1FA67A'], hammer: [Hammer, '#B8860B'],
  trophy: [Trophy, '#EAB308'], sparkles: [Sparkles, '#F97316'], bus: [Bus, '#3B82F6'], school: [GraduationCap, '#6366F1'],
};
const ICONS: Record<string, [LucideIcon, string]> = {
  Groceries: [ShoppingBasket, '#1FA67A'], Cafes: [Coffee, '#B8860B'], 'Food Delivery': [Bike, '#E4572E'], Restaurants: [Utensils, '#E4572E'],
  Fuel: [Fuel, '#3B82F6'], Transportation: [Car, '#3B82F6'], Utilities: [Zap, '#EAB308'], Shopping: [ShoppingBag, '#8B5CF6'], Electronics: [Laptop, '#6366F1'],
  Healthcare: [HeartPulse, '#EC4899'], Insurance: [ShieldCheck, '#0EA5A4'], Rent: [House, '#0EA5A4'], Housing: [House, '#0EA5A4'], Entertainment: [Clapperboard, '#F97316'],
  Travel: [Plane, '#3B82F6'], 'Personal care': [Scissors, '#EC4899'], Gifts: [Gift, '#EC4899'], Education: [GraduationCap, '#6366F1'], Subscriptions: [Music, '#8B5CF6'],
  'Entertainment Subscriptions': [Clapperboard, '#F97316'], 'Software Subscriptions': [Code, '#6366F1'], Installments: [CreditCard, '#64748B'],
  Salary: [Wallet, '#1FA67A'], 'Other income': [Wallet, '#1FA67A'], 'Freelance income': [Briefcase, '#1FA67A'], Bonuses: [Trophy, '#EAB308'], Cash: [Banknote, '#16A34A'],
  Transfer: [ArrowLeftRight, '#64748B'], 'Balance adjustment': [Scale, '#64748B'], Refund: [Undo2, '#1FA67A'], 'Credit card payment': [CreditCard, '#64748B'],
};
export const PALETTE = ['#1FA67A', '#D9B55E', '#3B82F6', '#8B5CF6', '#F97316', '#EC4899', '#64748B', '#0EA5A4'];

export function CategoryIcon({ category, size = 44 }: { category: string | null; size?: number }) {
  const { snap } = useData();
  const custom = snap?.categories.find((c) => c.name === category);
  const [Icon, color] = (custom && ICON_PRESETS[custom.icon]) || ICONS[category ?? ''] || [Tag, '#64748B'];
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-2xl" style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
      <Icon size={size * 0.5} strokeWidth={2} />
    </span>
  );
}

export function Donut({ rows, total, active, onSelect, center }: { rows: Array<{ category: string; minor: number }>; total: number; active: number; onSelect: (i: number) => void; center: ReactNode }) {
  const r = 70, c = 2 * Math.PI * r, gap = rows.length > 1 ? 4 : 0;
  let offset = 0;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[260px]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label="Spending by category">
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="26" />
        {total > 0 && rows.map((row, i) => {
          const len = Math.max(0, (row.minor / total) * c - gap); const el = (
            <circle key={row.category} cx="100" cy="100" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth={i === active ? 30 : 26} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
              strokeLinecap="butt" className="cursor-pointer transition-all" opacity={active === i ? 1 : 0.9} onClick={() => onSelect(i)} />); offset += (row.minor / total) * c; return el; })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>
    </div>
  );
}

export function Progress({ pct, tone = 'brand' }: { pct: number; tone?: 'brand' | 'neg' }) {
  return (
    <div className="hatch h-3.5 w-full overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: tone === 'neg' ? 'var(--neg)' : 'var(--brand)' }} />
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = usePrefs(); const id = useId(); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    // Focus the dialog itself: auto-focusing an input would pop the keyboard on phones.
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="sheet outline-none rise safe-b max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-surface px-5 pb-5 pt-2 shadow-2xl md:max-w-md md:rounded-[28px] md:pt-5">
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line md:hidden" />
        <div className="mb-4 flex items-center justify-between"><h2 id={id} className="text-lg font-bold">{title}</h2>
          <button className="btn btn-ghost !min-h-10 !px-2.5" onClick={onClose} aria-label={t('close')}><X size={18} aria-hidden /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="mb-3 block"><span className="mb-1 block text-sm font-medium text-muted">{label}</span>{children}</label>;
}

export function Skeleton({ className = '' }: { className?: string }) { return <div aria-hidden className={`skeleton rounded-2xl ${className}`} />; }
export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="grid gap-4">
      <Skeleton className="h-44 !rounded-[28px]" />
      <div className="grid grid-cols-2 gap-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
      <div className="card divide-y divide-line px-4">{[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 py-3"><Skeleton className="size-11 shrink-0" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/5 !rounded-full" /><Skeleton className="h-3 w-3/5 !rounded-full" /></div><Skeleton className="h-4 w-16 !rounded-full" /></div>))}</div>
    </div>
  );
}

export function Empty({ text, action, icon: Icon = Inbox }: { text: string; action?: ReactNode; icon?: LucideIcon }) {
  return <div className="card grid place-items-center gap-3 p-8 text-center text-muted"><span className="grid size-14 place-items-center rounded-full bg-surface2 text-muted"><Icon size={26} aria-hidden /></span><p className="max-w-xs text-pretty">{text}</p>{action}</div>;
}

/** Confirmation for destructive actions: names the object and the consequence, safe option is easy to reach. */
export function ConfirmSheet({ title, confirmLabel, busy, onConfirm, onClose, children }: { title: string; confirmLabel: string; busy?: boolean; onConfirm: () => void; onClose: () => void; children: ReactNode }) {
  const { t } = usePrefs();
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="mb-5">{children}</div>
      <div className="grid gap-2">
        <button className="btn btn-danger-solid" disabled={busy} onClick={onConfirm}><Trash2 size={18} aria-hidden />{busy ? t('deleting') : confirmLabel}</button>
        <button className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button>
      </div>
    </Sheet>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-11 w-full items-center justify-between gap-3 text-start">
      <span className="font-medium">{label}</span><span aria-hidden className="switch" aria-checked={checked} />
    </button>
  );
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warn' | 'neg' | 'brand' }) {
  const color = { muted: 'var(--muted)', warn: 'var(--warn)', neg: 'var(--neg)', brand: 'var(--brand)' }[tone];
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>{children}</span>;
}

export function TxRow({ tx, accountName, onClick }: { tx: import('../lib/types').Tx; accountName?: string; onClick?: () => void }) {
  const { t, money, locale } = usePrefs();
  const inflow = INFLOW.has(tx.type); const neutral = NEUTRAL.has(tx.type);
  const cat = tx.category ?? (tx.type === 'expense' ? 'Uncategorized' : tx.type);
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date((tx.occurredOn ?? tx.receivedAt.slice(0, 10)) + 'T12:00:00Z'));
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper onClick={onClick} className={`flex w-full items-center gap-3 py-3 text-start ${onClick ? 'cursor-pointer' : ''}`}>
      <CategoryIcon category={tx.category ?? (tx.type === 'cash_withdrawal' ? 'Cash' : null)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold"><bdi>{tx.merchant ?? t(tx.type === 'expense' ? 'expense' : tx.type)}</bdi></p>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span>{t(cat)}</span><span aria-hidden>·</span><span>{date}</span>{accountName && <><span aria-hidden>·</span><bdi className="truncate">{accountName}</bdi></>}
          {tx.status === 'pending_review' && <Badge tone="warn">{t('pending')}</Badge>}
          {tx.possibleDuplicate && <Badge tone="neg">{t('duplicate')}</Badge>}
          {tx.originalMinor !== undefined && <Badge tone="brand">{money(tx.originalMinor, tx.originalCurrency!, { bare: false })} → {t('fxConverted')}</Badge>}
        </p>
      </div>
      <p className={`num shrink-0 font-bold ${neutral ? 'text-muted' : inflow ? 'text-pos' : 'text-ink'}`} dir="ltr">{money(inflow ? tx.amountMinor : -tx.amountMinor, tx.currency, { sign: inflow })}</p>
    </Wrapper>
  );
}

/** Visual category choice: icon tiles in a radio group instead of a long native list. */
export function CategoryPicker({ value, options, onChange, label, extra }: { value: string; options: string[]; onChange: (v: string) => void; label: string; extra?: ReactNode }) {
  const { t } = usePrefs(); const id = useId();
  return (
    <fieldset className="mb-3">
      <legend id={id} className="mb-1.5 block text-sm font-medium text-muted">{label}</legend>
      <div role="radiogroup" aria-labelledby={id} className="grid max-h-[212px] grid-cols-4 gap-1.5 overflow-y-auto rounded-2xl bg-surface2 p-1.5 sm:grid-cols-5">
        {options.map((c) => { const on = value === c; return (
          <button key={c} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? '' : c)}
            className={`flex min-h-[78px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-medium leading-tight transition-[background-color,box-shadow] ${on ? 'bg-surface text-ink shadow ring-2 ring-brand' : 'text-muted hover:bg-surface/60'}`}>
            <CategoryIcon category={c} size={34} /><span className="line-clamp-2">{t(c)}</span></button>); })}
      </div>
      {extra}
    </fieldset>
  );
}
