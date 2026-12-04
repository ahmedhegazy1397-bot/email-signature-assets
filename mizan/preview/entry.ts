import { parseMessage, reviewStatus } from '../supabase/functions/_shared/parser.ts';
import { isOtpMessage, sanitizeMessage } from '../supabase/functions/_shared/sanitize.ts';
(globalThis as any).MizanPreview = { run(msg: string) {
  if (isOtpMessage(msg)) return { rejected: 'otp' };
  const clean = sanitizeMessage(msg); const r = parseMessage(clean);
  return r.ok ? { sanitised: clean, parsed: r, status: reviewStatus(r) } : { sanitised: clean, error: r.code };
} };
