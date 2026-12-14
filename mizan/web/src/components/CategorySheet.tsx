import { useState } from 'react';
import { useData, usePrefs } from '../lib/store';
import { Field, ICON_PRESETS, Sheet } from './ui';

export function CategorySheet({ kind: initialKind = 'spend', onClose, onCreated }: { kind?: 'spend' | 'income'; onClose: () => void; onCreated?: (name: string) => void }) {
  const { t } = usePrefs(); const { source, run } = useData();
  const [name, setName] = useState(''); const [icon, setIcon] = useState('tag'); const [kind, setKind] = useState(initialKind); const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const n = name.trim();
    if (!n) return setErr(t('categoryName'));
    const r = await run(() => source.addCategory(n, icon, kind));
    if (r.ok) { onCreated?.(n); onClose(); }
  }
  return (
    <Sheet title={t('newCategory')} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mb-4 flex gap-2">{(['spend', 'income'] as const).map((k) => <button key={k} type="button" className="chip flex-1 justify-center" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(k === 'spend' ? 'spendKind' : 'incomeKind')}</button>)}</div>
        <Field label={t('categoryName')}><input className="field" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <p className="mb-1 text-sm font-medium text-muted">{t('pickIcon')}</p>
        <div className="mb-4 grid grid-cols-6 gap-2">{Object.entries(ICON_PRESETS).map(([k, [Icon, color]]) => (
          <button key={k} type="button" aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)} className="lift grid aspect-square place-items-center rounded-2xl border-2 border-transparent aria-pressed:border-brand"
            style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}><Icon size={22} /></button>))}</div>
        {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary flex-1">{t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Sheet>
  );
}
