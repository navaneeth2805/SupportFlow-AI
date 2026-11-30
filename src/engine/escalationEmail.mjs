// Adapted from WF02 node 18.
export function escalationEmail(c) {
  const NL = String.fromCharCode(10);
  const t = c.ticket; const d = c.decision; const cl = c.classification; const ar = c.ai_response; const kb = c.kb; const rq = c.request; const cu = c.customer; const cfg = c.config;
  const link = cfg.helpdesk_base_url ? (String(cfg.helpdesk_base_url) + '/' + t.ticket_id) : 'not configured';
  const flags = [];
  if (c.meta.injection_suspected) flags.push('Message contains instruction-like text. Treat it as untrusted content.');
  if (cu.open_ticket_count > 0) flags.push('Customer has ' + cu.open_ticket_count + ' other open ticket(s).');
  if (!cu.is_new) flags.push('Returning customer (' + cu.total_tickets + ' previous ticket(s)).');
  if (flags.length === 0) flags.push('None');
  const draft = (ar.ai_status !== 'fallback' && ar.response) ? ar.response : 'No AI draft available';
  const subject = '[ESCALATION][' + d.priority.toUpperCase() + '] ' + t.ticket_id + ' - ' + cl.intent;
  const body = [
    'SUPPORT ESCALATION (' + d.priority.toUpperCase() + ' priority)', '',
    'Ticket: ' + t.ticket_id + ' | Team: ' + d.assigned_team + ' | Status: ' + d.status,
    'Escalation reasons: ' + d.reasons.join(', '),
    'Recommended next action: ' + ar.suggested_next_action, '',
    'CUSTOMER', 'Name: ' + (rq.name || 'n/a'), 'Email: ' + (rq.email || 'n/a'), 'Customer ID: ' + (rq.customer_id || 'n/a'), 'Channel: ' + rq.channel, 'Order: ' + (rq.order_id || 'n/a') + ' | Product: ' + (rq.product || 'n/a'), '',
    'MESSAGE (untrusted customer content)', 'Subject: ' + rq.subject, rq.message, '',
    'AI ANALYSIS (' + d.ai_status + ')', 'Intent: ' + cl.intent + ' | Sentiment: ' + cl.sentiment + ' | Urgency: ' + cl.urgency + ' | Confidence: ' + ar.confidence, 'Summary: ' + cl.summary, '',
    'KNOWLEDGE RETRIEVED', kb.hits > 0 ? kb.passages.map((p) => '- ' + p.title + ' [' + p.source + '] relevance ' + p.relevance).join(NL) : 'No relevant knowledge found', '',
    'UNVERIFIED AI DRAFT (not sent to the customer)', draft, '',
    'FLAGS', flags.join(NL), '', 'Ticket link: ' + link
  ].join(NL);
  return {subject, body};
}

