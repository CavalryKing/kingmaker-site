// What goes around the PDF when a document is emailed: subject, title, the default message
// (you can edit it before sending) and a short "at a glance" table per document type.

import { firstName, longDate, money } from '../ui.js';
import { TYPES } from './registry.js';
import { computeTotals } from './common.js';

const TITLES = {
  audit: 'Your online presence audit', proposal: 'Your proposal', quote: 'Your quote', agreement: 'Your service agreement',
  onboarding: 'Getting to know your business', invoice: 'Your invoice', handover: 'Your hand-over pack', consent: 'Sharing your story',
};

/** Who the document is addressed to (first name), from the page or the client. */
function who(doc, ctx) {
  const d = doc.data || {};
  return firstName(d.billName || d.client || d.a?.owner || ctx.client?.name || '');
}

export async function emailInfo(doc, ctx) {
  const T = TYPES[doc.type], d = doc.data || {};
  const name = who(doc, ctx);
  const hi = name ? `Hi ${name},` : 'Hi,';
  let facts = [], extra = null, line = '';

  switch (doc.type) {
    case 'invoice': {
      const t = computeTotals(d);
      facts = [['Invoice', doc.number], ['Issued', longDate(d.date)], ['Due', d.due || 'On receipt'],
        [t.depPct ? `${t.depPct}% deposit due` : 'Amount due', money(t.due)]];
      if (t.due > 0) {
        extra = { label: 'Pay by EFT', text: d.bank || '' };
        line = `Here's invoice ${doc.number}${d.project ? ` for ${d.project.replace(/\s+—\s*$/, '')}` : ''}. The amount due is ${money(t.due)}. Please pay by EFT using ${doc.number} as the reference; the bank details are below and on the PDF.`;
      } else line = `Here's invoice ${doc.number} for your records. Nothing is due on this one.`;
      break;
    }
    case 'quote': {
      const t = computeTotals({ ...d, depositPct: 0 });
      const dep = Math.round(t.total * (Number(d.depositPct) || 0)) / 100;
      facts = [['Quote', doc.number], ['Total', money(t.total)], [`${d.depositPct}% deposit to start`, money(dep)], ['Valid until', longDate(d.validUntil)]];
      line = `Here's your quote, ${doc.number}. It's valid until ${longDate(d.validUntil)}. Just reply “yes” to accept and I'll send the deposit invoice.`;
      break;
    }
    case 'proposal': {
      const { money2 } = await import('./proposal.js');
      const m = money2(d);
      facts = [['Package', `${d.pkgName} package`], ...(d.addons?.length ? [['Add-ons', String(d.addons.length)]] : []), ['Your price', money(m.final)], ['Valid until', longDate(d.validUntil)]];
      line = `Here's my proposal for ${d.biz || 'your business'}: what we'll build, the timeline and the investment. It's valid until ${longDate(d.validUntil)}. Any questions, just reply to this email.`;
      break;
    }
    case 'audit': {
      const { score } = await import('./audit.js');
      const s = score(d);
      facts = [['Business', d.biz || ''], ...(s != null ? [['Overall score', `${s} / 100`]] : [])];
      line = `Here's the Online Presence Audit I put together for ${d.biz || 'your business'}, with the three fixes I'd make first. Happy to walk you through it in 20 minutes, no obligation.`;
      break;
    }
    case 'agreement':
      facts = [['Agreement', doc.number], ['Date', longDate(d.date)]];
      line = `Here's our service agreement. It sets out what we'll build, the timeline, payments and who owns what. Please read it, sign the last page and reply with a photo or scan.`;
      break;
    case 'onboarding':
      line = `Welcome to KingMaker! Here's the onboarding questionnaire. Fill in what you can and send it back with your photos and logo within 7 days of our Sit-down. Please don't send passwords by email; we'll share those safely.`;
      break;
    case 'handover':
      line = `It's hand-over day! Attached is your Hand-over Pack: everything we built, where every login lives and how to update your prices. Passwords are coming separately, not in this PDF. Thank you for building with us.`;
      break;
    case 'consent':
      line = `Would you be happy for me to share your story? This form lets you choose exactly what I may show and where. Tick what you're comfortable with, sign it and reply with a photo. You can change your mind any time.`;
      break;
  }
  const label = T.label.replace('Online Presence Audit', 'Online Presence Audit');
  return {
    subject: `${label} ${doc.number} from KingMaker`,
    title: TITLES[doc.type] || label,
    message: `${hi}\n\n${line}`,
    facts, extra,
  };
}
