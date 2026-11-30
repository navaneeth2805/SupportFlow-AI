// Adapted from WF02 node 11.
export function retrieve(ctx, articles) {
  const rows = articles.filter(a => a.status === 'APPROVED' && a.kb_id);
  const NL = String.fromCharCode(10);
  const stop = ['the', 'and', 'for', 'you', 'your', 'with', 'that', 'this', 'have', 'from', 'are', 'was', 'not', 'but', 'can', 'how', 'what', 'when', 'where', 'why', 'who', 'our', 'out', 'get', 'has', 'had', 'its', 'all', 'any', 'one', 'about', 'please', 'help', 'need', 'would', 'could', 'should', 'there', 'their', 'them', 'they', 'been', 'into', 'just', 'also', 'than', 'then', 'cannot', 'want'];
  const tok = (s) => { let o = ''; for (const ch of String(s || '').toLowerCase()) { o += ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) ? ch : ' '; } const seen = {}; const out = []; o.split(' ').forEach((w) => { if (w.length > 2 && stop.indexOf(w) < 0 && !seen[w]) { seen[w] = true; out.push(w); } }); return out; };
  const text = (ctx.request.subject + ' ' + ctx.request.message + ' ' + ctx.classification.summary).toLowerCase();
  const q = tok(text);
  const scored = rows.map((r) => {
    const kws = String(r.keywords || '').toLowerCase().split(',').map((k) => k.trim()).filter(Boolean);
    const kwHits = kws.filter((k) => text.indexOf(k) >= 0).length;
    const cat = String(r.category || '').toUpperCase() === ctx.classification.intent ? 1 : 0;
    const dt = tok(String(r.title || '') + ' ' + String(r.content || ''));
    const overlap = dt.filter((w) => q.indexOf(w) >= 0).length;
    const score = kwHits * 2 + cat * 1.5 + Math.min(overlap, 6) * 0.5;
    return { kb_id: r.kb_id, title: r.title, source: r.source, content: String(r.content || ''), kwHits: kwHits, overlap: overlap, score: score, relevance: Math.min(1, Math.round((score / 8) * 100) / 100) };
  }).filter((r) => (r.kwHits >= 1 || r.overlap >= 3) && r.score >= 2).sort((a, b) => b.score - a.score).slice(0, 3);
  const passages = scored.map((r) => ({ kb_id: r.kb_id, title: r.title, source: r.source, relevance: r.relevance, excerpt: r.content.slice(0, 900) }));
  const context = passages.length ? passages.map((p, i) => '[' + (i + 1) + '] ' + p.title + ' (source: ' + p.source + ')' + NL + p.excerpt).join(NL + NL) : 'NO APPROVED KNOWLEDGE FOUND';
  const kb = { hits: passages.length, best_relevance: passages.length ? passages[0].relevance : 0, passages: passages, sources: passages.map((p) => p.source), context: context, method: 'keyword_faq_fallback' };
  return kb;
}

