import { CATEGORIES } from './i18n';
import type { UserCategory } from './types';
export const INCOME_CATS = ['Salary', 'Freelance income', 'Bonuses', 'Other income'];
export const CURRENCIES = ['SAR', 'USD', 'EGP', 'EUR', 'GBP', 'AED', 'KWD', 'QAR', 'BHD', 'OMR'];
/** Built-in categories plus the owner's own, split by kind. */
export function categoryNames(custom: UserCategory[] | undefined, kind: 'spend' | 'income'): string[] {
  const own = (custom ?? []).filter((c) => c.kind === kind).map((c) => c.name);
  const base = kind === 'income' ? INCOME_CATS : CATEGORIES.filter((c) => !INCOME_CATS.includes(c));
  return [...base, ...own.filter((n) => !base.includes(n))];
}
