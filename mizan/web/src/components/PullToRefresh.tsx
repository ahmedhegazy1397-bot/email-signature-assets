import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';
import { usePrefs } from '../lib/store';

const MAX = 160; // furthest the page can be pulled down (px)
const TRIGGER = MAX * 0.7; // a refresh needs a pull of 70% of that; lighter pulls just spring back
const HOLD = 64; // where the page rests while refreshing
const RESIST = 0.55; // page moves a bit slower than the finger

/**
 * Native-style pull-to-refresh for the installed iPhone app (it has no browser reload gesture).
 * The page content itself follows the finger; an icon sits in the gap it reveals.
 * Starts only at scroll top with no sheet/dialog open, so it never fights scrolling or sheets.
 * Moves are written straight to the DOM so dragging does not re-render the app.
 */
export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const { t } = usePrefs();
  const [busy, setBusy] = useState(false);
  const icon = useRef<HTMLDivElement>(null); const busyRef = useRef(false);
  const cb = useRef(onRefresh); cb.current = onRefresh;

  useEffect(() => {
    let st: { y0: number; x0: number; on: boolean; d: number } | null = null;
    const content = () => document.querySelector<HTMLElement>('[data-ptr-content]');
    const paint = (d: number, animate: boolean) => {
      const c = content(); const i = icon.current; const tr = animate ? 'transform .25s ease, opacity .25s ease' : 'none';
      if (c) { c.style.transition = tr; c.style.transform = d ? `translateY(${d}px)` : ''; }
      if (i) {
        const armed = d >= TRIGGER || busyRef.current;
        i.style.transition = tr; i.style.opacity = String(Math.min(1, d / TRIGGER));
        i.style.transform = `translate(-50%, ${Math.max(0, d / 2 - 20)}px) scale(${armed ? 1 : 0.85})`;
        i.dataset.armed = armed ? '1' : '';
        const svg = i.querySelector('svg'); if (svg) svg.style.transform = busyRef.current ? '' : `rotate(${(d / TRIGGER) * 270}deg)`;
      }
    };
    const start = (e: TouchEvent) => {
      const p = e.touches[0];
      st = busyRef.current || !p || e.touches.length !== 1 || window.scrollY > 0 || document.querySelector('[role="dialog"]') ? null : { y0: p.clientY, x0: p.clientX, on: false, d: 0 };
    };
    const move = (e: TouchEvent) => {
      const p = e.touches[0]; if (!st || !p) return;
      const dy = p.clientY - st.y0; const dx = p.clientX - st.x0;
      if (!st.on) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 6 || window.scrollY > 0) { if (Math.abs(dx) > 10 || dy < -4) st = null; return; }
        st.on = true;
      }
      if (e.cancelable) e.preventDefault();
      st.d = Math.max(0, Math.min(MAX, (dy - 6) * RESIST)); paint(st.d, false);
    };
    const end = () => {
      const s = st; st = null; if (!s?.on) return;
      if (s.d >= TRIGGER) {
        busyRef.current = true; setBusy(true); paint(HOLD, true);
        // Keep the spinner up briefly even when data comes back instantly, so the refresh is visibly acknowledged.
        void Promise.all([cb.current(), new Promise((r) => setTimeout(r, 600))]).finally(() => { busyRef.current = false; setBusy(false); paint(0, true); });
      } else paint(0, true);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end); window.removeEventListener('touchcancel', end);
      paint(0, false);
    };
  }, []);

  // Portalled to <body>: the content wrapper gets transformed, which would otherwise drag a fixed child along with it.
  return createPortal(
    <div ref={icon} className="ptr-icon pointer-events-none fixed top-0 z-40 grid size-10 place-items-center rounded-full bg-surface text-muted shadow" style={{ left: '50%', opacity: 0, transform: 'translate(-50%, 0)', marginTop: 'env(safe-area-inset-top)' }}>
      <RefreshCw size={20} aria-hidden className={busy ? 'animate-spin' : ''} />
      {busy && <span role="status" className="sr-only">{t('refreshing')}</span>}
    </div>,
    document.body,
  );
}
