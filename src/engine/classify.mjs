// Adapted from WF02 node 09.
export function classify(base, src) {
  let o = src.output;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
  let status = 'ok';
  if (!o || typeof o !== 'object' || Array.isArray(o)) { o = {}; status = 'fallback'; }
  else if (src.ai_status === 'fallback') status = 'fallback';
  const INT = ['ACCOUNT_ACCESS', 'BILLING', 'PAYMENT', 'REFUND', 'ORDER_STATUS', 'PRODUCT_INFORMATION', 'TECHNICAL_ISSUE', 'BUG_REPORT', 'FEATURE_REQUEST', 'GENERAL_QUESTION', 'COMPLAINT', 'SECURITY_ISSUE', 'OTHER'];
  const pick = (v, allowed, d) => { const s = String(v === undefined || v === null ? '' : v).trim(); const u = allowed === INT ? s.toUpperCase() : s.toLowerCase(); if (allowed.indexOf(u) >= 0) return u; if (status === 'ok') status = 'repaired'; return d; };
  const txt = (v, max, d) => { let s = (typeof v === 'string') ? v : ''; s = s.split('<').join('').split('>').join('').trim(); if (!s) return d; return s.length > max ? s.slice(0, max) : s; };
  const f = base.flags;
  const text = (base.request.subject + ' ' + base.request.message).toLowerCase();
  const has = (arr) => arr.some((k) => text.indexOf(k) >= 0);
  let intent = pick(o.intent, INT, 'OTHER');
  if (status === 'fallback') {
    if (has(['password', 'log in', 'login', 'sign in', 'locked out', 'cannot access my account', "can't access my account"])) intent = 'ACCOUNT_ACCESS';
    else if (has(['refund', 'money back'])) intent = 'REFUND';
    else if (has(['invoice', 'billing', 'subscription', 'receipt'])) intent = 'BILLING';
    else if (has(['charge', 'payment', 'card'])) intent = 'PAYMENT';
    else if (has(['order', 'shipping', 'delivery', 'tracking'])) intent = 'ORDER_STATUS';
    else if (has(['bug', 'crash', 'error', 'not working', 'broken'])) intent = 'TECHNICAL_ISSUE';
    else if (has(['feature', 'would be great if', 'suggest'])) intent = 'FEATURE_REQUEST';
    else intent = 'OTHER';
  }
  let sentiment = pick(o.sentiment, ['positive', 'neutral', 'negative', 'angry'], 'neutral');
  let urgency = pick(o.urgency, ['low', 'medium', 'high', 'critical'], 'medium');
  let conf = Number(o.confidence);
  if (isNaN(conf)) { conf = 0; if (status === 'ok') status = 'repaired'; }
  conf = Math.min(1, Math.max(0, conf));
  const overrides = [];
  if ((f.security || f.compromise) && intent !== 'SECURITY_ISSUE') { intent = 'SECURITY_ISSUE'; overrides.push('intent->SECURITY_ISSUE'); }
  if (!f.security && !f.compromise && f.payment_dispute && ['PAYMENT', 'BILLING', 'REFUND'].indexOf(intent) < 0) { intent = 'PAYMENT'; overrides.push('intent->PAYMENT'); }
  if (f.angry && sentiment !== 'angry') { sentiment = 'angry'; overrides.push('sentiment->angry'); }
  if ((f.compromise || f.outage) && urgency !== 'critical') { urgency = 'critical'; overrides.push('urgency->critical'); }
  const classification = { intent: intent, sentiment: sentiment, urgency: urgency, summary: txt(o.summary, 300, 'No summary available'), requires_human: o.requires_human === true || status === 'fallback', reason: txt(o.reason, 300, ''), confidence: conf, ai_status: status, overrides: overrides };
  return classification;
}

