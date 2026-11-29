// Email a document to a client: POST /api/documents/:id/send
// The editor sends the rendered A4 page; Browser Rendering prints it to a PDF (the same Chromium
// print as Print / PDF), and Resend delivers it with a KingMaker-branded email around your message.
// Config: RESEND_API_KEY (secret), EMAIL_DOMAIN (var), BROWSER (binding); sender details in settings.email.

import puppeteer from '@cloudflare/puppeteer';
import { bad, body, json } from './util.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const list = (v: unknown) => String(v ?? '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);

// ---------- PDF ----------

async function renderPdf(env: Env, request: Request, pageHtml: string): Promise<Uint8Array> {
  const css = await Promise.all(['/css/admin.css', '/css/doc.css'].map(p =>
    env.ASSETS.fetch(new Request(new URL(p, request.url))).then(r => r.text())));
  const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap">
<style>${css.join('\n')}</style></head><body style="background:#fff;margin:0"><main class="page">${pageHtml}</main></body></html>`;
  const browser = await puppeteer.launch(env.BROWSER);
  try {
    const page = await browser.newPage();
    // 'load', not 'networkidle0': the remote browser's network never goes fully idle.
    await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
    // Wait for Geist to finish loading, but never more than 5 s (falls back to system fonts).
    await page.evaluate('Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 5000))])');
    return await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- Email layout (KingMaker: ink, white, one gold dot) ----------

const C = { page: '#F4F4F4', ink: '#0A0A0A', text: '#333333', muted: '#6B6B6B', line: '#E5E5E5', gold: '#C9A24A', white: '#FFFFFF' };
const SANS = "'Geist','Helvetica Neue',Helvetica,Arial,sans-serif";
const MONO = "'Geist Mono',ui-monospace,Menlo,Consolas,monospace";
const LOGO = 'https://thekingmakerstudio.com/assets/brand/png/kingmaker-logo-white-1200.png';

const paras = (t: string) => esc(t).split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`).join('');
const label = (t: string) => `<div style="margin:24px 0 8px;font-family:${MONO};font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:${C.muted}">${esc(t)}</div>`;
const facts = (r: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${r.map(([a, b], i) => {
  const last = i === r.length - 1;
  return `<tr><td style="padding:9px 0;border-top:1px solid ${C.line};color:${C.muted}">${esc(a)}</td><td align="right" style="padding:9px 0;border-top:1px solid ${C.line};color:${C.ink};font-weight:${last ? 700 : 500};white-space:nowrap">${esc(b)}</td></tr>`;
}).join('')}</table>`;

interface Company { legalName?: string; tradingAs?: string; regNo?: string; website?: string; signoff?: string }

export function layout(o: { preheader: string; eyebrow: string; title: string; message: string; facts: [string, string][]; extra?: { label: string; text: string }; filename: string; co: Company }) {
  const co = o.co;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
    <tr><td style="background:${C.ink};padding:26px 30px 22px;border-radius:14px 14px 0 0">
      <img src="${LOGO}" width="150" alt="KingMaker" style="display:block;width:150px;height:auto;border:0">
      <div style="margin-top:18px;font-family:${MONO};font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#9A9A9A">${esc(o.eyebrow)}</div>
      <div style="margin-top:6px;font-family:${SANS};font-size:28px;line-height:1.15;font-weight:600;color:#FFFFFF;letter-spacing:-.01em">${esc(o.title)}<span style="color:${C.gold}">.</span></div>
    </td></tr>
    <tr><td style="background:${C.white};padding:28px 30px 30px;border:1px solid ${C.line};border-top:0;border-radius:0 0 14px 14px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.text}">
      ${paras(o.message)}
      ${o.facts.length ? label('At a glance') + facts(o.facts) : ''}
      ${o.extra?.text ? label(o.extra.label) + `<div style="font-size:14px;color:${C.ink};line-height:1.7">${esc(o.extra.text).replace(/\n/g, '<br>')}</div>` : ''}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr>
        <td style="background:${C.page};border:1px solid ${C.line};border-radius:10px;padding:12px 16px;font-size:13.5px;color:${C.ink}">
          <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${C.gold};margin-right:8px"></span>Attached: <b>${esc(o.filename)}</b>
        </td></tr></table>
      <p style="margin:24px 0 0">${esc(co.signoff || 'The KingMaker Studio').replace(/\n/g, '<br>')}</p>
    </td></tr>
    <tr><td align="center" style="padding:20px 10px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted}">
      ${esc(co.legalName || '')} t/a ${esc(co.tradingAs || 'KingMaker')}, Reg. No. ${esc(co.regNo || '')}<br>
      <a href="https://${esc(co.website || 'thekingmakerstudio.com')}" style="color:${C.muted}">${esc(co.website || 'thekingmakerstudio.com')}</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

function textVersion(o: { title: string; message: string; facts: [string, string][]; extra?: { label: string; text: string }; filename: string; co: Company }) {
  return [
    o.message, '',
    ...(o.facts.length ? ['At a glance', ...o.facts.map(([a, b]) => `${a}: ${b}`), ''] : []),
    ...(o.extra?.text ? [o.extra.label, o.extra.text, ''] : []),
    `Attached: ${o.filename}`, '',
    o.co.signoff || 'The KingMaker Studio', o.co.website || '',
  ].join('\n');
}

// ---------- Send ----------

export async function sendDocument(id: string, request: Request, env: Env): Promise<Response> {
  const apiKey = (env.RESEND_API_KEY ?? '').trim().replace(/^["']|["']$/g, '');
  if (!apiKey) return bad('Email isn’t set up yet: add the RESEND_API_KEY secret (see _admin/README.md).', 503);
  if (!env.BROWSER) return bad('PDF rendering isn’t available (BROWSER binding missing).', 503);

  const b = await body<any>(request);
  if (!b) return bad('Expected JSON');
  const doc = await env.DB.prepare('SELECT type, number FROM documents WHERE id = ?').bind(id).first<{ type: string; number: string }>();
  if (!doc) return bad('Document not found', 404);

  const to = list(b.to), cc = list(b.cc);
  if (!to.length) return bad('Add at least one email address.');
  const badAddr = [...to, ...cc].find(a => !EMAIL_RE.test(a));
  if (badAddr) return bad(`“${badAddr}” doesn’t look like an email address.`);
  if (to.length + cc.length > 10) return bad('Send to 10 addresses at most.');
  const subject = String(b.subject ?? '').trim().slice(0, 200);
  const message = String(b.message ?? '').trim().slice(0, 5000);
  if (!subject) return bad('Add a subject.');
  if (typeof b.pageHtml !== 'string' || b.pageHtml.length < 50 || b.pageHtml.length > 2_000_000) return bad('The document page is missing.');
  const filename = String(b.filename || `${doc.number}.pdf`).replace(/[\\/:*?"<>|]+/g, '').slice(0, 120);
  const factRows: [string, string][] = Array.isArray(b.facts)
    ? b.facts.filter((r: unknown) => Array.isArray(r) && r.length === 2).slice(0, 8).map((r: unknown[]) => [String(r[0]).slice(0, 60), String(r[1]).slice(0, 120)])
    : [];
  const extra = b.extra && typeof b.extra.text === 'string' && b.extra.text.trim()
    ? { label: String(b.extra.label || '').slice(0, 60), text: String(b.extra.text).slice(0, 1000) } : undefined;
  const rows = (await env.DB.prepare(`SELECT key, value FROM settings WHERE key IN ('company', 'email')`).all<{ key: string; value: string }>()).results;
  const get = (k: string) => { const r = rows.find(x => x.key === k); return r ? JSON.parse(r.value) : {}; };
  const em = get('email');
  const domain = (env.EMAIL_DOMAIN || 'thekingmakerstudio.com').toLowerCase();
  const fromAddress = String(em.fromAddress || '').trim().toLowerCase();
  if (!EMAIL_RE.test(fromAddress) || !fromAddress.endsWith('@' + domain))
    return bad(`The sender address in Settings > Email must end in @${domain}.`);
  const fromName = String(em.fromName || 'KingMaker').replace(/[<>"]/g, '').trim() || 'KingMaker';
  const from = `${fromName} <${fromAddress}>`;
  const co: Company = { ...get('company'), signoff: String(em.signoff || '').slice(0, 300) };
  const replyTo = EMAIL_RE.test(String(em.replyTo || '').trim()) ? String(em.replyTo).trim() : '';
  const bcc = b.copyMe && replyTo ? [replyTo] : [];

  let pdf: Uint8Array;
  try { pdf = await renderPdf(env, request, b.pageHtml); }
  catch (e) {
    console.error(JSON.stringify({ evt: 'pdf_failed', id, error: String(e) }));
    return bad('Couldn’t make the PDF just now. Try again in a minute.', 502);
  }

  const parts = { title: String(b.title || doc.number).slice(0, 80), message, facts: factRows, extra, filename, co };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      // One send per dialog: a double-click or retry never emails the client twice.
      'Idempotency-Key': `doc-send/${id}/${String(b.sendId || '').slice(0, 64)}`,
    },
    body: JSON.stringify({
      from, to, ...(cc.length ? { cc } : {}), ...(bcc.length ? { bcc } : {}),
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html: layout({ ...parts, preheader: message.split('\n')[0].slice(0, 140), eyebrow: `${doc.number}` }),
      text: textVersion(parts),
      attachments: [{ filename, content: base64(pdf) }],
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    console.error(JSON.stringify({ evt: 'doc_email_failed', id, status: res.status, body: detail }));
    let msg = 'The email didn’t send.';
    try { msg = JSON.parse(detail).message || msg; } catch { /* keep generic */ }
    return bad(msg, 502);
  }
  const sent = await res.json().catch(() => ({})) as { id?: string };
  console.log(JSON.stringify({ evt: 'doc_emailed', id, number: doc.number, to: to.length, cc: cc.length, resend: sent.id }));
  return json({ ok: true, to, cc, pdfBytes: pdf.length });
}
