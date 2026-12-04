const $ = (id) => document.getElementById(id);
const EX1 = 'Purchase\nAmount: SAR 85.50\nMerchant: CARREFOUR\nCard: **1234\nDate: 05/12/2026';
const EX2 = 'عملية شراء\nالمبلغ: ٤٥٫٢٥ SAR\nلدى: ستاربكس\nبطاقة: **١٢٣٤\nالتاريخ: ٠٥/١٢/٢٠٢٦';
function row(dl, k, v) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v ?? '—'; dl.append(dt, dd); }
function badge(text, cls) { const s = document.createElement('span'); s.className = 'badge ' + cls; s.textContent = text; return s; }
function render(res) {
  const out = $('out'); out.replaceChildren();               // textContent only: no HTML injection
  if (res.rejected) { out.append(badge('Rejected: OTP / secret', 'bad'), document.createElement('p')); out.append('This message would never be stored or parsed.'); return; }
  if (res.error) { out.append(badge('Unparseable: ' + res.error, 'bad'), document.createElement('p')); out.append('In the real flow this goes to manual entry.'); return; }
  const p = res.parsed, dl = document.createElement('dl');
  out.append(badge(res.status === 'validated' ? 'Validated' : 'Pending review', res.status === 'validated' ? '' : 'warn'));
  row(dl, 'Type', p.type); row(dl, 'Amount', (p.amountMinor / 100).toFixed(2) + ' ' + p.currency + '  (' + p.amountMinor + ' minor)');
  row(dl, 'Merchant', p.merchant); row(dl, 'Category', p.category); row(dl, 'Card', p.cardLast4 && '**' + p.cardLast4);
  row(dl, 'Date', p.occurredOn); row(dl, 'Confidence', String(p.confidence)); row(dl, 'Review reasons', p.reviewReasons.join(', ') || 'none');
  row(dl, 'Sanitised text', res.sanitised); out.append(dl);
}
$('go').onclick = () => render(MizanPreview.run($('msg').value));
$('ex1').onclick = () => { $('msg').value = EX1; $('go').click(); };
$('ex2').onclick = () => { $('msg').value = EX2; $('go').click(); };
