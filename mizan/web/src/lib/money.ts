/** Money helpers. All amounts are integer minor units (2 decimals). No floating-point arithmetic on money. */
export function parseAmountToMinor(input: string): number | null {
  const s = input.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/[,٬\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [i = '0', d = ''] = s.split('.');
  const minor = Number(i) * 100 + Number(d.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

export function formatMoney(minor: number, currency: string, locale: string, opts: { sign?: boolean; bare?: boolean } = {}): string {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  // Split into whole/fraction as integers so formatting never depends on float division of the full value.
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  const nf = new Intl.NumberFormat(locale, { minimumIntegerDigits: 1, useGrouping: true });
  const nf2 = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });
  const dec = new Intl.NumberFormat(locale).formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.';
  const sign = neg ? '-' : opts.sign ? '+' : '';
  return `${sign}${nf.format(whole)}${dec}${nf2.format(frac)}${opts.bare ? '' : ` ${currency}`}`;
}

/** Minor units -> plain editable text such as "93.75" (integer math only). */
export function minorToInput(minor: number): string { const a = Math.abs(minor); return `${Math.trunc(a / 100)}.${String(a % 100).padStart(2, '0')}`; }

/** Like parseAmountToMinor but allows zero and a leading minus (a balance, e.g. a credit card that is owed). */
export function parseBalanceToMinor(input: string): number | null {
  const s = input.trim().replace(/^[-−‎‏]+/, (m) => (m.includes('-') || m.includes('−') ? '-' : ''));
  const neg = s.startsWith('-'); const body = neg ? s.slice(1) : s;
  if (/^[0٠]+([.٫,][0٠]{1,2})?$/.test(body.trim())) return 0;
  const v = parseAmountToMinor(body);
  return v === null ? null : neg ? -v : v;
}
