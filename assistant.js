/* POST /api/assistant  { messages: [{role, content}] }  ->  { text, truncated }
   Checks the Supabase login, then forwards to the Anthropic API with the key kept on the server. */
const hits = new Map(); // crude per-instance rate limit

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { SUPABASE_URL, SUPABASE_ANON_KEY, ANTHROPIC_API_KEY, OWNER_EMAIL } = process.env;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ANTHROPIC_API_KEY) return res.status(500).json({ error: 'The assistant is not configured on the server.' });

  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!bearer) return res.status(401).json({ error: 'Sign in first.' });
  let user;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + bearer } });
    if (!r.ok) return res.status(401).json({ error: 'Session expired. Sign in again.' });
    user = await r.json();
  } catch (e) { return res.status(502).json({ error: 'Could not verify your session.' }); }
  if (OWNER_EMAIL && String(user.email || '').toLowerCase() !== OWNER_EMAIL.toLowerCase()) return res.status(403).json({ error: 'Not allowed.' });

  const now = Date.now(), list = (hits.get(user.id) || []).filter(t => now - t < 3600e3);
  if (list.length >= 60) return res.status(429).json({ error: 'Too many requests this hour.' });
  list.push(now); hits.set(user.id, list);

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const msgs = body && body.messages;
  if (!Array.isArray(msgs) || !msgs.length || msgs.length > 24) return res.status(400).json({ error: 'Bad request.' });
  let size = 0, last = null;
  for (const m of msgs) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || !m.content.trim()) return res.status(400).json({ error: 'Bad request.' });
    if (m.role === last) return res.status(400).json({ error: 'Bad request.' });
    last = m.role; size += m.content.length;
  }
  if (msgs[0].role !== 'user' || last !== 'user' || size > 200000) return res.status(400).json({ error: 'Bad request.' });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 2000, messages: msgs.map(m => ({ role: m.role, content: m.content })) })
    });
    const j = await r.json();
    if (!r.ok) return res.status(r.status === 429 ? 429 : 502).json({ error: (j.error && j.error.message) || 'The assistant is unavailable.' });
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return res.status(200).json({ text, truncated: j.stop_reason === 'max_tokens' });
  } catch (e) { return res.status(502).json({ error: 'The assistant is unavailable.' }); }
};
