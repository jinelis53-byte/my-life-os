/* My Life OS: PWA layer. Provides sign-in, private cloud sync (Supabase), downloads,
   the assistant endpoint and reminders. It exposes the small `window.claude` interface the app already uses,
   so the app itself needs almost no changes. No third-party libraries. */
(function () {
  'use strict';
  var C = window.MLOS_CONFIG || {};
  var LS = window.localStorage;
  var SKEY = 'mlos-session';
  var configured = C.SUPABASE_URL && C.SUPABASE_ANON_KEY && !/YOUR-/.test(C.SUPABASE_URL + C.SUPABASE_ANON_KEY);
  var base = String(C.SUPABASE_URL || '').replace(/\/$/, '');
  var session = null;
  try { session = JSON.parse(LS.getItem(SKEY) || 'null'); } catch (e) { session = null; }
  var waiters = [];
  var overlay = null;

  /* ---------- tiny DOM helper ---------- */
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === 'style') e.setAttribute('style', v);
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  }

  /* ---------- session + auth (Supabase GoTrue over fetch) ---------- */
  function setSession(s) {
    session = s;
    try { if (s) LS.setItem(SKEY, JSON.stringify(s)); else LS.removeItem(SKEY); } catch (e) {}
  }
  function normalize(j) {
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      user: { id: j.user.id, email: j.user.email }
    };
  }
  function hdr(extra) {
    var h = { apikey: C.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  async function auth(path, body, method, bearer) {
    var r = await fetch(base + '/auth/v1/' + path, {
      method: method || 'POST',
      headers: hdr(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      var err = new Error(j.error_description || j.msg || j.message || 'Request failed');
      err.status = r.status;
      throw err;
    }
    return j;
  }
  async function token() {
    if (!session) throw new Error('signed-out');
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    try {
      var j = await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      setSession(normalize(j));
    } catch (e) {
      if (e.status === 400 || e.status === 401 || e.status === 403) { setSession(null); showLogin(); throw new Error('signed-out'); }
      throw e; // network problem: keep the session, requests will retry later
    }
    return session.access_token;
  }
  async function rest(path, opt) {
    var t = await token();
    opt = opt || {};
    var h = hdr({ Authorization: 'Bearer ' + t });
    for (var k in (opt.headers || {})) h[k] = opt.headers[k];
    var r = await fetch(base + '/rest/v1/' + path, { method: opt.method || 'GET', headers: h, body: opt.body });
    if (!r.ok) throw new Error('db ' + r.status + ' ' + (await r.text()).slice(0, 160));
    return r.status === 204 ? null : r.json().catch(function () { return null; });
  }
  function signedIn() {
    if (session) return Promise.resolve();
    showLogin();
    return new Promise(function (res) { waiters.push(res); });
  }
  function onSignedIn() {
    hideLogin();
    cache = null; loading = null;
    var w = waiters; waiters = [];
    w.forEach(function (f) { f(); });
    if (window.mlosSync && window.mlosSync.pull) window.mlosSync.pull();
  }

  /* ---------- login screen ---------- */
  function hideLogin() { if (overlay) { overlay.remove(); overlay = null; } }
  function showLogin(mode) {
    if (overlay) overlay.remove();
    var msg = el('p', { style: 'min-height:1.3em;margin:10px 0 0;font-size:13px;color:#a8573f', role: 'status' });
    var inp = 'width:100%;padding:11px 12px;margin:4px 0 12px;border:1px solid #e5d9c3;border-radius:10px;background:#fffaf1;color:#3b2a20;font:inherit;font-size:16px';
    var btn = 'width:100%;padding:12px;border:0;border-radius:10px;background:#6b6b3a;color:#fff;font:500 16px Jost,system-ui,sans-serif;cursor:pointer';
    var body;
    if (!configured) {
      body = el('p', { style: 'font-size:14px' }, 'This app is not connected to its database yet. Open public/config.js and add your Supabase URL and anon key (see README, step 3).');
    } else if (mode === 'newpass') {
      var p1 = el('input', { type: 'password', name: 'new-password', autocomplete: 'new-password', placeholder: 'New password (min. 12 characters)', style: inp, minlength: 12, required: true });
      body = el('form', { onsubmit: async function (ev) {
        ev.preventDefault();
        if (p1.value.length < 12) { msg.textContent = 'Use at least 12 characters.'; return; }
        try { await auth('user', { password: p1.value }, 'PUT', session.access_token); msg.style.color = '#6b6b3a'; msg.textContent = 'Password updated.'; setTimeout(onSignedIn, 500); }
        catch (e) { msg.textContent = e.message; }
      } }, el('label', { style: 'font-size:13px;color:#8a7a68' }, 'Choose a new password'), p1, el('button', { type: 'submit', style: btn }, 'Save password'), msg);
    } else {
      var em = el('input', { type: 'email', name: 'username', id: 'mlos-email', autocomplete: 'username', placeholder: 'you@example.com', style: inp, required: true, autocapitalize: 'none', spellcheck: 'false' });
      var pw = el('input', { type: 'password', name: 'password', id: 'mlos-pass', autocomplete: 'current-password', placeholder: 'Password', style: inp, required: true });
      var go = el('button', { type: 'submit', style: btn }, 'Sign in');
      body = el('form', { onsubmit: async function (ev) {
        ev.preventDefault(); msg.style.color = '#a8573f'; msg.textContent = ''; go.disabled = true;
        try { var j = await auth('token?grant_type=password', { email: em.value.trim(), password: pw.value }); setSession(normalize(j)); onSignedIn(); }
        catch (e) { msg.textContent = e.status === 400 ? 'Email or password is incorrect.' : (navigator.onLine ? e.message : 'You are offline. Connect to the internet to sign in.'); go.disabled = false; }
      } },
        el('label', { for: 'mlos-email', style: 'font-size:13px;color:#8a7a68' }, 'Email'), em,
        el('label', { for: 'mlos-pass', style: 'font-size:13px;color:#8a7a68' }, 'Password'), pw, go, msg,
        el('p', { style: 'margin:14px 0 0;font-size:13px' }, el('a', { href: '#', style: 'color:#6b6b3a', onclick: async function (ev) {
          ev.preventDefault();
          if (!em.value.trim()) { msg.textContent = 'Type your email above first.'; return; }
          try { await auth('recover', { email: em.value.trim() }); msg.style.color = '#6b6b3a'; msg.textContent = 'If that email has an account, a reset link is on its way.'; }
          catch (e) { msg.style.color = '#a8573f'; msg.textContent = e.message; }
        } }, 'Forgot password?')));
    }
    overlay = el('div', { id: 'mlos-auth', style: 'position:fixed;inset:0;z-index:99999;background:#f6f0e4;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Jost,system-ui,sans-serif;color:#3b2a20;overflow:auto' },
      el('div', { style: 'width:100%;max-width:360px;text-align:center' },
        el('img', { src: '/icons/icon-192.png', width: 84, height: 84, alt: '', style: 'border-radius:20px;box-shadow:0 6px 20px rgba(59,42,32,.25)' }),
        el('h1', { style: 'font:600 34px "Cormorant Garamond",Georgia,serif;margin:14px 0 2px' }, 'My Life OS'),
        el('p', { style: 'margin:0 0 20px;color:#b8975a;letter-spacing:.14em;font-size:12px;text-transform:uppercase' }, 'Private sign-in'),
        el('div', { style: 'text-align:left;background:#fffaf1;border:1px solid #e5d9c3;border-radius:16px;padding:20px' }, body)));
    document.body.append(overlay);
  }
  // Password-reset links arrive as #access_token=...&type=recovery
  (async function handleRecovery() {
    var h = location.hash || '';
    if (!/type=recovery/.test(h) || !configured) return;
    var p = new URLSearchParams(h.slice(1));
    try {
      var u = await auth('user', null, 'GET', p.get('access_token'));
      setSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Math.floor(Date.now() / 1000) + (+p.get('expires_in') || 3600), user: { id: u.id, email: u.email } });
      history.replaceState(null, '', location.pathname);
      showLogin('newpass');
    } catch (e) { /* ignore */ }
  })();

  /* ---------- cloud documents ---------- */
  var cache = null, loading = null;
  function strip(p) { return p.replace(/^data\/users\/[^/]+\//, ''); }
  function emptyDoc(d) {
    return d && typeof d === 'object' && Object.keys(d).every(function (k) {
      var v = d[k];
      return Array.isArray(v) ? !v.length : (v && typeof v === 'object' ? !Object.keys(v).length : false);
    });
  }
  async function fetchAll() {
    var rows = await rest('docs?select=path,data,updated_at&limit=2000');
    var m = new Map();
    (rows || []).forEach(function (r) { m.set(r.path, { data: r.data, updated_at: r.updated_at }); });
    return m;
  }
  async function ensure() {
    if (cache) return;
    loading = loading || fetchAll().then(function (m) { cache = m; loading = null; }, function (e) { loading = null; throw e; });
    await loading;
  }
  var dbApi = {
    doc: function (full) {
      var p = strip(full);
      return {
        get: async function () {
          await ensure();
          var e = cache.get(p);
          return { exists: !!e, data: function () { return e ? e.data : undefined; }, metadata: { fromCache: false } };
        },
        set: async function (v) {
          await ensure();
          var e = cache.get(p), j = JSON.stringify(v);
          if (e && JSON.stringify(e.data) === j) return;     // unchanged: no write
          if (!e && emptyDoc(v)) return;                      // never create empty documents
          var rows = await rest('docs?on_conflict=user_id,path&select=path,updated_at', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify([{ user_id: session.user.id, path: p, data: v }])
          });
          cache.set(p, { data: JSON.parse(j), updated_at: rows && rows[0] ? rows[0].updated_at : new Date().toISOString() });
        }
      };
    },
    // Re-reads the cloud. Resolves true when anything changed (for example on another device).
    refresh: async function () {
      if (!cache) { await ensure(); return true; }
      var m = await fetchAll(), ch = m.size !== cache.size;
      if (!ch) m.forEach(function (v, k) { var o = cache.get(k); if (!o || o.updated_at !== v.updated_at) ch = true; });
      cache = m;
      return ch;
    }
  };

  /* ---------- downloads, assistant ---------- */
  var downloads = {
    save: async function (o) {
      var type = /\.csv$/i.test(o.filename) ? 'text/csv' : /\.ics$/i.test(o.filename) ? 'text/calendar' : /\.json$/i.test(o.filename) ? 'application/json' : 'text/plain';
      var url = URL.createObjectURL(new Blob([o.data], { type: type + ';charset=utf-8' }));
      var a = el('a', { href: url, download: o.filename, style: 'display:none' });
      document.body.append(a); a.click();
      setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
    }
  };
  async function sample(input, opts) {
    opts = opts || {};
    var msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
    var r;
    try {
      r = await fetch('/api/assistant', { method: 'POST', signal: opts.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify({ messages: msgs }) });
    } catch (e) {
      throw { code: e && e.name === 'AbortError' ? 'cancelled' : 'unavailable', message: String(e && e.message || e) };
    }
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw { code: r.status === 429 ? 'rate_limited' : r.status === 401 || r.status === 403 ? 'not_granted' : 'error', message: j.error || 'Request failed' };
    return { text: j.text || '', truncated: !!j.truncated };
  }

  window.claude = {
    use: async function (name) {
      if (name === 'user') { await signedIn(); return { id: async function () { return session.user.id; }, email: function () { return session.user.email; } }; }
      if (name === 'db') { await signedIn(); return dbApi; }
      if (name === 'downloads') return downloads;
      if (name === 'sample') return C.ASSISTANT === false ? null : sample;
      return null;
    }
  };
  if (!session) showLogin();

  /* ---------- service worker, install prompt ---------- */
  var swReg = null, deferredInstall = null;
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').then(function (r) { swReg = r; }).catch(function () {});
    });
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
  var standalone = function () { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; };

  /* ---------- reminders ---------- */
  var NK = 'mlos-notif';
  function nset() { try { return Object.assign({ on: false, lead: 15, digest: 7, push: false }, JSON.parse(LS.getItem(NK) || '{}')); } catch (e) { return { on: false, lead: 15, digest: 7, push: false }; } }
  function nsave(o) { try { LS.setItem(NK, JSON.stringify(o)); } catch (e) {} }
  function b64(s) { var p = '='.repeat((4 - s.length % 4) % 4), b = (s + p).replace(/-/g, '+').replace(/_/g, '/'), r = atob(b), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  async function reg() { return swReg || (await navigator.serviceWorker.ready); }
  async function enableReminders(lead, digest) {
    if (!('Notification' in window)) return 'This browser does not support notifications.';
    var perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'Notifications are blocked. Allow them in your device or browser settings, then try again.';
    var o = nset(); o.on = true; o.lead = lead; o.digest = digest; o.push = false;
    if (C.VAPID_PUBLIC_KEY && 'PushManager' in window && 'serviceWorker' in navigator) {
      try {
        var r = await reg(), sub = (await r.pushManager.getSubscription()) || (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(C.VAPID_PUBLIC_KEY) })), j = sub.toJSON();
        await rest('push_subs?on_conflict=user_id,endpoint', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ user_id: session.user.id, endpoint: j.endpoint, sub: j, lead_min: lead, digest_hour: digest, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Puerto_Rico') }])
        });
        o.push = true;
      } catch (e) { nsave(o); return 'Reminders will show while the app is open. Push when closed could not be set up: ' + e.message; }
    }
    nsave(o);
    return o.push ? 'Reminders are on, including when the app is closed.' : 'Reminders are on while the app is open. (Push when closed needs the optional server setup in README, step 11.)';
  }
  async function disableReminders() {
    var o = nset(); o.on = false; o.push = false; nsave(o);
    try { var r = await reg(), sub = await r.pushManager.getSubscription(); if (sub) { var ep = sub.endpoint; await sub.unsubscribe(); await rest('push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE' }); } } catch (e) {}
  }
  function tmin(t) { var a = t.split(':'); return (+a[0]) * 60 + (+a[1]); }
  function localTick() {
    var o = nset();
    if (!o.on || o.push || !window.mlosUpcoming || Notification.permission !== 'granted') return;
    var now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), seen = {};
    try { seen = JSON.parse(LS.getItem('mlos-notified') || '{}'); } catch (e) {}
    var today = now.toISOString().slice(0, 10), out = {};
    Object.keys(seen).forEach(function (k) { if (seen[k] === today) out[k] = today; });
    window.mlosUpcoming().forEach(function (e) {
      var d = tmin(e.time) - nm, k = e.id + ':' + e.date + ':' + e.time;
      if (d > 0 && d <= o.lead && !out[k]) {
        out[k] = today;
        reg().then(function (r) { r.showNotification('Coming up in ' + d + ' min', { body: e.title, icon: '/icons/icon-192.png', tag: k, data: { url: '/' } }); }).catch(function () {});
      }
    });
    try { LS.setItem('mlos-notified', JSON.stringify(out)); } catch (e) {}
  }
  setInterval(localTick, 30000);

  /* ---------- settings cards (called by the app) ---------- */
  window.pwaCards = function (k) {
    var h = k.h, card = k.card, confirmDo = k.confirmDo, st = k.status();
    var n = nset();
    var lead = h('select', {}, [5, 10, 15, 30, 60].map(function (m) { return h('option', { value: m, selected: n.lead === m }, m + ' minutes before'); }));
    var dig = h('select', {}, [['0', 'Off'], ['6', '6:00 AM'], ['7', '7:00 AM'], ['8', '8:00 AM'], ['9', '9:00 AM']].map(function (a) { return h('option', { value: a[0], selected: String(n.digest) === a[0] }, a[1]); }));
    var out = h('p', { class: 'mut' }, '');
    var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var syncTxt = !st.ready ? 'Not connected yet' : st.dirty ? 'Changes waiting to sync' : st.sync === 'account' ? 'All changes saved to the cloud' : 'Offline: changes are kept on this device';
    return [
      card('Account & sync', '',
        h('p', { class: 'mut' }, 'Signed in as ' + (session ? session.user.email : '—') + '.'),
        h('div', { class: 'row' }, h('span', { class: 't' }, 'Sync status'), h('b', {}, syncTxt)),
        h('div', { class: 'qa', style: 'margin-top:8px' },
          h('button', { class: 'btn', onclick: async function () { if (window.mlosSync) { await window.mlosSync.push(); await window.mlosSync.pull(); } k.rerender && k.rerender(); } }, 'Sync now'),
          h('button', { class: 'btn g', onclick: function () {
            confirmDo((st.dirty ? 'Some changes have not synced yet and will be lost on this device. ' : '') + 'Sign out and remove the local copy from this device? Your cloud data stays safe.', async function () {
              try { var t = session && session.access_token; if (t) await auth('logout', null, 'POST', t); } catch (e) {}
              setSession(null);
              try { LS.removeItem('mlos'); LS.removeItem('mlos-dirty'); LS.removeItem('mlos-base'); LS.removeItem('mlos-notified'); } catch (e) {}
              location.reload();
            });
          } }, 'Sign out')),
        h('p', { class: 'mut' }, 'Your data syncs automatically between your devices. Avoid editing the same item offline on two devices; the most recent save wins.')),
      card('Install & reminders', '',
        h('p', { class: 'mut' }, standalone() ? 'Running as an installed app.' : (ios ? 'To install: tap Share, then “Add to Home Screen”.' : 'To install: use your browser’s “Install app” option' + (deferredInstall ? ' or the button below.' : '.'))),
        !standalone() && deferredInstall ? h('button', { class: 'btn g s', onclick: function () { deferredInstall.prompt(); } }, 'Install app') : null,
        h('label', {}, 'Remind me about timed events'), lead,
        h('label', {}, 'Morning summary'), dig,
        h('div', { class: 'qa', style: 'margin-top:8px' },
          h('button', { class: 'btn', onclick: async function () { out.textContent = await enableReminders(+lead.value, +dig.value); } }, n.on ? 'Update reminders' : 'Turn on reminders'),
          n.on ? h('button', { class: 'btn g', onclick: async function () { await disableReminders(); out.textContent = 'Reminders are off.'; } }, 'Turn off') : null,
          h('button', { class: 'btn g', onclick: async function () {
            if (!('Notification' in window) || Notification.permission !== 'granted') { out.textContent = 'Turn on reminders first.'; return; }
            (await reg()).showNotification('My Life OS', { body: 'Test notification: it works.', icon: '/icons/icon-192.png' });
          } }, 'Send test')),
        out,
        h('p', { class: 'mut' }, 'Status: ' + (n.on ? (n.push ? 'on, including when the app is closed' : 'on while the app is open') : 'off') + '. On iPhone and iPad, notifications only work after the app is installed to the Home Screen (iOS/iPadOS 16.4 or later).'))
    ];
  };
})();
