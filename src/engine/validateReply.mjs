// Adapted from WF02 node 13.
export function validateReply(base, src) {
  let o = src.output;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
  let status = 'ok';
  if (!o || typeof o !== 'object' || Array.isArray(o)) { o = {}; status = 'fallback'; }
  else if (src.ai_status === 'fallback') status = 'fallback';
  const clean = (v, max) => { let s = (typeof v === 'string') ? v : ''; s = s.split('<').join('').split('>').join('').trim(); return s.length > max ? s.slice(0, max) : s; };
  const response = clean(o.response, 1500);
  const issues = [];
  if (status !== 'fallback' && !response) issues.push('EMPTY_RESPONSE');
  if (typeof o.response === 'string' && o.response.length > 1200) issues.push('REPLY_TOO_LONG');
  if (/\b(?:otp|cvv|verification code|one.time (?:code|password)|api key|private key)\b/i.test(response) || /(?:give|provide|send|share|enter|type|confirm).{0,40}(?:password|card number)/i.test(response)) issues.push('UNSAFE_SECRET_REFERENCE');
  if (/(?:password|account|refund|payment).{0,35}(?:was|has been|is now) (?:reset|changed|updated|approved|issued|processed|cancelled)/i.test(response)) issues.push('UNVERIFIED_ACTION');
  if (/\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b/.test(response)) issues.push('SENSITIVE_DATA_IN_REPLY');
  const lower = response.split(String.fromCharCode(8217)).join("'").toLowerCase();
  const bad = ['send me your password', 'send us your password', 'share your password', 'provide your password', 'tell me your password', 'what is your password', 'enter your password here', 'your full card number', 'your cvv', 'your one-time code', 'your verification code'];
  const claims = ['i have processed', 'i have issued', 'i have refunded', 'i have approved', 'i have reset', 'i have updated your', 'i have cancelled', 'i have canceled', 'i have deleted', 'i have changed your', "i've refunded", "i've issued", "i've reset", "i've processed", "i've approved", "i've cancelled", "i've canceled", "i've updated your", "i've changed your", 'refund has been approved', 'refund has been issued', 'has been refunded', 'your refund is approved'];
  const leak = ['system prompt', 'internal note', 'knowledge_base', 'ticket_data', 'my instructions'];
  if (bad.some((p) => lower.indexOf(p) >= 0)) issues.push('REQUESTS_CREDENTIALS');
  if (claims.some((p) => lower.indexOf(p) >= 0)) issues.push('CLAIMS_ACTION_PERFORMED');
  if (leak.some((p) => lower.indexOf(p) >= 0)) issues.push('LEAKS_INTERNAL_INFO');
  let conf = Number(o.confidence);
  if (isNaN(conf)) { conf = 0; if (status === 'ok') status = 'repaired'; }
  conf = Math.min(1, Math.max(0, conf));
  const missing = Array.isArray(o.missing_information) ? o.missing_information.filter((x) => typeof x === 'string').map((x) => clean(x, 200)).slice(0, 5) : [];
  const ai = { response: response, confidence: conf, answer_supported: o.answer_supported_by_knowledge === true, requires_human: o.requires_human === true || status === 'fallback', escalation_reason: clean(o.escalation_reason, 300), missing_information: missing, suggested_next_action: clean(o.suggested_next_action, 300) || 'Review ticket', ai_status: status, validation_issues: issues };
  return ai;
}

