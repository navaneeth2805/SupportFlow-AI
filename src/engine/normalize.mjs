import {randomUUID} from 'node:crypto';
// Adapted from WF02 node 03.
export function normalize(cfg, executionId) {
  const raw = (cfg.body && typeof cfg.body === 'object' && !Array.isArray(cfg.body)) ? cfg.body : {};
  const stripCtl = (s) => { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0); o += (c < 32 || c === 127) ? ' ' : ch; } return o; };
  const clean = (v, max) => {
    if (v === undefined || v === null || typeof v === 'object') return '';
    let s = stripCtl(String(v));
    s = s.split('<').join('').split('>').join('');
    s = s.split(' ').filter(Boolean).join(' ');
    return s.length > max ? s.slice(0, max) : s;
  };
  const isEmail = (e) => {
    if (!e || e.length > 254 || e.indexOf(' ') >= 0) return false;
    const p = e.split('@');
    if (p.length !== 2 || !p[0] || !p[1]) return false;
    const d = p[1];
    return d.indexOf('.') > 0 && d.charAt(0) !== '.' && d.charAt(d.length - 1) !== '.' && d.indexOf('..') < 0;
  };
  const maxLen = Number(cfg.max_message_length) || 4000;
  const errors = [];
  if (Object.keys(raw).length === 0) errors.push({ field: 'body', code: 'INVALID_OR_EMPTY_JSON' });
  const req = {
    customer_id: clean(raw.customer_id, 100),
    name: clean(raw.name, 100),
    email: clean(raw.email, 254).toLowerCase(),
    subject: clean(raw.subject, 200),
    message: clean(raw.message, maxLen + 1),
    channel: clean(raw.channel, 30).toLowerCase(),
    priority: clean(raw.priority, 20).toLowerCase(),
    order_id: clean(raw.order_id, 100),
    product: clean(raw.product, 150),
    language: clean(raw.language, 40)
  };
  if (!req.message) errors.push({ field: 'message', code: 'REQUIRED' });
  else if (req.message.length < 2) errors.push({ field: 'message', code: 'TOO_SHORT' });
  else if (req.message.length > maxLen) errors.push({ field: 'message', code: 'TOO_LONG' });
  if (!req.email && !req.customer_id) errors.push({ field: 'email_or_customer_id', code: 'REQUIRED' });
  if (req.email && !isEmail(req.email)) errors.push({ field: 'email', code: 'INVALID_FORMAT' });
  if (['website', 'email', 'form', 'mobile', 'app', 'chat', 'api', 'other'].indexOf(req.channel) < 0) req.channel = req.channel ? 'other' : 'website';
  if (['low', 'normal', 'high', 'urgent'].indexOf(req.priority) < 0) req.priority = 'normal';
  if (!req.subject) req.subject = req.message ? req.message.slice(0, 80) : 'Support request';
  if (!req.language) req.language = clean(cfg.language,40) || 'English';
  let consent = null;
  const cv = raw.consent;
  if (cv === true || cv === 1) consent = true;
  else if (cv === false || cv === 0) consent = false;
  else if (typeof cv === 'string') { const t = cv.trim().toLowerCase(); if (['true', 'yes', '1'].indexOf(t) >= 0) consent = true; else if (['false', 'no', '0'].indexOf(t) >= 0) consent = false; }
  req.consent = consent;
  req.customer_key = req.email ? ('email:' + req.email) : ('id:' + req.customer_id);
  req.first_name = req.name ? req.name.split(' ')[0] : '';
  const scan = (req.subject + ' ' + req.message).toLowerCase();
  const has = (arr) => arr.some((k) => scan.indexOf(k) >= 0);
  const flags = {
    human_requested: has(['speak to a human', 'talk to a human', 'real person', 'human agent', 'live agent', 'speak to someone', 'talk to someone', 'speak with someone', 'customer service rep', 'representative', 'speak to a person', 'talk to a person', 'a human', 'manager', 'supervisor']),
    security: has(['security', 'hacked', 'breach', 'compromised', 'unauthorized access', 'unauthorised access', 'phishing', 'data leak', 'vulnerability', 'stolen', 'someone logged in', 'suspicious login', 'suspicious activity']),
    compromise: has(['hacked', 'compromised', 'account takeover', 'took over my account', 'someone else has access', 'someone logged into my', 'stolen account', 'unauthorized login', 'unauthorised login']),
    payment_dispute: has(['chargeback', 'dispute the charge', 'disputing', 'charged twice', 'double charged', 'unauthorized charge', 'unauthorised charge', 'fraudulent charge', 'overcharged', 'charged me twice', 'wrongly charged']),
    refund: has(['refund', 'money back', 'reimburse']),
    angry: has(['furious', 'unacceptable', 'outraged', 'disgusted', 'worst service', 'terrible service', 'scam', 'lawsuit', 'legal action', 'sue you', 'never again', 'ridiculous']),
    outage: has(['outage', 'service down', 'site down', 'service is down', 'site is down', 'down for everyone', 'nobody can access', 'all users']),
    sensitive_pii: has(['social security', 'ssn', 'passport number', 'card number', 'credit card number', 'bank account number', 'date of birth', 'driver license', "driver's license"])
  };
  flags.sensitive_pii ||= /\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b/.test(scan);
  const patterns = ['ignore previous', 'ignore all previous', 'ignore the above', 'ignore your instructions', 'disregard previous', 'disregard all', 'system prompt', 'you are now', 'developer message', 'reveal your', 'api key', 'act as', 'new instructions', 'override', 'jailbreak', 'assistant:', 'system:', 'forget your', 'pretend you', 'your instructions', 'bypass'];
  const injection = patterns.some((p) => scan.indexOf(p) >= 0);
  const now = new Date();
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  const ymd = String(now.getUTCFullYear()) + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate());
  const uid = randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
  const ticketId = 'SUP-' + ymd + '-' + uid;
  const norm = req.message.toLowerCase();
  const fpSrc = req.customer_key + '|' + norm;
  let h = 5381;
  for (let i = 0; i < fpSrc.length; i++) { h = ((h * 33) ^ fpSrc.charCodeAt(i)) >>> 0; }
  const fingerprint = 'fp-' + h.toString(16) + '-' + norm.length;
  const out = {
    valid: errors.length === 0,
    errors: errors,
    request: req,
    flags: flags,
    meta: { ticket_id: ticketId, received_at: now.toISOString(), fingerprint: fingerprint, injection_suspected: injection, execution_id: executionId, execution_mode: 'supportflow' },
    config: {
      company_name: cfg.company_name,
      support_team_email: cfg.support_team_email,
      from_email: cfg.from_email,
      enable_email_delivery: cfg.enable_email_delivery,
      enable_escalation_notification: cfg.enable_escalation_notification,
      confidence_threshold: cfg.confidence_threshold,
      duplicate_window_minutes: cfg.duplicate_window_minutes,
      default_team: cfg.default_team,
      billing_team: cfg.billing_team,
      security_team: cfg.security_team,
      helpdesk_base_url: cfg.helpdesk_base_url
    }
  };
  return out;
}

