import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dicts, type Lang } from './i18n';
import { formatMoney } from './money';
import type { DataSource, Snapshot } from './types';

/* ---------------- preferences ---------------- */
export interface Prefs { lang: Lang; theme: 'system' | 'light' | 'dark'; numerals: 'latn' | 'arab'; privacy: boolean }
const DEFAULT: Prefs = { lang: 'ar', theme: 'system', numerals: 'latn', privacy: false };
function loadPrefs(): Prefs { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem('mizan_prefs') ?? '{}') }; } catch { return DEFAULT; } }

interface PrefsCtx { prefs: Prefs; set: (p: Partial<Prefs>) => void; t: (k: string) => string; money: (minor: number, cur: string, o?: { sign?: boolean; bare?: boolean }) => string; locale: string; num: (n: number) => string }
const PrefsContext = createContext<PrefsCtx>(null!);
export const usePrefs = () => useContext(PrefsContext);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const set = useCallback((p: Partial<Prefs>) => setPrefs((c) => { const n = { ...c, ...p }; localStorage.setItem('mizan_prefs', JSON.stringify(n)); return n; }), []);
  useEffect(() => {
    document.documentElement.lang = prefs.lang; document.documentElement.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr';
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A2A21' : '#0A3B2C'); };
    apply(); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, [prefs.lang, prefs.theme]);
  const locale = `${prefs.lang === 'ar' ? 'ar-SA' : 'en-US'}-u-nu-${prefs.numerals}`;
  const value = useMemo<PrefsCtx>(() => ({
    prefs, set, locale,
    t: (k) => dicts[prefs.lang][k] ?? dicts.en[k] ?? k,
    money: (m, c, o) => (prefs.privacy ? '••••' : formatMoney(m, c, locale, o)),
    num: (n) => new Intl.NumberFormat(locale).format(n),
  }), [prefs, set, locale]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

/* ---------------- data ---------------- */
interface DataCtx {
  source: DataSource; snap: Snapshot | null; loading: boolean; error: string | null; refresh: () => Promise<void>;
  run: <T>(fn: () => Promise<T>) => Promise<{ ok: true; value: T } | { ok: false }>; toast: Toast | null; flash: (m: string, tone?: Toast['tone']) => void;
}
export interface Toast { text: string; tone: 'ok' | 'error' }
const DataContext = createContext<DataCtx>(null!);
export const useData = () => useContext(DataContext);

export function DataProvider({ source, children }: { source: DataSource; children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flash = useCallback((m: string, tone: Toast['tone'] = 'ok') => { setToast({ text: m, tone }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 6000 : 3500); }, []);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setSnap(await source.load()); setError(null); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setLoading(false); }
  }, [source]);
  useEffect(() => { void refresh(); }, [refresh]);
  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    try { const value = await fn(); await refresh(); return { ok: true as const, value }; } catch (e) { flash(e instanceof Error ? e.message : String(e), 'error'); return { ok: false as const }; }
  }, [refresh, flash]);
  const value = useMemo(() => ({ source, snap, loading, error, refresh, run, toast, flash }), [source, snap, loading, error, refresh, run, toast, flash]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

/* ---------------- hash router ---------------- */
export function useRoute() {
  const parse = () => { const h = window.location.hash.replace(/^#/, '') || '/'; const [path = '/', q = ''] = h.split('?'); return { path, params: new URLSearchParams(q) }; };
  const [r, setR] = useState(parse);
  useEffect(() => { const f = () => setR(parse()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (to: string) => { window.location.hash = to; };
