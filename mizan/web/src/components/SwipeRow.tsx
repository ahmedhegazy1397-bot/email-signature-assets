import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface SwipeAction { key: string; label: string; icon: LucideIcon; color: string; onClick: () => void }

const BTN = 68, GAP = 6;
const OPEN_EVENT = 'mizan:swipe-open';

/**
 * A row that slides sideways to reveal its actions. Swiping toward either side works; the same actions
 * appear on whichever side is uncovered, with the destructive one at the outer edge.
 * Physical left/right is intentional here: the drag axis follows the finger on screen, not the reading direction.
 * Gesture is optional: tapping the row (or Enter on keyboard) still opens it, and that screen has every action too.
 */
export function SwipeRow({ children, actions, label }: { children: ReactNode; actions: SwipeAction[]; label?: string }) {
  const id = useId();
  const width = actions.length * (BTN + GAP) + GAP;
  const [x, setX] = useState(0);
  const [anim, setAnim] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; base: number; axis: 'x' | 'y' | null; moved: boolean; pid: number } | null>(null);
  const suppressClick = useRef(false);

  const snap = useCallback((to: number) => {
    setAnim(true); setX(to);
    if (to !== 0) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
  }, [id]);

  // Only one row open at a time; close when touching anywhere else.
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent).detail !== id) { setAnim(true); setX(0); } };
    window.addEventListener(OPEN_EVENT, other);
    return () => window.removeEventListener(OPEN_EVENT, other);
  }, [id]);
  useEffect(() => {
    if (x === 0) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) { setAnim(true); setX(0); } };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [x]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { sx: e.clientX, sy: e.clientY, base: x, axis: null, moved: false, pid: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (d.axis === 'x') { (e.currentTarget as HTMLElement).setPointerCapture(d.pid); setAnim(false); }
    }
    if (d.axis !== 'x') return;
    d.moved = true;
    let nx = d.base + dx;
    // Rubber-band past the actions' width.
    if (Math.abs(nx) > width) nx = Math.sign(nx) * (width + (Math.abs(nx) - width) * 0.25);
    setX(nx);
  };
  const onPointerUp = () => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved) {
      suppressClick.current = true;
      snap(Math.abs(x) > width * 0.4 ? Math.sign(x) * width : 0);
    }
  };
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) { suppressClick.current = false; e.stopPropagation(); e.preventDefault(); return; }
    if (x !== 0) { e.stopPropagation(); e.preventDefault(); snap(0); }
  };

  const open = x !== 0;
  const run = (a: SwipeAction) => { setAnim(true); setX(0); a.onClick(); };
  // Destructive action sits at the outer edge on both sides.
  const right = actions; const left = [...actions].reverse();
  const group = (list: SwipeAction[], side: 'left' | 'right') => (
    <div className="swipe-actions" dir="ltr" style={{ [side]: 0, paddingInline: GAP, visibility: (side === 'right' ? x > 0 : x < 0) ? 'hidden' : undefined }} aria-hidden={!open || (side === 'right' ? x > 0 : x < 0)}>
      {list.map((a) => { const Icon = a.icon; return (
        <button key={a.key} type="button" tabIndex={open ? 0 : -1} className="swipe-btn" style={{ background: a.color }} onClick={() => run(a)} aria-label={label ? `${a.label}: ${label}` : a.label}>
          <Icon size={20} aria-hidden /><span>{a.label}</span></button>); })}
    </div>
  );
  return (
    <div ref={ref} className="swipe-row">
      {group(right, 'right')}{group(left, 'left')}
      <div className={`swipe-content ${anim ? 'animating' : ''}`} style={{ transform: `translateX(${x}px)` }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClickCapture={onClickCapture}
        onTransitionEnd={() => setAnim(false)}>
        {children}
      </div>
    </div>
  );
}
