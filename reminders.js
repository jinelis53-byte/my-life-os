/* GET /api/reminders  (called by a scheduler with  Authorization: Bearer $CRON_SECRET)
   Sends Web Push notifications: timed events starting soon + an optional morning summary.
   Reads the same `docs` table the app writes, using the service-role key (server only). */
const webpush = require('web-push');

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = () => ({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' });

async function q(path, opt) {
  const r = await fetch(SB + '/rest/v1/' + path, { headers: H(), ...(opt || {}) });
  if (!r.ok) throw new Error(path.split('?')[0] + ' ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
function localNow(tz) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = t => p.find(x => x.type === t).value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, h: +g('hour'), m: +g('minute') };
}
const mins = t => { const a = String(t).split(':'); return (+a[0]) * 60 + (+a[1]); };
const t12 = t => { const [H, M] = t.split(':').map(Number); return (H % 12 || 12) + ':' + String(M).padStart(2, '0') + ' ' + (H < 12 ? 'AM' : 'PM'); };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.CRON_SECRET || req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) return res.status(401).json({ error: 'Unauthorized' });
  if (!SB || !KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return res.status(500).json({ error: 'Not configured' });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

  let sent = 0;
  try {
    const subs = await q('push_subs?select=*');
    const byUser = {};
    (subs || []).forEach(s => (byUser[s.user_id] = byUser[s.user_id] || []).push(s));

    for (const uid of Object.keys(byUser)) {
      const list = byUser[uid], tz = list[0].tz || 'America/Puerto_Rico', now = localNow(tz), nm = now.h * 60 + now.m;
      const docs = await q(`docs?user_id=eq.${uid}&path=in.(events,tasks,life)&select=path,data`);
      const D = Object.fromEntries((docs || []).map(d => [d.path, d.data || {}]));
      const since = new Date(Date.now() - 36 * 3600e3).toISOString();
      const log = new Set(((await q(`push_log?user_id=eq.${uid}&sent_at=gte.${since}&select=key`)) || []).map(x => x.key));

      const timed = [
        ...((D.events && D.events.items) || []).map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time })),
        ...((D.life && D.life.mappt) || []).map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time })),
        ...((D.life && D.life.sappt) || []).map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time }))
      ].filter(e => e.date === now.date && /^\d{2}:\d{2}$/.test(e.time || ''));

      const jobs = [];
      const lead = Math.max(...list.map(s => s.lead_min || 15));
      timed.forEach(e => {
        const d = mins(e.time) - nm, key = `ev:${e.id}:${e.date}:${e.time}`;
        if (d > 0 && d <= lead && !log.has(key)) jobs.push({ key, title: 'Coming up in ' + d + ' min', body: e.title + ' · ' + t12(e.time), tag: key });
      });
      const dkey = 'digest:' + now.date;
      if (list.some(s => s.digest_hour > 0 && s.digest_hour === now.h) && !log.has(dkey)) {
        const tasks = ((D.tasks && D.tasks.items) || []).filter(t => t.date === now.date && !t.done);
        const evs = timed.sort((a, b) => a.time.localeCompare(b.time));
        const parts = [];
        parts.push(tasks.length ? tasks.length + ' task' + (tasks.length > 1 ? 's' : '') + ' today' : 'No tasks scheduled today');
        if (evs.length) parts.push('Next: ' + evs[0].title + ' at ' + t12(evs[0].time));
        jobs.push({ key: dkey, title: 'Good morning', body: parts.join(' · '), tag: dkey });
      }

      for (const j of jobs) {
        let ok = false;
        for (const s of list) {
          try { await webpush.sendNotification(s.sub, JSON.stringify({ title: j.title, body: j.body, tag: j.tag, url: '/?source=push' })); ok = true; sent++; }
          catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await q(`push_subs?user_id=eq.${uid}&endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' }).catch(() => {}); }
        }
        if (ok) await q('push_log?on_conflict=user_id,key', { method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ user_id: uid, key: j.key }]) }).catch(() => {});
      }
    }
    await q(`push_log?sent_at=lt.${new Date(Date.now() - 4 * 86400e3).toISOString()}`, { method: 'DELETE' }).catch(() => {});
    return res.status(200).json({ ok: true, sent });
  } catch (e) { return res.status(500).json({ error: String(e.message || e) }); }
};
