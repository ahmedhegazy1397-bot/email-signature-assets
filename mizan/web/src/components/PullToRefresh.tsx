import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePrefs } from '../lib/store';

const TRIGGER = 72; // px of finger travel (after damping) that arms a refresh
const MAX = 110;

/**
 * Pull-down-to-refresh for the installed iPhone app, which has no browser reload gesture.
 * Starts only when the page is scrolled to the very top and no sheet/dialog is open,
 * so it never fights with scrolling lists or swipe actions inside sheets.
 */
export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const { t } = usePrefs();
  const [pull, setPull] = useState(0); const [busy, setBusy] = useState(false);
  const st = useRef<{ y0: number; x0: number; on: boolean; d: number } | null>(null);
  const busyRef = useRef(false); const cb = useRef(onRefresh); cb.current = onRefresh;

  useEffect(() => {
    const start = (e: TouchEvent) => {
      if (busyRef.current || e.touches.length !== 1 || window.scrollY > 0 || document.querySelector('[role="dialog"]')) { st.current = null; return; }
      const p = e.touches[0]; st.current = p ? { y0: p.clientY, x0: p.clientX, on: false, d: 0 } : null;
    };
    const move = (e: TouchEvent) => {
      const s = st.current; const p = e.touches[0]; if (!s || !p) return;
      const dy = p.clientY - s.y0; const dx = p.clientX - s.x0;
      if (!s.on) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 8 || window.scrollY > 0) { if (Math.abs(dx) > 10 || dy < -4) st.current = null; return; }
        s.on = true;
      }
      if (e.cancelable) e.preventDefault();
      s.d = Math.min(MAX, (dy - 8) * 0.5); setPull(s.d);
    };
    const end = () => {
      const s = st.current; st.current = null; if (!s?.on) return;
      if (s.d >= TRIGGER) {
        busyRef.current = true; setBusy(true); setPull(TRIGGER * 0.75);
        void cb.current().finally(() => { busyRef.current = false; setBusy(false); setPull(0); });
      } else setPull(0);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end); window.removeEventListener('touchcancel', end);
    };
  }, []);

  if (!pull && !busy) return null;
  const armed = pull >= TRIGGER;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center" style={{ transform: `translateY(${pull - 8}px)`, transition: st.current ? 'none' : 'transform .2s ease' }}>
      <div role="status" aria-live="polite" className="safe-t flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-medium text-ink shadow">
        <RefreshCw size={16} aria-hidden className={busy ? 'animate-spin text-brand' : 'text-brand'} style={busy ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
        {busy ? t('refreshing') : armed ? t('releaseRefresh') : t('pullRefresh')}
      </div>
    </div>
  );
}
