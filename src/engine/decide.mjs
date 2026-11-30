// Adapted from WF02 node 14.
export function decide(c) {
  const cfg = c.config; const f = c.flags; const cl = c.classification; const ar = c.ai_response; const kb = c.kb; const cu = c.customer; const meta = c.meta; const rq = c.request;
  const thr = Number(cfg.confidence_threshold) || 0.75;
  const now = new Date().toISOString();
  const reasons = [];
  const add = (code) => { if (reasons.indexOf(code) < 0) reasons.push(code); };
  if (cl.ai_status === 'fallback' || ar.ai_status === 'fallback') add('AI_UNAVAILABLE');
  if (!(ar.confidence >= thr)) add('LOW_CONFIDENCE');
  if (cl.ai_status !== 'fallback' && cl.confidence < 0.5) add('LOW_CLASSIFICATION_CONFIDENCE');
  if (kb.hits === 0) add('NO_KNOWLEDGE_FOUND');
  else if (ar.answer_supported !== true) add('ANSWER_NOT_SUPPORTED_BY_KNOWLEDGE');
  if (ar.validation_issues.length > 0) add('RESPONSE_FAILED_VALIDATION');
  if (f.human_requested) add('CUSTOMER_REQUESTED_HUMAN');
  if (cl.requires_human === true && cl.ai_status !== 'fallback') add('CLASSIFIER_REQUIRES_HUMAN');
  if (ar.requires_human === true && ar.ai_status !== 'fallback') add('AI_REQUIRES_HUMAN');
  if (cl.intent === 'SECURITY_ISSUE' || f.security) add('SECURITY_INCIDENT');
  if (f.compromise) add('ACCOUNT_COMPROMISE');
  if (f.payment_dispute) add('PAYMENT_DISPUTE');
  if (cl.urgency === 'critical' || f.outage) add('CRITICAL_URGENCY');
  if (cl.intent === 'REFUND' || f.refund) add('REFUND_REQUIRES_AUTHORIZATION');
  if (cl.sentiment === 'angry') add('HIGHLY_DISSATISFIED');
  if (cl.intent === 'COMPLAINT') add('COMPLAINT');
  if (f.sensitive_pii) add('SENSITIVE_PERSONAL_INFORMATION');
  if (meta.injection_suspected) add('PROMPT_INJECTION_SUSPECTED');
  const sameIntentOpen = (cu.open_tickets || []).filter((t) => t.intent === cl.intent).length;
  if (sameIntentOpen >= 2) add('REPEATED_ISSUE');
  const has = (arr) => arr.some((r) => reasons.indexOf(r) >= 0);
  const escalate = reasons.length > 0;
  let priority = 'medium';
  if (has(['SECURITY_INCIDENT', 'ACCOUNT_COMPROMISE', 'CRITICAL_URGENCY'])) priority = 'critical';
  else if (has(['PAYMENT_DISPUTE', 'REPEATED_ISSUE', 'HIGHLY_DISSATISFIED', 'COMPLAINT']) || cl.urgency === 'high') priority = 'high';
  else if (['GENERAL_QUESTION', 'PRODUCT_INFORMATION', 'FEATURE_REQUEST'].indexOf(cl.intent) >= 0 && cl.urgency === 'low') priority = 'low';
  if (rq.priority === 'urgent' && (priority === 'low' || priority === 'medium')) priority = 'high';
  let team = cfg.default_team || 'Support';
  if (has(['SECURITY_INCIDENT', 'ACCOUNT_COMPROMISE'])) team = cfg.security_team || 'Security';
  else if (['BILLING', 'PAYMENT', 'REFUND'].indexOf(cl.intent) >= 0 || has(['PAYMENT_DISPUTE', 'REFUND_REQUIRES_AUTHORIZATION'])) team = cfg.billing_team || 'Billing';
  const status = escalate ? 'WAITING_FOR_HUMAN' : 'AI_RESPONDED';
  const forwardMsg = 'Your request has been forwarded to our support team.';
  const customerText = escalate ? forwardMsg : ar.response;
  const aiStatus = (cl.ai_status === 'fallback' || ar.ai_status === 'fallback') ? 'fallback' : ((cl.ai_status === 'repaired' || ar.ai_status === 'repaired') ? 'repaired' : 'ok');
  const wouldEmail = cfg.enable_email_delivery === true && !!cfg.from_email && rq.channel === 'email' && !!rq.email;
  const ticket = {
    ticket_id: meta.ticket_id, customer_key: rq.customer_key, customer_id: rq.customer_id, customer_name: rq.name, customer_email: rq.email,
    subject: rq.subject, original_message: rq.message, channel: rq.channel, language: rq.language, order_id: rq.order_id, product: rq.product,
    detected_intent: cl.intent, sentiment: cl.sentiment, urgency: cl.urgency, priority: priority, confidence: ar.confidence, ai_summary: cl.summary,
    response: customerText, status: status, escalation_reason: reasons.join(', '), assigned_team: escalate ? team : '', assigned_agent: '',
    kb_sources: kb.sources.join(', '), ai_status: aiStatus, injection_suspected: meta.injection_suspected, message_fingerprint: meta.fingerprint,
    email_status: wouldEmail ? 'pending' : 'not_applicable', crm_status: 'data_table_fallback', created_at: meta.received_at, updated_at: now, resolved_at: '', interaction_count: 1
  };
  const customerRow = {
    customer_key: rq.customer_key, customer_id: rq.customer_id || cu.existing_customer_id, email: rq.email, name: rq.name || cu.existing_name,
    consent: rq.consent === null ? cu.existing_consent : rq.consent, first_seen_at: cu.first_seen_at || meta.received_at, last_interaction_at: now,
    total_tickets: cu.total_tickets + 1, last_ticket_id: meta.ticket_id, last_intent: cl.intent, last_sentiment: cl.sentiment, last_priority: priority,
    last_summary: cl.summary, support_status: escalate ? 'waiting_for_human' : 'ai_responded', escalation_status: escalate ? 'escalated' : 'none', crm_status: 'data_table_fallback'
  };
  const dec = { escalate: escalate, reasons: reasons, priority: priority, assigned_team: team, status: status, customer_text: customerText, forward_message: forwardMsg, ai_status: aiStatus };
  return { decision: dec, ticket, customer_row: customerRow };
}

