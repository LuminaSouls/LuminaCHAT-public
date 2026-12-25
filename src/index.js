import { DurableObject } from 'cloudflare:workers';
import HTML from '../public/index.html';
import LOGO from '../public/logo.webp';
import I192 from '../public/icon192.png';
import I512 from '../public/icon512.png';

const MANIFEST = JSON.stringify({ name: 'LuminaCHAT', short_name: 'LuminaCHAT', start_url: '/', display: 'standalone', background_color: '#0a0718', theme_color: '#0a0718', icons: [{ src: '/icon192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon512.png', sizes: '512x512', type: 'image/png' }] });
const SW = `self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>self.clients.claim());self.addEventListener('fetch',()=>{});`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/' || p === '/index.html') return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
    if (p === '/logo.webp') return new Response(LOGO, { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' } });
    if (p === '/icon192.png') return new Response(I192, { headers: { 'content-type': 'image/png' } });
    if (p === '/icon512.png') return new Response(I512, { headers: { 'content-type': 'image/png' } });
    if (p === '/manifest.json') return new Response(MANIFEST, { headers: { 'content-type': 'application/manifest+json' } });
    if (p === '/sw.js') return new Response(SW, { headers: { 'content-type': 'text/javascript' } });
    if (p.startsWith('/m/')) {
      const { value, metadata } = await env.MEDIA.getWithMetadata(p.slice(3).replace(/[^a-f0-9]/g, ''), 'arrayBuffer');
      if (!value) return new Response('Not found', { status: 404 });
      const type = (metadata && metadata.type) || 'application/octet-stream';
      const total = value.byteLength; const rg = req.headers.get('range');
      const h = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable' };
      if (rg) { const m = /bytes=(\d*)-(\d*)/.exec(rg) || []; let st = m[1] ? +m[1] : 0, en = m[2] ? +m[2] : total - 1; if (!m[1] && m[2]) { st = total - +m[2]; en = total - 1; } en = Math.min(en, total - 1);
        return new Response(value.slice(st, en + 1), { status: 206, headers: { ...h, 'content-range': `bytes ${st}-${en}/${total}`, 'content-length': String(en - st + 1) } }); }
      return new Response(value, { headers: { ...h, 'content-length': String(total) } });
    }
    if (p === '/download/LuminaCHAT.apk' || p === '/download' || p === '/apk') {
      if (p !== '/download/LuminaCHAT.apk') return Response.redirect(url.origin + '/download/LuminaCHAT.apk', 302);
      const { value, metadata } = await env.MEDIA.getWithMetadata('apk:latest', 'arrayBuffer');
      if (!value) return new Response('Not found', { status: 404 });
      return new Response(value, { headers: { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': 'attachment; filename="LuminaCHAT.apk"', 'content-length': String(value.byteLength), 'cache-control': 'no-cache', 'x-apk-version': (metadata && metadata.v) || '' } });
    }
    if (p === '/download/info') { const r = await env.MEDIA.getWithMetadata('apk:latest', 'stream'); const md = (r && r.metadata) || null; try { r && r.value && r.value.cancel(); } catch (_) {} return new Response(JSON.stringify({ url: url.origin + '/download/LuminaCHAT.apk', version: md && md.v, code: md && md.code, size: md && md.size, sha256: md && md.sha, ts: md && md.ts }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-cache' } }); }
    if (p === '/push-dry' && env.PUSH_DRY_KEY && env.FCM_SA && req.method === 'POST' && req.headers.get('x-key') === env.PUSH_DRY_KEY) { // diagnostics: validate_only sends (disabled unless the PUSH_DRY_KEY secret exists)
      const b = await req.json(); const out = [];
      for (const ev of b.events || []) { let r; try { const sa = JSON.parse(env.FCM_SA); const x = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + await fcmAccess(env), 'content-type': 'application/json' }, body: JSON.stringify((() => { const m = fcmBody(String(b.token || 'dummy'), ev, true); if (b.topic) { delete m.message.token; m.message.topic = String(b.topic); } if (b.raw) m.message.data = Object.fromEntries(Object.entries(ev).map(([k, v]) => [k, String(v)])); return m; })()) }); r = x.status + ' ' + (await x.text()).slice(0, 400); } catch (e) { r = 'err ' + e.message; } out.push({ t: ev.t, data: fcmData(ev), result: r }); }
      return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
    }
    if (p.startsWith('/api/') || p === '/ws') return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    return new Response('Not found', { status: 404 });
  }
};

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
const NT = {
  ar: { sreply: 'رد على حالتك', slike: 'عجبه حالتك', image: '📷 صورة', video: '🎥 فيديو', audio: '🎤 رسالة صوتية', file: '📎 ملف', missedVoice: 'مكالمة صوتية فائتة', missedVideo: 'مكالمة فيديو فائتة' },
  en: { sreply: 'Replied to your status', slike: 'liked your status', image: '📷 Photo', video: '🎥 Video', audio: '🎤 Voice message', file: '📎 File', missedVoice: 'Missed voice call', missedVideo: 'Missed video call' },
  fr: { sreply: 'A répondu à votre statut', slike: 'a aimé votre statut', image: '📷 Photo', video: '🎥 Vidéo', audio: '🎤 Message vocal', file: '📎 Fichier', missedVoice: 'Appel vocal manqué', missedVideo: 'Appel vidéo manqué' },
  es: { sreply: 'Respondió a tu estado', slike: 'le gustó tu estado', image: '📷 Foto', video: '🎥 Video', audio: '🎤 Mensaje de voz', file: '📎 Archivo', missedVoice: 'Llamada de voz perdida', missedVideo: 'Videollamada perdida' },
  tr: { sreply: 'Durumunu yanıtladı', slike: 'durumunu beğendi', image: '📷 Fotoğraf', video: '🎥 Video', audio: '🎤 Sesli mesaj', file: '📎 Dosya', missedVoice: 'Cevapsız sesli arama', missedVideo: 'Cevapsız görüntülü arama' }
};
// ---- FCM HTTP v1 (free Spark plan): OAuth2 JWT signed with the service account (WebCrypto RS256) ----
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uS = s => b64u(new TextEncoder().encode(s));
let FCM_TOK = { t: '', exp: 0 };
async function fcmAccess(env) {
  if (FCM_TOK.t && Date.now() < FCM_TOK.exp - 120000) return FCM_TOK.t;
  const sa = JSON.parse(env.FCM_SA); const now = Math.floor(Date.now() / 1000);
  const head = b64uS(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: sa.private_key_id }));
  const claim = b64uS(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: sa.token_uri || 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + claim));
  const r = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + claim + '.' + b64u(sig) });
  const d = await r.json(); if (!d.access_token) throw new Error('fcm_oauth ' + (d.error || r.status));
  FCM_TOK = { t: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 }; return FCM_TOK.t;
}
/** high-priority data message; returns 'ok' | 'gone' (token invalid → delete) | 'err' */
// FCM data keys must not be reserved ("from", "message_type", "collapse_key", "google*", "gcm*"): "from" travels as "fr" (the APK maps it back)
function fcmData(data) { const d = {}; for (const [k, v] of Object.entries(data)) { if (v === undefined || v === null) continue; let key = k === 'from' ? 'fr' : k; if (/^(message_type|collapse_key|notification)$|^(google|gcm)/i.test(key)) key = 'x_' + key; d[key] = String(v); } return d; }
function fcmBody(token, data, validate) { const m = { message: { token, data: fcmData(data), android: { priority: 'high', ttl: data.t === 'ring' ? '45s' : '86400s' } } }; if (validate) m.validate_only = true; return m; }
async function fcmSend(env, token, data, validate) {
  const sa = JSON.parse(env.FCM_SA); const at = await fcmAccess(env);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + at, 'content-type': 'application/json' },
    body: JSON.stringify(fcmBody(token, data, validate)) });
  if (r.ok) return 'ok'; const e = await r.text(); return /UNREGISTERED|registration-token-not-registered|not a valid FCM registration token|NOT_FOUND/i.test(e) && r.status !== 401 ? 'gone' : 'err:' + r.status + ' ' + e.slice(0, 160);
}
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}')); } catch (_) {}
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, username TEXT UNIQUE, name TEXT, cc TEXT, phone TEXT, created INTEGER, seen INTEGER);
      CREATE TABLE IF NOT EXISTS codes(email TEXT PRIMARY KEY, code TEXT, exp INTEGER, tries INTEGER, sent INTEGER);
      CREATE TABLE IF NOT EXISTS sessions(tok TEXT PRIMARY KEY, uid INTEGER, created INTEGER);
      CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, a INTEGER, b INTEGER, frm INTEGER, body TEXT, ts INTEGER, rd INTEGER DEFAULT 0);
      CREATE INDEX IF NOT EXISTS msgs_pair ON msgs(a, b, id);`);
    try { this.sql.exec('ALTER TABLE msgs ADD COLUMN kind TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE msgs ADD COLUMN meta TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE msgs ADD COLUMN dv INTEGER DEFAULT 0'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE users ADD COLUMN avatar TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE users ADD COLUMN bio TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE users ADD COLUMN lang TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE msgs ADD COLUMN blk INTEGER DEFAULT 0'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE msgs ADD COLUMN rep TEXT'); } catch (_) {}
    this.sql.exec(`CREATE TABLE IF NOT EXISTS blocks(uid INTEGER, bid INTEGER, ts INTEGER, PRIMARY KEY(uid, bid));
      CREATE TABLE IF NOT EXISTS hidden(uid INTEGER, g INTEGER, mid INTEGER, PRIMARY KEY(uid, g, mid));
      CREATE TABLE IF NOT EXISTS dels(uid INTEGER, g INTEGER, cid INTEGER, mid INTEGER, ts INTEGER);
      CREATE INDEX IF NOT EXISTS dels_u ON dels(uid, ts);
      CREATE TABLE IF NOT EXISTS ai_messages(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, role TEXT, content TEXT, ts INTEGER);
      CREATE INDEX IF NOT EXISTS ai_u ON ai_messages(uid, id);`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS push(tok TEXT PRIMARY KEY, uid INTEGER, ts INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS statuses(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, kind TEXT, body TEXT, media TEXT, bg TEXT, ts INTEGER)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, avatar TEXT, owner INTEGER, created INTEGER);
      CREATE TABLE IF NOT EXISTS gmembers(gid INTEGER, uid INTEGER, joined INTEGER, lastread INTEGER DEFAULT 0, PRIMARY KEY(gid, uid));
      CREATE INDEX IF NOT EXISTS gmem_uid ON gmembers(uid);
      CREATE TABLE IF NOT EXISTS gmsgs(id INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER, frm INTEGER, body TEXT, ts INTEGER, kind TEXT, meta TEXT);
      CREATE INDEX IF NOT EXISTS gmsgs_g ON gmsgs(gid, id);
      CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, peer INTEGER, gid INTEGER, room TEXT, video INTEGER, dir TEXT, st TEXT, ts INTEGER, ans INTEGER, dur INTEGER DEFAULT 0, fin INTEGER DEFAULT 0);
      CREATE INDEX IF NOT EXISTS calls_u ON calls(uid, id);
      CREATE INDEX IF NOT EXISTS calls_r ON calls(room);
      CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, gid INTEGER, video INTEGER, host INTEGER, ts INTEGER, ended INTEGER DEFAULT 0, pkey TEXT);
      CREATE TABLE IF NOT EXISTS rmem(room TEXT, uid INTEGER, st TEXT, ts INTEGER, PRIMARY KEY(room, uid));
      CREATE TABLE IF NOT EXISTS status_views(sid INTEGER, uid INTEGER, ts INTEGER, PRIMARY KEY(sid, uid));
      CREATE TABLE IF NOT EXISTS status_likes(sid INTEGER, uid INTEGER, ts INTEGER, PRIMARY KEY(sid, uid));`);
    try { this.sql.exec('ALTER TABLE gmsgs ADD COLUMN rep TEXT'); } catch (_) {}
    try { this.sql.exec('ALTER TABLE dels ADD COLUMN al INTEGER DEFAULT 0'); } catch (_) {}
  }
  // ---- WhatsApp-style replies: reply_to {id, sender, snippet, type} built server-side from the quoted message (same chat only) ----
  mkRep(rid, gid, uid, to) { rid = Number(rid && typeof rid === 'object' ? rid.id : rid) || 0; if (!rid) return null;
    let o; if (gid) o = this.one('SELECT * FROM gmsgs WHERE id=? AND gid=?', rid, gid);
    else { const a = Math.min(uid, to), b = Math.max(uid, to); o = this.one('SELECT * FROM msgs WHERE id=? AND a=? AND b=? AND (frm=? OR blk=0)', rid, a, b, uid); }
    if (!o || o.kind === 'sys' || o.kind === 'call') return null;
    const type = ['image', 'video', 'audio'].includes(o.kind) ? o.kind : 'text'; const su = this.usr(o.frm);
    const r = { id: o.id, sender: o.frm, sn: su ? String(su.name || su.username || '').slice(0, 40) : '', snippet: String(o.body || '').replace(/\s+/g, ' ').trim().slice(0, 160), type };
    if (type !== 'text') { let mt = {}; try { mt = JSON.parse(o.meta) || {}; } catch (_) {} if (type === 'image' && /^[a-f0-9]{32}$/.test(mt.id || '')) r.mid = mt.id; if (type === 'audio') r.dur = Number(mt.dur) || 0; }
    return JSON.stringify(r); }
  /** quoted message deleted for everyone: every reply quoting it keeps only {id, sender, type, del} */
  repGone(gid, a, b, mid) { const rows = gid ? this.all("SELECT id,rep FROM gmsgs WHERE gid=? AND rep IS NOT NULL AND json_extract(rep,'$.id')=?", gid, mid) : this.all("SELECT id,rep FROM msgs WHERE a=? AND b=? AND rep IS NOT NULL AND json_extract(rep,'$.id')=?", a, b, mid);
    for (const r of rows) { let o = {}; try { o = JSON.parse(r.rep) || {}; } catch (_) {} const n = JSON.stringify({ id: mid, sender: o.sender, sn: o.sn || '', snippet: '', type: o.type || 'text', del: 1 }); this.sql.exec(`UPDATE ${gid ? 'gmsgs' : 'msgs'} SET rep=? WHERE id=?`, n, r.id); }
    return rows.length; }
  cmeta(mi) { mi = mi || {}; if (!/^[a-f0-9]{32}$/.test(mi.id || '')) return null; const o = { id: mi.id, dur: Math.min(3600, Number(mi.dur) || 0), type: String(mi.type || '').slice(0, 60) };
    if (Array.isArray(mi.wf)) o.wf = mi.wf.slice(0, 64).map(v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)))); return JSON.stringify(o); }
  usr(id) { return this.one('SELECT * FROM users WHERE id=?', id); }
  // ---- official owner account (the LuminaSouls team): its statuses are shown to every user, pinned first ----
  isOwner(u) { if (!u) return false; const em = String(this.env.OWNER_EMAIL || 'support@luminasouls.xyz').toLowerCase(); return String(u.email || '').toLowerCase() === em || u.username === String(this.env.OWNER_USERNAME || 'the LuminaSouls team'); }
  ownerIds() { const em = String(this.env.OWNER_EMAIL || 'support@luminasouls.xyz').toLowerCase(); return this.all('SELECT id FROM users WHERE lower(email)=? OR username=?', em, String(this.env.OWNER_USERNAME || 'the LuminaSouls team')).map(r => r.id); }
  /** may viewer see poster's statuses: self, the owner account (unless blocked), or a chat/group peer (unless blocked) */
  canSeeSt(viewer, poster) {
    if (viewer === poster) return true; if (this.blkAny(viewer, poster)) return false;
    if (this.ownerIds().includes(poster)) return true;
    const a = Math.min(viewer, poster), b = Math.max(viewer, poster);
    return !!this.one('SELECT 1 AS x FROM msgs WHERE a=? AND b=? LIMIT 1', a, b) || !!this.one('SELECT 1 AS x FROM gmembers m1 JOIN gmembers m2 ON m1.gid=m2.gid WHERE m1.uid=? AND m2.uid=? LIMIT 1', viewer, poster);
  }
  /** quoted-status meta for a status reply, built server-side from the status itself */
  srmeta(sid, viewer) { const st = this.one('SELECT * FROM statuses WHERE id=?', sid); if (!st || st.uid === viewer || !this.canSeeSt(viewer, st.uid)) return null;
    return { to: st.uid, meta: JSON.stringify({ sid: st.id, sk: st.kind, sb: String(st.body || '').slice(0, 140), sm: st.media || null, bg: st.bg || null, sts: st.ts }) }; }
  // ---- blocking: blk(a,b) = a has blocked b ----
  blk(a, b) { return !!this.one('SELECT 1 AS x FROM blocks WHERE uid=? AND bid=?', a, b); }
  blkAny(a, b) { return this.blk(a, b) || this.blk(b, a); }
  /** public profile of u as seen by viewer: someone who blocked the viewer hides photo, about, online and last seen */
  pubFor(u, viewer) { const o = this.pub(u); if (o && viewer && o.id !== viewer && this.blk(o.id, viewer)) { o.avatar = null; o.bio = ''; o.online = false; o.seen = null; } return o; }
  // ---- deletions: recorded per user so offline devices can drop them on reconnect ----
  logDel(uid, g, cid, mid, al) { const ts = Date.now(); this.sql.exec('INSERT INTO dels(uid,g,cid,mid,ts,al) VALUES(?,?,?,?,?,?)', uid, g, cid, mid, ts, al ? 1 : 0); if (Math.random() < 0.05) this.sql.exec('DELETE FROM dels WHERE ts<?', ts - 30 * 86400000); return ts; }
  ulang(uid) { const r = this.one('SELECT lang FROM users WHERE id=?', uid); return (r && r.lang) || 'ar'; }
  ntext(uid, kind, video) { const L = NT[this.ulang(uid)] || NT.ar; if (kind === 'call') return video ? L.missedVideo : L.missedVoice; return L[kind] || L.file; }
  grp(gid) { return this.one('SELECT * FROM groups WHERE id=?', Number(gid) || 0); }
  isMem(gid, uid) { return !!this.one('SELECT 1 AS x FROM gmembers WHERE gid=? AND uid=?', gid, uid); }
  gmem(gid) { return this.all('SELECT uid FROM gmembers WHERE gid=? ORDER BY joined', gid).map(r => r.uid); }
  gpub(g, uid) { if (!g) return null; const last = this.one('SELECT id,frm,body,ts,kind FROM gmsgs WHERE gid=? AND id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=1) ORDER BY id DESC LIMIT 1', g.id, uid); const lr = this.one('SELECT lastread FROM gmembers WHERE gid=? AND uid=?', g.id, uid);
    const unread = lr ? this.one('SELECT COUNT(*) AS n FROM gmsgs WHERE gid=? AND id>? AND frm!=? AND kind IS NOT \'sys\' AND id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=1)', g.id, lr.lastread || 0, uid, uid).n : 0;
    const lf = last && last.frm ? this.usr(last.frm) : null;
    return { id: g.id, name: g.name, avatar: g.avatar || null, owner: g.owner, created: g.created, count: this.one('SELECT COUNT(*) AS n FROM gmembers WHERE gid=?', g.id).n, last: last ? { ...last, fromName: lf ? (lf.name || lf.username) : '' } : null, unread }; }
  gsys(gid, uid, a, n) {
    const by = this.usr(uid); const body = JSON.stringify({ a, by: by ? (by.name || by.username) : '', n: n || '' }); const ts = Date.now();
    this.sql.exec('INSERT INTO gmsgs(gid,frm,body,ts,kind) VALUES(?,?,?,?,?)', gid, uid, body, ts, 'sys');
    const id = this.one('SELECT last_insert_rowid() AS id').id;
    const g = this.grp(gid); const out = { t: 'gmsg', m: { id, gid, frm: uid, body, ts, kind: 'sys', meta: null }, from: this.pub(by), g: g && { id: g.id, name: g.name, avatar: g.avatar || null } };
    for (const m of this.gmem(gid)) this.push(m, out);
  }
  // ---- call log ----
  pfin(key, how) { // how: 'end'|'declined'|'busy'
    const rows = this.all('SELECT * FROM calls WHERE room=? AND fin=0', key); if (rows.length < 2) return;
    const out = rows.find(r => r.dir === 'out'), inn = rows.find(r => r.dir === 'in'); if (!out || !inn) return;
    const now = Date.now();
    let st = how === 'declined' ? 'declined' : how === 'busy' ? 'busy' : (out.ans ? 'ok' : 'missed');
    const dur = out.ans ? Math.round((now - out.ans) / 1000) : 0;
    this.sql.exec('UPDATE calls SET fin=1, st=?, dur=? WHERE room=?', st, dur * 1000, key);
    const caller = out.uid, callee = inn.uid, a = Math.min(caller, callee), b = Math.max(caller, callee);
    const meta = JSON.stringify({ video: !!out.video, status: st, dur });
    this.sql.exec('INSERT INTO msgs(a,b,frm,body,ts,kind,meta,dv,rd) VALUES(?,?,?,?,?,?,?,1,1)', a, b, caller, '', now, 'call', meta);
    const id = this.one('SELECT last_insert_rowid() AS id').id;
    const me = this.pub(this.usr(caller));
    const o = { t: 'msg', m: { id, frm: caller, to: callee, body: '', ts: now, rd: 1, dv: 1, kind: 'call', meta }, from: me };
    this.push(callee, o); this.push(caller, o);
    if (st === 'missed') this.notify(callee, { t: 'msg', from: caller, name: me.name || me.username, body: this.ntext(callee, 'call', out.video), kind: 'call', video: !!out.video, av: me.avatar || '', mid: id });
  }
  logKey(uid, peer) { const r = this.one('SELECT room FROM calls WHERE uid=? AND peer=? AND gid IS NULL AND ts>? ORDER BY id DESC LIMIT 1', uid, peer, Date.now() - 4 * 3600000); return r && r.room; }
  // ---- group calls (mesh) ----
  rjoined(room) { return this.all("SELECT uid FROM rmem WHERE room=? AND st='in'", room).map(r => r.uid); }
  rringing(room) { return this.all("SELECT uid FROM rmem WHERE room=? AND st='inv' AND ts>?", room, Date.now() - 45000).map(r => r.uid); }
  rinvite(r, from, uids) {
    const me = this.pub(this.usr(from)); const g = r.gid ? this.grp(r.gid) : null; const now = Date.now();
    for (const t of uids) {
      if (!t || t === from || !this.usr(t) || this.blkAny(t, from)) continue;
      if (this.rjoined(r.id).length + this.rringing(r.id).length >= 6) { this.push(from, { t: 'gc', kind: 'full', room: r.id }); break; }
      const ex = this.one('SELECT st,ts FROM rmem WHERE room=? AND uid=?', r.id, t);
      if (ex && (ex.st === 'in' || (ex.st === 'inv' && ex.ts > now - 45000))) continue;
      this.sql.exec('INSERT OR REPLACE INTO rmem(room,uid,st,ts) VALUES(?,?,?,?)', r.id, t, 'inv', now);
      this.sql.exec('INSERT INTO calls(uid,peer,gid,room,video,dir,st,ts) VALUES(?,?,?,?,?,?,?,?)', t, from, r.gid || null, r.id, r.video ? 1 : 0, 'in', 'missed', now);
      const ring = { t: 'gc', kind: 'ring', room: r.id, from, fromUser: me, video: !!r.video, gid: r.gid || null, gname: g ? g.name : null, gav: g ? g.avatar || null : null, n: this.rjoined(r.id).length };
      const live = this.ctx.getWebSockets('u' + t).length > 0; ring.reached = live;
      this.push(t, ring);
      this.notify(t, { t: 'ring', room: r.id, from, name: g ? g.name + ': ' + (me.name || me.username) : (me.name || me.username), video: !!r.video, av: (g ? g.avatar : me.avatar) || '' });
      const tu = this.pub(this.usr(t));
      for (const j of this.rjoined(r.id)) this.push(j, { t: 'gc', kind: 'invited', room: r.id, uid: t, user: tu, reached: live });
    }
  }
  rleave(room, uid, st) {
    const r = this.one('SELECT * FROM rooms WHERE id=?', room); if (!r) return;
    const cur = this.one('SELECT st FROM rmem WHERE room=? AND uid=?', room, uid); if (!cur) return;
    const now = Date.now();
    this.sql.exec('UPDATE rmem SET st=?, ts=? WHERE room=? AND uid=?', st, now, room, uid);
    if (st === 'dec') this.sql.exec("UPDATE calls SET st='declined' WHERE room=? AND uid=? AND st='missed'", room, uid);
    else this.sql.exec('UPDATE calls SET dur=?-ans WHERE room=? AND uid=? AND ans IS NOT NULL AND dur=0', now, room, uid);
    const rem = this.rjoined(room), ringing = this.rringing(room);
    for (const j of rem) this.push(j, { t: 'gc', kind: st === 'dec' ? 'peer-dec' : 'peer-left', room, uid, joined: rem.length, ringing: ringing.length });
    if (!rem.length || (rem.length === 1 && !ringing.length && st !== 'dec' && cur.st === 'in')) this.rend(r, uid);
  }
  rend(r, by) {
    if (r.ended) return; this.sql.exec('UPDATE rooms SET ended=1 WHERE id=?', r.id); const now = Date.now();
    for (const m of this.all("SELECT uid,st FROM rmem WHERE room=? AND st IN ('inv','in')", r.id)) {
      this.push(m.uid, { t: 'gc', kind: 'cancel', room: r.id });
      if (m.st === 'inv') this.notify(m.uid, { t: 'cancel', from: by });
      else this.sql.exec('UPDATE calls SET dur=?-ans WHERE room=? AND uid=? AND ans IS NOT NULL AND dur=0', now, r.id, m.uid);
    }
    this.sql.exec("UPDATE rmem SET st='left' WHERE room=? AND st IN ('inv','in')", r.id);
    if (r.pkey) this.pfin(r.pkey, 'end');
    if (r.gid && this.grp(r.gid)) {
      const ans = this.one('SELECT COUNT(DISTINCT uid) AS n FROM calls WHERE room=? AND uid!=? AND ans IS NOT NULL', r.id, r.host).n;
      const meta = JSON.stringify({ video: !!r.video, status: ans ? 'ok' : 'missed', dur: ans ? Math.round((now - r.ts) / 1000) : 0, n: ans + 1 });
      this.sql.exec('INSERT INTO gmsgs(gid,frm,body,ts,kind,meta) VALUES(?,?,?,?,?,?)', r.gid, r.host, '', now, 'call', meta);
      const id = this.one('SELECT last_insert_rowid() AS id').id; const g = this.grp(r.gid);
      const o = { t: 'gmsg', m: { id, gid: r.gid, frm: r.host, body: '', ts: now, kind: 'call', meta }, from: this.pub(this.usr(r.host)), g: { id: g.id, name: g.name, avatar: g.avatar || null } };
      for (const x of this.gmem(r.gid)) this.push(x, o);
    }
    this.sql.exec("UPDATE calls SET fin=1, st=CASE WHEN ans IS NOT NULL THEN 'ok' ELSE st END WHERE room=?", r.id);
  }
  gc(ws, uid, m) {
    const now = Date.now(); const me = this.pub(this.usr(uid));
    const R = () => this.one('SELECT * FROM rooms WHERE id=?', String(m.room || ''));
    const myst = room => { const x = this.one('SELECT st FROM rmem WHERE room=? AND uid=?', room, uid); return x && x.st; };
    const hdr = r => { const g = r.gid ? this.grp(r.gid) : null; return { room: r.id, video: !!r.video, gid: r.gid || null, gname: g ? g.name : null, gav: g ? g.avatar || null : null }; };
    if (m.kind === 'start' || m.kind === 'convert') {
      let targets = [], gid = null;
      if (m.kind === 'start' && m.gid) { const g = this.grp(m.gid); if (!g || !this.isMem(g.id, uid)) return; gid = g.id; targets = this.gmem(gid).filter(x => x !== uid).slice(0, 5); }
      else targets = [...new Set((m.uids || []).map(Number))].filter(x => x && x !== uid).slice(0, 5);
      const peer = m.kind === 'convert' ? Number(m.peer) : 0;
      if (m.kind === 'convert' && (!peer || !this.usr(peer))) return;
      if (!targets.length) return;
      const id = rnd(8);
      this.sql.exec('INSERT INTO rooms(id,gid,video,host,ts) VALUES(?,?,?,?,?)', id, gid, m.video ? 1 : 0, uid, now);
      this.sql.exec('INSERT INTO rmem(room,uid,st,ts) VALUES(?,?,?,?)', id, uid, 'in', now);
      const r = this.one('SELECT * FROM rooms WHERE id=?', id);
      if (peer) {
        this.sql.exec('INSERT INTO rmem(room,uid,st,ts) VALUES(?,?,?,?)', id, peer, 'in', now);
        const k = this.logKey(uid, peer); if (k) this.sql.exec('UPDATE rooms SET pkey=? WHERE id=?', k, id);
        this.push(uid, { t: 'gc', kind: 'converted', ...hdr(r), peers: [this.pub(this.usr(peer))] });
        this.push(peer, { t: 'gc', kind: 'converted', ...hdr(r), peers: [me] });
      } else {
        this.sql.exec('INSERT INTO calls(uid,peer,gid,room,video,dir,st,ts,ans) VALUES(?,?,?,?,?,?,?,?,?)', uid, targets[0], gid, id, m.video ? 1 : 0, 'out', 'ok', now, now);
        this.push(uid, { t: 'gc', kind: 'joined', ...hdr(r), peers: [], cid: m.cid });
      }
      this.rinvite(r, uid, targets);
      return;
    }
    const r = R(); if (!r) return;
    if (m.kind === 'join') {
      const s = myst(r.id);
      if (r.ended || !s) return this.push(uid, { t: 'gc', kind: 'gone', room: r.id });
      if (s === 'in') return;
      const peers = this.rjoined(r.id);
      if (peers.length >= 6) return this.push(uid, { t: 'gc', kind: 'full', room: r.id });
      this.sql.exec("UPDATE rmem SET st='in', ts=? WHERE room=? AND uid=?", now, r.id, uid);
      this.sql.exec("UPDATE calls SET st='ok', ans=? WHERE id=(SELECT id FROM calls WHERE room=? AND uid=? ORDER BY id DESC LIMIT 1)", now, r.id, uid);
      this.push(uid, { t: 'gc', kind: 'joined', ...hdr(r), peers: peers.map(p => this.pub(this.usr(p))), ringing: this.rringing(r.id).filter(x => x !== uid).map(p => this.pub(this.usr(p))) });
      for (const p of peers) this.push(p, { t: 'gc', kind: 'peer-join', room: r.id, uid, user: me });
    } else if (m.kind === 'decline') { if (myst(r.id) === 'inv') this.rleave(r.id, uid, 'dec'); }
    else if (m.kind === 'leave') { if (myst(r.id) === 'in') this.rleave(r.id, uid, 'left'); }
    else if (m.kind === 'invite') { if (myst(r.id) === 'in' && !r.ended) this.rinvite(r, uid, (m.uids || []).map(Number).slice(0, 5)); }
    else if (m.kind === 'sig') {
      const to = Number(m.to); if (myst(r.id) !== 'in') return;
      const ts = this.one('SELECT st FROM rmem WHERE room=? AND uid=?', r.id, to); if (!ts || ts.st !== 'in') return;
      this.push(to, { t: 'gc', kind: 'sig', room: r.id, from: uid, data: m.data });
    }
  }
  gmsg(uid, m) {
    const gid = Number(m.gid); if (!this.isMem(gid, uid)) return;
    const kind = ['image', 'video', 'audio'].includes(m.kind) ? m.kind : null;
    let meta = null;
    if (kind) { meta = this.cmeta(m.meta); if (!meta) return; }
    const body = String(m.body || '').slice(0, 4000); if (!body.trim() && (!kind || kind === 'sreply')) return;
    const ts = Date.now(); const rp = this.mkRep(m.reply, gid, uid);
    this.sql.exec('INSERT INTO gmsgs(gid,frm,body,ts,kind,meta,rep) VALUES(?,?,?,?,?,?,?)', gid, uid, body, ts, kind, meta, rp);
    const id = this.one('SELECT last_insert_rowid() AS id').id;
    this.sql.exec('UPDATE gmembers SET lastread=? WHERE gid=? AND uid=?', id, gid, uid);
    const me = this.pub(this.usr(uid)); const g = this.grp(gid);
    const out = { t: 'gmsg', m: { id, gid, frm: uid, body, ts, kind, meta, rep: rp }, from: me, g: { id: g.id, name: g.name, avatar: g.avatar || null }, cid: m.cid };
    const meRaw = this.usr(uid);
    for (const x of this.gmem(gid)) { this.push(x, x === uid ? out : { ...out, from: this.pubFor(meRaw, x) }); if (x !== uid) this.notify(x, { t: 'msg', from: 1000000 + gid, name: g.name + ': ' + (me.name || me.username), body: kind ? this.ntext(x, kind) : body.slice(0, 120), kind, av: g.avatar || '', mid: id }); }
  }
  one(q, ...a) { const r = this.sql.exec(q, ...a).toArray(); return r[0] || null; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  pub(u) { return u && { id: u.id, username: u.username, name: u.name, avatar: u.avatar || null, bio: u.bio || '', online: this.ctx.getWebSockets('u' + u.id).length > 0, seen: u.seen }; }
  me(req, url) {
    const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('token') || '';
    if (!t) return null;
    const s = this.one('SELECT uid FROM sessions WHERE tok=?', t);
    return s ? this.one('SELECT * FROM users WHERE id=?', s.uid) : null;
  }
  notify(uid, ev) {
    this.evq = this.evq || new Map(); this.wt = this.wt || new Map();
    ev.ts = ev.ts || Date.now();
    const q = (this.evq.get(uid) || []).filter(e => e.ts > Date.now() - 120000); q.push(ev); this.evq.set(uid, q.slice(-30));
    const w = this.wt.get(uid) || []; this.wt.set(uid, []); for (const r of w) r();
    const bs = this.ctx.getWebSockets('b' + uid); let sent = false;
    if (bs.length) { const d = JSON.stringify({ t: 'ev', e: ev }); for (const s of bs) { try { s.send(d); sent = true; } catch (_) {} } }
    if (sent && ev.t === 'ring' && !ev.ack) this.ringAck(uid, ev);
    if (!sent && this.env.FCM_SA && ['msg', 'ring', 'cancel', 'del'].includes(ev.t) && this.ctx.getWebSockets('u' + uid).length === 0) this.ctx.waitUntil(this.fcm(uid, ev));
  }
  async fcm(uid, ev) {
    for (const r of this.all('SELECT tok FROM push WHERE uid=?', uid)) {
      let res; try { res = await fcmSend(this.env, r.tok, ev); } catch (e) { res = 'err ' + e.message; }
      if (res === 'gone') this.sql.exec('DELETE FROM push WHERE tok=?', r.tok);
      else if (res === 'ok' && ev.t === 'ring' && !ev.ack) this.ringAck(uid, ev);
      this.lastFcm = res;
    }
  }
  /** chat read on one device: clear that chat's message notification on the user's Android background service */
  notifySelfRead(uid, from) { const bs = this.ctx.getWebSockets('b' + uid); if (!bs.length) return; const d = JSON.stringify({ t: 'ev', e: { t: 'seen', from, ts: Date.now() } }); for (const s of bs) { try { s.send(d); } catch (_) {} } }
  ringAck(uid, e) { e.ack = 1;
    if (e.room) { for (const j of this.rjoined(e.room)) this.push(j, { t: 'gc', kind: 'reached', room: e.room, uid }); }
    else if (this.pr && this.pr.get(uid) && this.pr.get(uid).from === e.from) this.push(e.from, { t: 'call', from: uid, kind: 'ringing' }); }
  /** a device can receive: app WebView socket ('u' tag) or the Android background service socket ('b' tag) */
  reach(uid) { return this.ctx.getWebSockets('u' + uid).length > 0 || this.ctx.getWebSockets('b' + uid).length > 0; }
  bgAlive(uid) { return this.lw && (Date.now() - (this.lw.get(uid) || 0) < 70000); }
  push(uid, obj) { const d = JSON.stringify(obj); for (const ws of this.ctx.getWebSockets('u' + uid)) { try { ws.send(d); } catch (_) {} } }

  async sendMail(email, code, ar) {
    const subject = ar ? `كود دخول LuminaCHAT: ${code}` : `Your LuminaCHAT code: ${code}`;
    const html = `<div style="font-family:Arial,sans-serif;background:#0a0718;color:#eee;padding:28px;border-radius:18px;max-width:460px;margin:auto;text-align:center"><h2 style="margin:0 0 6px;color:#f5c36b">Lumina<span style="color:#c9a4ff">CHAT</span></h2><p style="color:#b9b2dd">${ar ? 'كود الدخول بتاعك:' : 'Your sign-in code:'}</p><div style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#fff;margin:16px 0">${code}</div><p style="color:#8f88b8;font-size:13px">${ar ? 'صالح 10 دقايق. لو مش انت تجاهل الرسالة.' : 'Valid for 10 minutes. If this was not you, ignore this email.'}</p></div>`;
    let r = await this.env.MAILER.send({ from: this.env.MAIL_FROM, to: email, subject, html });
    if (!r.ok && this.env.MAIL_FALLBACK) r = await this.env.MAILER.send({ from: this.env.MAIL_FALLBACK, to: email, subject, html });
    return r;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === '/ws') {
        if (req.headers.get('upgrade') !== 'websocket') return J({ error: 'ws' }, 426);
        const u = this.me(req, url);
        if (!u) return new Response('unauthorized', { status: 401 });
        const [c, s] = Object.values(new WebSocketPair());
        const bg = url.searchParams.get('bg') === '1';
        this.ctx.acceptWebSocket(s, [(bg ? 'b' : 'u') + u.id]);
        s.serializeAttachment({ uid: u.id, bg });
        if (bg) { // Android background service: delivery + push events only, never shown as "online"
          this.lw = this.lw || new Map(); this.lw.set(u.id, Date.now());
          const pend = this.all('SELECT DISTINCT frm FROM msgs WHERE (a=? OR b=?) AND frm!=? AND dv=0 AND blk=0', u.id, u.id, u.id);
          if (pend.length) { this.sql.exec('UPDATE msgs SET dv=1 WHERE (a=? OR b=?) AND frm!=? AND dv=0 AND blk=0', u.id, u.id, u.id); for (const r of pend) this.push(r.frm, { t: 'dlv', by: u.id }); }
          const since = Number(url.searchParams.get('since')) || 0;
          const q = ((this.evq && this.evq.get(u.id)) || []).filter(e => since && e.ts > since);
          const pr = this.pr && this.pr.get(u.id);
          setTimeout(() => { try { s.send(JSON.stringify({ t: 'hello', now: Date.now() })); for (const e of q) { s.send(JSON.stringify({ t: 'ev', e })); if (e.t === 'ring' && !e.ack) this.ringAck(u.id, e); } } catch (_) {} }, 50);
          return new Response(null, { status: 101, webSocket: c });
        }
        this.sql.exec('UPDATE users SET seen=? WHERE id=?', Date.now(), u.id);
        const pend = this.all('SELECT DISTINCT frm FROM msgs WHERE (a=? OR b=?) AND frm!=? AND dv=0 AND blk=0', u.id, u.id, u.id);
        if (pend.length) { this.sql.exec('UPDATE msgs SET dv=1 WHERE (a=? OR b=?) AND frm!=? AND dv=0 AND blk=0', u.id, u.id, u.id); for (const r of pend) this.push(r.frm, { t: 'dlv', by: u.id }); }
        const pr = this.pr && this.pr.get(u.id);
        if (pr && Date.now() - pr.ts < 45000) setTimeout(() => { this.push(u.id, { t: 'call', from: pr.from, fromUser: pr.fromUser, kind: 'ring', data: pr.data }); this.push(pr.from, { t: 'call', from: u.id, kind: 'ringing' }); }, 1500);
        else {
          const gr = this.one("SELECT r.*, m.ts AS its FROM rmem m JOIN rooms r ON r.id=m.room WHERE m.uid=? AND m.st='inv' AND m.ts>? AND r.ended=0 ORDER BY m.ts DESC LIMIT 1", u.id, Date.now() - 45000);
          if (gr) { for (const j of this.rjoined(gr.id)) setTimeout(() => this.push(j, { t: 'gc', kind: 'reached', room: gr.id, uid: u.id }), 1500); const host = this.pub(this.usr(gr.host)); const g = gr.gid ? this.grp(gr.gid) : null; setTimeout(() => this.push(u.id, { t: 'gc', kind: 'ring', room: gr.id, from: gr.host, fromUser: host, video: !!gr.video, gid: gr.gid || null, gname: g ? g.name : null, gav: g ? g.avatar || null : null, n: this.rjoined(gr.id).length }), 1500); }
        }
        return new Response(null, { status: 101, webSocket: c });
      }
      if (p === '/api/upload') {
        const u = this.me(req, url); if (!u) return J({ error: 'auth' }, 401);
        const type = String(req.headers.get('x-type') || '');
        if (!/^(image|video|audio)\//.test(type)) return J({ error: 'bad_type' }, 400);
        const buf = await req.arrayBuffer();
        if (!buf.byteLength) return J({ error: 'empty' }, 400);
        if (buf.byteLength > 24 * 1024 * 1024) return J({ error: 'too_big' }, 413);
        const id = rnd(16);
        await this.env.MEDIA.put(id, buf, { metadata: { type, uid: u.id } });
        return J({ id, size: buf.byteLength });
      }
      const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
      if (p === '/api/code') {
        const email = String(body.email || '').trim().toLowerCase();
        if (!emailOk(email)) return J({ error: 'bad_email' }, 400);
        const c = this.one('SELECT sent FROM codes WHERE email=?', email);
        if (c && Date.now() - c.sent < 45000) return J({ error: 'wait' }, 429);
        const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        this.sql.exec('INSERT OR REPLACE INTO codes(email,code,exp,tries,sent) VALUES(?,?,?,?,?)', email, code, Date.now() + 600000, 0, Date.now());
        const r = await this.sendMail(email, code, body.lang === 'ar');
        if (!r.ok) return J({ error: 'send_failed' }, 502);
        return J({ sent: 1 });
      }
      if (p === '/api/verify') {
        const email = String(body.email || '').trim().toLowerCase();
        const c = this.one('SELECT * FROM codes WHERE email=?', email);
        if (!c || c.exp < Date.now()) return J({ error: 'expired' }, 400);
        if (c.tries >= 5) return J({ error: 'too_many' }, 429);
        if (String(body.code || '').trim() !== c.code) { this.sql.exec('UPDATE codes SET tries=tries+1 WHERE email=?', email); return J({ error: 'wrong_code' }, 400); }
        this.sql.exec('DELETE FROM codes WHERE email=?', email);
        let u = this.one('SELECT * FROM users WHERE email=?', email);
        if (!u) { this.sql.exec('INSERT INTO users(email,created,seen) VALUES(?,?,?)', email, Date.now(), Date.now()); u = this.one('SELECT * FROM users WHERE email=?', email); }
        const tok = rnd(32);
        this.sql.exec('INSERT INTO sessions(tok,uid,created) VALUES(?,?,?)', tok, u.id, Date.now());
        return J({ token: tok, user: { id: u.id, username: u.username, name: u.name, cc: u.cc, phone: u.phone } });
      }
      if (p === '/api/devlogin' && this.env.DEV_LOGIN === '1') { // local `wrangler dev` testing only; never set in production
        const email = String(body.email || '').toLowerCase(); let x = this.one('SELECT * FROM users WHERE email=?', email);
        if (!x) { this.sql.exec('INSERT INTO users(email,created,seen) VALUES(?,?,?)', email, Date.now(), Date.now()); x = this.one('SELECT * FROM users WHERE email=?', email); }
        const t = rnd(32); this.sql.exec('INSERT INTO sessions(tok,uid,created) VALUES(?,?,?)', t, x.id, Date.now()); return J({ token: t, id: x.id });
      }
      if (p === '/api/turncheck') return J({ turn: !!(this.env.TURN_KEY_ID && this.env.TURN_TOKEN) });
      const u = this.me(req, url);
      if (!u) return J({ error: 'auth' }, 401);
      if (p === '/api/wait') {
        this.lw = this.lw || new Map(); this.evq = this.evq || new Map(); this.wt = this.wt || new Map();
        this.lw.set(u.id, Date.now());
        const since = Number(url.searchParams.get('since')) || 0;
        const get = () => (this.evq.get(u.id) || []).filter(e => e.ts > since);
        if (!get().length) await new Promise(res => { const arr = this.wt.get(u.id) || []; arr.push(res); this.wt.set(u.id, arr); setTimeout(res, 25000); });
        this.lw.set(u.id, Date.now());
        const evs = get();
        if (since) for (const e of evs) if (e.t === 'ring' && !e.ack) this.ringAck(u.id, e);
        return J({ events: evs, now: Date.now() });
      }
      if (p === '/api/push/token') { // FCM registration token from the Android app (v1.4.5+)
        const t = String(body.token || '').trim(); if (!/^[\w:.-]{20,400}$/.test(t)) return J({ error: 'bad' }, 400);
        if (body.off) { this.sql.exec('DELETE FROM push WHERE tok=? AND uid=?', t, u.id); return J({ ok: 1 }); }
        this.sql.exec('INSERT OR REPLACE INTO push(tok,uid,ts) VALUES(?,?,?)', t, u.id, Date.now());
        if (Math.random() < 0.05) this.sql.exec('DELETE FROM push WHERE ts<?', Date.now() - 60 * 86400000);
        return J({ ok: 1, fcm: !!this.env.FCM_SA });
      }
      if (p === '/api/push/test' && this.env.DEV_LOGIN !== '1') { // owner-only diagnostics: proves the OAuth/JWT path with a dummy token
        if (!/^mt189991@gmail\.com$/i.test(u.email || '')) return J({ error: 'forbidden' }, 403);
        let r; try { r = await fcmSend(this.env, String(body.token || 'dummy-token-for-auth-check'), { t: 'test' }); } catch (e) { r = 'err ' + e.message; }
        return J({ result: r });
      }
      if (p === '/api/send' || p === '/api/read') { // notification actions (inline reply / mark as read) from the Android app without opening it
        const fake = { deserializeAttachment: () => ({ uid: u.id }), send: () => {} };
        const gid = Number(body.gid) || (Number(body.to) > 1000000 ? Number(body.to) - 1000000 : 0);
        let m;
        if (p === '/api/send') { const text = String(body.body || '').slice(0, 4000); if (!text.trim()) return J({ error: 'empty' }, 400); m = gid ? { t: 'gmsg', gid, body: text } : { t: 'msg', to: Number(body.to), body: text }; }
        else m = gid ? { t: 'gread', gid } : { t: 'read', with: Number(body.to) };
        await this.webSocketMessage(fake, JSON.stringify(m));
        return J({ ok: 1 });
      }
      if (p === '/api/ice') {
        const ice = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
        if (this.env.TURN_KEY_ID && this.env.TURN_TOKEN) {
          try {
            const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${this.env.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { authorization: `Bearer ${this.env.TURN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) });
            const d = await r.json(); if (d.iceServers) return J({ iceServers: [].concat(d.iceServers), turn: 1 });
          } catch (_) {}
        }
        return J({ iceServers: ice, turn: 0 });
      }
      if (p === '/api/call/decline') {
        const room = String(body.room || '');
        if (room) { const x = this.one("SELECT st FROM rmem WHERE room=? AND uid=?", room, u.id); if (x && x.st === 'inv') this.rleave(room, u.id, 'dec'); return J({ ok: 1 }); }
        const from = Number(body.from); if (!from) return J({ error: 'bad' }, 400);
        this.pr = this.pr || new Map(); const pq = this.pr.get(u.id); if (pq && pq.from === from) this.pr.delete(u.id);
        const key = this.logKey(u.id, from); if (key && key.startsWith('p')) this.pfin(key, 'declined');
        this.push(from, { t: 'call', from: u.id, fromUser: this.pub(u), kind: 'decline' });
        return J({ ok: 1 });
      }
      if (p === '/api/status/like') { // ❤️ toggle; the poster sees who liked it
        const sid = Number(body.id); const st = this.one('SELECT uid FROM statuses WHERE id=?', sid);
        if (!st || st.uid === u.id || !this.canSeeSt(u.id, st.uid)) return J({ error: 'not_found' }, 404);
        const on = body.on !== false && body.on !== 0;
        if (on) { const had = this.one('SELECT 1 AS x FROM status_likes WHERE sid=? AND uid=?', sid, u.id);
          this.sql.exec('INSERT OR IGNORE INTO status_likes(sid,uid,ts) VALUES(?,?,?)', sid, u.id, Date.now());
          this.sql.exec('INSERT OR IGNORE INTO status_views(sid,uid,ts) VALUES(?,?,?)', sid, u.id, Date.now());
          if (!had) this.push(st.uid, { t: 'slike', sid, by: this.pub(u) }); }
        else this.sql.exec('DELETE FROM status_likes WHERE sid=? AND uid=?', sid, u.id);
        return J({ ok: 1, liked: on, n: this.one('SELECT COUNT(*) AS n FROM status_likes WHERE sid=?', sid).n });
      }
      if (p === '/api/status/reply') { // reply → poster's 1:1 chat as a message quoting the status
        const text = String(body.body || '').trim().slice(0, 4000); if (!text) return J({ error: 'empty' }, 400);
        const sr = this.srmeta(Number(body.id), u.id); if (!sr) return J({ error: 'not_found' }, 404);
        if (this.blk(u.id, sr.to)) return J({ error: 'blocked' }, 403);
        const fake = { deserializeAttachment: () => ({ uid: u.id }), send: () => {} };
        const id = await this.webSocketMessage(fake, JSON.stringify({ t: 'msg', to: sr.to, body: text, kind: 'sreply', sid: Number(body.id), cid: body.cid }));
        return J({ ok: 1, id: id || null, to: sr.to });
      }
      if (p === '/api/status/seen') {
        const st = this.one('SELECT uid FROM statuses WHERE id=?', Number(body.id));
        if (st && st.uid !== u.id && this.canSeeSt(u.id, st.uid)) this.sql.exec('INSERT OR IGNORE INTO status_views(sid,uid,ts) VALUES(?,?,?)', Number(body.id), u.id, Date.now());
        return J({ ok: 1 });
      }
      if (p === '/api/lang') { const l = String(body.lang || ''); if (NT[l]) this.sql.exec('UPDATE users SET lang=? WHERE id=?', l, u.id); return J({ ok: 1 }); }
      if (p === '/api/block') {
        const x = Number(body.uid); if (!x || x === u.id || !this.usr(x)) return J({ error: 'bad' }, 400);
        if (body.on === false) this.sql.exec('DELETE FROM blocks WHERE uid=? AND bid=?', u.id, x);
        else this.sql.exec('INSERT OR IGNORE INTO blocks(uid,bid,ts) VALUES(?,?,?)', u.id, x, Date.now());
        // presence/photo the blocked user sees changes: nudge their clients to refresh this profile (no hint of why)
        this.push(x, { t: 'prof', uid: u.id });
        return J({ ok: 1, blocked: body.on !== false });
      }
      if (p === '/api/blocks') return J({ users: this.all('SELECT bid FROM blocks WHERE uid=? ORDER BY ts DESC', u.id).map(r => this.pubFor(this.usr(r.bid), u.id)).filter(Boolean) });
      if (p === '/api/dels') {
        const since = Number(url.searchParams.get('since')) || 0;
        return J({ dels: this.all('SELECT g,cid,mid,ts,al FROM dels WHERE uid=? AND ts>? ORDER BY ts LIMIT 500', u.id, since), now: Date.now() });
      }
      if (p === '/api/msg/del') {
        const mid = Number(body.id), gid = Number(body.gid) || 0, all = !!body.all;
        let row, cid, members;
        if (gid) { if (!this.isMem(gid, u.id)) return J({ error: 'not_member' }, 403); row = this.one('SELECT * FROM gmsgs WHERE id=? AND gid=?', mid, gid); cid = gid; }
        else { row = this.one('SELECT * FROM msgs WHERE id=? AND (a=? OR b=?)', mid, u.id, u.id); if (row) cid = row.a === u.id ? row.b : row.a; }
        if (!row) return J({ ok: 1, gone: 1 });
        if (!all) { // delete for me
          this.sql.exec('INSERT OR IGNORE INTO hidden(uid,g,mid) VALUES(?,?,?)', u.id, gid ? 1 : 0, mid);
          const ts = this.logDel(u.id, gid ? 1 : 0, cid, mid);
          this.push(u.id, { t: 'mdel', id: mid, gid: gid || null, peer: gid ? null : cid, ts });
          return J({ ok: 1 });
        }
        if (row.frm !== u.id || row.kind === 'sys' || row.kind === 'call') return J({ error: 'not_allowed' }, 403);
        if (gid) {
          const wasLast = !this.one('SELECT 1 AS x FROM gmsgs WHERE gid=? AND id>?', gid, mid);
          this.sql.exec('DELETE FROM gmsgs WHERE id=?', mid); this.sql.exec('DELETE FROM hidden WHERE g=1 AND mid=?', mid); this.repGone(gid, 0, 0, mid);
          members = this.gmem(gid);
          for (const x of members) { const ts = this.logDel(x, 1, gid, mid, 1); this.push(x, { t: 'mdel', id: mid, gid, ts, all: 1 }); if (x !== u.id) this.notify(x, { t: 'del', from: 1000000 + gid, last: wasLast }); }
        } else {
          const wasLast = !this.one('SELECT 1 AS x FROM msgs WHERE a=? AND b=? AND id>?', row.a, row.b, mid);
          this.sql.exec('DELETE FROM msgs WHERE id=?', mid); this.sql.exec('DELETE FROM hidden WHERE g=0 AND mid=?', mid); this.repGone(0, row.a, row.b, mid);
          for (const x of [u.id, cid]) { const ts = this.logDel(x, 0, x === u.id ? cid : u.id, mid, 1); this.push(x, { t: 'mdel', id: mid, peer: x === u.id ? cid : u.id, ts, all: 1 }); }
          if (!row.rd && !row.blk) this.notify(cid, { t: 'del', from: u.id, last: wasLast });
        }
        if (row.meta && row.kind) { try { const mt = JSON.parse(row.meta); if (mt && /^[a-f0-9]{32}$/.test(mt.id || '')) await this.env.MEDIA.delete(mt.id); } catch (_) {} }
        return J({ ok: 1 });
      }
      const aiLinks = { app: this.env.AI_APP_URL || null, web: 'https://luminasouls-ai.mt189991.workers.dev', tg: 'https://t.me/LuminaSoulsAI_bot' };
      if (p === '/api/ai/history') return J({ links: aiLinks, messages: this.all('SELECT id,role,content,ts FROM ai_messages WHERE uid=? ORDER BY id DESC LIMIT 100', u.id).reverse() });
      if (p === '/api/ai/clear') { this.sql.exec('DELETE FROM ai_messages WHERE uid=?', u.id); this.push(u.id, { t: 'ai', clear: 1 }); return J({ ok: 1 }); }
      if (p === '/api/ai/send') {
        const text = String(body.text || '').trim().slice(0, 2000); if (!text) return J({ error: 'empty' }, 400);
        const LIMIT = 30, HOUR = 3600000, now = Date.now();
        const used = this.all('SELECT ts FROM ai_messages WHERE uid=? AND role=? AND ts>? ORDER BY ts', u.id, 'user', now - HOUR);
        if (used.length >= LIMIT) return J({ error: 'rate', links: aiLinks, limit: LIMIT, retry: Math.max(1, Math.ceil((used[0].ts + HOUR - now) / 60000)) }, 429);
        this.aiBusy = this.aiBusy || new Set(); if (this.aiBusy.has(u.id)) return J({ error: 'busy' }, 429);
        this.sql.exec('INSERT INTO ai_messages(uid,role,content,ts) VALUES(?,?,?,?)', u.id, 'user', text, now);
        const um = { id: this.one('SELECT last_insert_rowid() AS id').id, role: 'user', content: text, ts: now };
        this.push(u.id, { t: 'ai', m: um });
        const history = this.all('SELECT role,content FROM ai_messages WHERE uid=? ORDER BY id DESC LIMIT 14', u.id).reverse();
        const lang = NT[body.lang] ? body.lang : this.ulang(u.id);
        let r; this.aiBusy.add(u.id);
        const fake = this.env.DEV_LOGIN === '1' && /^__(fake|quota)/.test(text); // local tests only
        try { r = fake ? (text.startsWith('__quota') ? { ok: false, error: 'quota' } : { ok: true, text: 'Fake **reply** (' + lang + '):\n1. step one\n- bullet https://luminasouls.xyz' }) : this.env.LAI ? await this.env.LAI.ask({ history, lang, name: u.name || u.username, email: u.email }) : { ok: false, error: 'no_ai' }; }
        catch (_) { r = { ok: false, error: 'ai' }; } finally { this.aiBusy.delete(u.id); }
        if (!r || !r.ok) { this.sql.exec('DELETE FROM ai_messages WHERE id=?', um.id); this.push(u.id, { t: 'ai', drop: um.id }); return J({ error: (r && r.error) === 'quota' ? 'quota' : 'ai', links: aiLinks, drop: um.id }, 502); }
        const ts = Date.now(); this.sql.exec('INSERT INTO ai_messages(uid,role,content,ts) VALUES(?,?,?,?)', u.id, 'assistant', r.text, ts);
        const am = { id: this.one('SELECT last_insert_rowid() AS id').id, role: 'assistant', content: r.text, ts };
        this.push(u.id, { t: 'ai', m: am });
        if (Math.random() < 0.02) this.sql.exec('DELETE FROM ai_messages WHERE id IN (SELECT id FROM ai_messages WHERE uid=? ORDER BY id DESC LIMIT -1 OFFSET 400)', u.id);
        return J({ user: um, reply: am, left: LIMIT - used.length - 1 });
      }
      if (p === '/api/me') return J({ user: { id: u.id, username: u.username, name: u.name, cc: u.cc, phone: u.phone, email: u.email, avatar: u.avatar || null, bio: u.bio || '' } });
      if (p === '/api/status' && req.method === 'POST') {
        const kind = ['text', 'image', 'video'].includes(body.kind) ? body.kind : 'text';
        const media = kind === 'text' ? null : (/^[a-f0-9]{32}$/.test(body.media || '') ? body.media : null);
        const text = String(body.body || '').slice(0, 700);
        if (kind !== 'text' && !media) return J({ error: 'media' }, 400);
        if (kind === 'text' && !text.trim()) return J({ error: 'empty' }, 400);
        this.sql.exec('INSERT INTO statuses(uid,kind,body,media,bg,ts) VALUES(?,?,?,?,?,?)', u.id, kind, text, media, String(body.bg || '').slice(0, 20), Date.now());
        return J({ ok: 1 });
      }
      if (p === '/api/status/del') { this.sql.exec('DELETE FROM statuses WHERE id=? AND uid=?', Number(body.id), u.id); return J({ ok: 1 }); }
      if (p === '/api/statuses') {
        const since = Date.now() - 86400000;
        this.sql.exec('DELETE FROM statuses WHERE ts<?', since);
        const peers = this.all('SELECT DISTINCT CASE WHEN a=? THEN b ELSE a END AS p FROM msgs WHERE a=? OR b=?', u.id, u.id, u.id).map(r => r.p);
        const gpeers = this.all('SELECT DISTINCT m2.uid AS p FROM gmembers m1 JOIN gmembers m2 ON m1.gid=m2.gid WHERE m1.uid=? AND m2.uid!=?', u.id, u.id).map(r => r.p);
        const owners = this.ownerIds();
        const ids = [u.id, ...[...new Set([...peers, ...gpeers, ...owners])].filter(x => x !== u.id && !this.blkAny(u.id, x))];
        const rows = this.all(`SELECT * FROM statuses WHERE ts>=? AND uid IN (${ids.map(() => '?').join(',')}) ORDER BY ts`, since, ...ids);
        const by = {};
        this.sql.exec('DELETE FROM status_views WHERE sid NOT IN (SELECT id FROM statuses)');
        const seenBy = {}; for (const v of this.all('SELECT v.sid, v.uid, v.ts FROM status_views v JOIN statuses s ON s.id=v.sid WHERE s.uid=? ORDER BY v.ts DESC', u.id)) (seenBy[v.sid] = seenBy[v.sid] || []).push({ user: this.pub(this.usr(v.uid)), ts: v.ts });
        const mine = new Set(this.all('SELECT sid FROM status_views WHERE uid=?', u.id).map(r => r.sid));
        this.sql.exec('DELETE FROM status_likes WHERE sid NOT IN (SELECT id FROM statuses)');
        const likedBy = {}; for (const v of this.all('SELECT l.sid, l.uid, l.ts FROM status_likes l JOIN statuses s ON s.id=l.sid WHERE s.uid=? ORDER BY l.ts DESC', u.id)) (likedBy[v.sid] = likedBy[v.sid] || []).push(v.uid);
        const iLiked = new Set(this.all('SELECT sid FROM status_likes WHERE uid=?', u.id).map(r => r.sid));
        for (const r of rows) { const own = r.uid === u.id; const lk = new Set(own ? likedBy[r.id] || [] : []);
          (by[r.uid] = by[r.uid] || []).push({ id: r.id, kind: r.kind, body: r.body, media: r.media, bg: r.bg, ts: r.ts, seen: mine.has(r.id), liked: own ? undefined : iLiked.has(r.id),
            views: own ? (seenBy[r.id] || []).map(v => ({ ...v, liked: lk.has(v.user.id) })) : undefined, likes: own ? (likedBy[r.id] || []).length : undefined }); }
        const others = Object.keys(by).filter(k => +k !== u.id).map(k => { const usr = this.pub(this.one('SELECT * FROM users WHERE id=?', +k)); if (owners.includes(+k)) usr.official = true; return { user: usr, items: by[k], official: owners.includes(+k) }; })
          .sort((x, y) => (y.official ? 1 : 0) - (x.official ? 1 : 0) || y.items.at(-1).ts - x.items.at(-1).ts);
        return J({ me: by[u.id] || [], others, official: this.isOwner(u) });
      }
      if (p === '/api/logout') { const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''); this.sql.exec('DELETE FROM sessions WHERE tok=?', t); return J({ ok: 1 }); }
      if (p === '/api/profile') {
        const username = String(body.username || '').trim().toLowerCase().replace(/^@/, '');
        const name = String(body.name || '').trim().slice(0, 40);
        const cc = String(body.cc || '').replace(/[^\d+]/g, '').slice(0, 6);
        const phone = String(body.phone || '').replace(/\D/g, '').slice(0, 15);
        if (!/^[a-z][a-z0-9_]{3,19}$/.test(username)) return J({ error: 'bad_username' }, 400);
        if (!name) return J({ error: 'bad_name' }, 400);
        const t = this.one('SELECT id FROM users WHERE username=? AND id!=?', username, u.id);
        if (t) return J({ error: 'taken' }, 409);
        if (username === String(this.env.OWNER_USERNAME || 'the LuminaSouls team') && String(u.email || '').toLowerCase() !== String(this.env.OWNER_EMAIL || 'support@luminasouls.xyz').toLowerCase()) return J({ error: 'taken' }, 409); // the official account name is reserved
        const avatar = body.avatar === undefined ? u.avatar : (/^[a-f0-9]{32}$/.test(body.avatar || '') ? body.avatar : null);
        const bio = body.bio === undefined ? u.bio : String(body.bio || '').slice(0, 140);
        this.sql.exec('UPDATE users SET username=?, name=?, cc=?, phone=?, avatar=?, bio=? WHERE id=?', username, name, cc, phone, avatar, bio, u.id);
        return J({ ok: 1 });
      }
      if (p === '/api/search') {
        const q = String(url.searchParams.get('q') || '').trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '');
        if (q.length < 2) return J({ users: [] });
        return J({ users: this.all("SELECT * FROM users WHERE username LIKE ? AND id!=? AND username IS NOT NULL LIMIT 20", q + '%', u.id).map(x => this.pubFor(x, u.id)) });
      }
      if (p === '/api/user') { const x = this.pubFor(this.one('SELECT * FROM users WHERE id=?', Number(url.searchParams.get('id'))), u.id); if (x) x.blocked = this.blk(u.id, x.id); return J({ user: x }); }
      if (p === '/api/calls') {
        const rows = this.all('SELECT * FROM calls WHERE uid=? ORDER BY id DESC LIMIT 100', u.id);
        const cache = {}; const pu = id => (id in cache) ? cache[id] : (cache[id] = this.pub(this.usr(id)));
        return J({ calls: rows.map(r => { const g = r.gid ? this.grp(r.gid) : null; return { id: r.id, peer: r.peer ? pu(r.peer) : null, group: g ? { id: g.id, name: g.name, avatar: g.avatar || null, member: this.isMem(g.id, u.id) } : null, multi: !r.gid && !r.room.startsWith('p'), video: !!r.video, dir: r.dir, st: r.st, ts: r.ts, dur: Math.round((r.dur || 0) / 1000) }; }) });
      }
      if (p === '/api/groups') {
        const gs = this.all('SELECT g.* FROM groups g JOIN gmembers m ON m.gid=g.id WHERE m.uid=?', u.id).map(g => this.gpub(g, u.id));
        gs.sort((a, b) => ((b.last && b.last.ts) || b.created) - ((a.last && a.last.ts) || a.created));
        return J({ groups: gs });
      }
      if (p === '/api/group') {
        const g = this.grp(url.searchParams.get('id')); if (!g || !this.isMem(g.id, u.id)) return J({ error: 'not_member' }, 403);
        return J({ group: this.gpub(g, u.id), members: this.gmem(g.id).map(id => this.pubFor(this.usr(id), u.id)).filter(Boolean) });
      }
      if (p === '/api/group/create') {
        const name = String(body.name || '').trim().slice(0, 50); if (!name) return J({ error: 'bad_name' }, 400);
        const avatar = /^[a-f0-9]{32}$/.test(body.avatar || '') ? body.avatar : null;
        const mem = [...new Set((body.members || []).map(Number))].filter(x => x && x !== u.id && this.usr(x) && !this.blk(x, u.id)).slice(0, 255);
        if (!mem.length && !(body.members || []).length) return J({ error: 'no_members' }, 400);
        const now = Date.now();
        this.sql.exec('INSERT INTO groups(name,avatar,owner,created) VALUES(?,?,?,?)', name, avatar, u.id, now);
        const gid = this.one('SELECT last_insert_rowid() AS id').id;
        for (const x of [u.id, ...mem]) this.sql.exec('INSERT OR IGNORE INTO gmembers(gid,uid,joined,lastread) VALUES(?,?,?,0)', gid, x, now);
        this.gsys(gid, u.id, 'create', name);
        return J({ group: this.gpub(this.grp(gid), u.id) });
      }
      if (p.startsWith('/api/group/')) {
        const g = this.grp(body.gid); if (!g || !this.isMem(g.id, u.id)) return J({ error: 'not_member' }, 403);
        const owner = g.owner === u.id;
        if (p === '/api/group/add') {
          const ids = [...new Set((body.uids || [body.uid]).map(Number))].filter(x => x && this.usr(x) && !this.isMem(g.id, x) && !this.blk(x, u.id));
          if (this.gmem(g.id).length + ids.length > 256) return J({ error: 'full' }, 400);
          for (const x of ids) { this.sql.exec('INSERT OR IGNORE INTO gmembers(gid,uid,joined,lastread) VALUES(?,?,?,0)', g.id, x, Date.now()); const xu = this.usr(x); this.gsys(g.id, u.id, 'add', xu.name || xu.username); }
          return J({ ok: 1 });
        }
        if (p === '/api/group/remove') {
          const x = Number(body.uid); if (!owner) return J({ error: 'not_admin' }, 403); if (x === u.id || !this.isMem(g.id, x)) return J({ error: 'bad' }, 400);
          const xu = this.usr(x); this.gsys(g.id, u.id, 'remove', xu.name || xu.username);
          this.sql.exec('DELETE FROM gmembers WHERE gid=? AND uid=?', g.id, x);
          this.push(x, { t: 'grp', kind: 'removed', gid: g.id });
          return J({ ok: 1 });
        }
        if (p === '/api/group/rename') {
          if (!owner) return J({ error: 'not_admin' }, 403);
          const name = body.name === undefined ? g.name : String(body.name || '').trim().slice(0, 50); if (!name) return J({ error: 'bad_name' }, 400);
          const avatar = body.avatar === undefined ? g.avatar : (/^[a-f0-9]{32}$/.test(body.avatar || '') ? body.avatar : null);
          this.sql.exec('UPDATE groups SET name=?, avatar=? WHERE id=?', name, avatar, g.id);
          if (name !== g.name) this.gsys(g.id, u.id, 'rename', name); else for (const x of this.gmem(g.id)) this.push(x, { t: 'grp', kind: 'upd', gid: g.id });
          return J({ ok: 1 });
        }
        if (p === '/api/group/leave') {
          this.gsys(g.id, u.id, 'leave', '');
          this.sql.exec('DELETE FROM gmembers WHERE gid=? AND uid=?', g.id, u.id);
          const rest = this.gmem(g.id);
          if (!rest.length) { this.sql.exec('DELETE FROM groups WHERE id=?', g.id); this.sql.exec('DELETE FROM gmsgs WHERE gid=?', g.id); }
          else if (owner) this.sql.exec('UPDATE groups SET owner=? WHERE id=?', rest[0], g.id);
          return J({ ok: 1 });
        }
        return J({ error: 'not_found' }, 404);
      }
      if (p === '/api/gmessages') {
        const gid = Number(url.searchParams.get('gid')); if (!this.isMem(gid, u.id)) return J({ error: 'not_member' }, 403);
        const before = Number(url.searchParams.get('before')) || 1e15;
        const ms = this.all('SELECT id,gid,frm,body,ts,kind,meta,rep FROM gmsgs WHERE gid=? AND id<? AND id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=1) ORDER BY id DESC LIMIT 60', gid, before, u.id).reverse();
        const us = {}; for (const m of ms) if (!us[m.frm]) us[m.frm] = this.pubFor(this.usr(m.frm), u.id);
        return J({ messages: ms, users: us });
      }
      if (p === '/api/chats') {
        const vis = `(x.frm=? OR x.blk=0) AND x.id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=0)`;
        const rows = this.all(`SELECT m.*, (SELECT COUNT(*) FROM msgs x WHERE x.a=m.a AND x.b=m.b AND x.frm!=? AND x.rd=0 AND x.blk=0 AND x.id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=0)) AS unread FROM msgs m JOIN (SELECT a,b,MAX(id) mid FROM msgs x WHERE (a=? OR b=?) AND ${vis} GROUP BY a,b) t ON m.id=t.mid ORDER BY m.id DESC LIMIT 100`, u.id, u.id, u.id, u.id, u.id, u.id);
        return J({ chats: rows.map(r => { const peer = r.a === u.id ? r.b : r.a; const pu = this.pubFor(this.one('SELECT * FROM users WHERE id=?', peer), u.id); if (pu) pu.blocked = this.blk(u.id, peer); return { peer: pu, last: { id: r.id, body: r.body, ts: r.ts, frm: r.frm, rd: r.rd, kind: r.kind, meta: r.kind === 'call' ? r.meta : undefined }, unread: r.unread }; }).filter(c => c.peer) });
      }
      if (p === '/api/messages') {
        const w = Number(url.searchParams.get('with')); const a = Math.min(u.id, w), b = Math.max(u.id, w);
        const before = Number(url.searchParams.get('before')) || 1e15;
        const ms = this.all('SELECT id,frm,body,ts,rd,dv,kind,meta,rep FROM msgs WHERE a=? AND b=? AND id<? AND (frm=? OR blk=0) AND id NOT IN (SELECT mid FROM hidden WHERE uid=? AND g=0) ORDER BY id DESC LIMIT 60', a, b, before, u.id, u.id).reverse();
        return J({ messages: ms });
      }
      return J({ error: 'not_found' }, 404);
    } catch (e) { return J({ error: 'server', detail: String(e.message || e).slice(0, 120) }, 500); }
  }

  async webSocketMessage(ws, data) {
    let m; try { m = JSON.parse(data); } catch (_) { return; }
    const { uid } = ws.deserializeAttachment() || {};
    if (!uid) return;
    if (m.t === 'ping') return ws.send('{"t":"pong"}');
    if (m.t === 'gc') return this.gc(ws, uid, m);
    if (m.t === 'gmsg') return this.gmsg(uid, m);
    if (m.t === 'gread') { const gid = Number(m.gid); const mx = this.one('SELECT MAX(id) AS id FROM gmsgs WHERE gid=?', gid); if (mx && mx.id) this.sql.exec('UPDATE gmembers SET lastread=? WHERE gid=? AND uid=?', mx.id, gid, uid); this.push(uid, { t: 'rself', gid }); this.notifySelfRead(uid, 1000000 + gid); return; }
    if (m.t === 'gtyping') { const gid = Number(m.gid); if (!this.isMem(gid, uid)) return; const me = this.usr(uid); for (const x of this.gmem(gid)) if (x !== uid && !this.blk(x, uid)) this.push(x, { t: 'gtyping', gid, from: uid, name: me.name || me.username }); return; }
    const to = Number(m.to || m.with);
    if (!to || to === uid || !this.one('SELECT id FROM users WHERE id=?', to)) return;
    const a = Math.min(uid, to), b = Math.max(uid, to);
    const iBlocked = this.blk(uid, to), theyBlocked = this.blk(to, uid);
    if (m.t === 'msg') {
      if (iBlocked) return; // the client shows "unblock to message" instead of the composer
      let kind = ['image', 'video', 'audio'].includes(m.kind) ? m.kind : null;
      let meta = null;
      if (kind) { meta = this.cmeta(m.meta); if (!meta) return; }
      else if (m.kind === 'sreply') { const sr = this.srmeta(Number(m.sid), uid); if (!sr || sr.to !== to) return; kind = 'sreply'; meta = sr.meta; }
      const body = String(m.body || '').slice(0, 4000); if (!body.trim() && !kind) return;
      const ts = Date.now(); const rp = this.mkRep(m.reply, 0, uid, to);
      this.sql.exec('INSERT INTO msgs(a,b,frm,body,ts,kind,meta,blk,rep) VALUES(?,?,?,?,?,?,?,?,?)', a, b, uid, body, ts, kind, meta, theyBlocked ? 1 : 0, rp);
      const id = this.one('SELECT last_insert_rowid() AS id').id;
      if (theyBlocked) { // silently dropped: the sender sees it as sent (one tick), the blocker never receives it
        this.push(uid, { t: 'msg', m: { id, frm: uid, to, body, ts, rd: 0, dv: 0, kind, meta, rep: rp }, from: this.pub(this.usr(uid)), cid: m.cid }); return; }
      const dv = this.reach(to) ? 1 : 0;
      if (dv) this.sql.exec('UPDATE msgs SET dv=1 WHERE id=?', id);
      const me = this.pub(this.one('SELECT * FROM users WHERE id=?', uid));
      const out = { t: 'msg', m: { id, frm: uid, to, body, ts, rd: 0, dv, kind, meta, rep: rp }, from: me, cid: m.cid };
      this.push(to, out); this.push(uid, out);
      const nb = kind === 'sreply' ? (NT[this.ulang(to)] || NT.ar).sreply + ': ' + body.slice(0, 100) : kind ? this.ntext(to, kind) : body.slice(0, 120);
      this.notify(to, { t: 'msg', from: uid, name: me.name || me.username, body: nb, kind: kind === 'sreply' ? '' : kind, av: me.avatar || '', mid: id });
      return id;
    } else if (m.t === 'read') {
      this.sql.exec('UPDATE msgs SET rd=1, dv=1 WHERE a=? AND b=? AND frm=? AND rd=0 AND blk=0', a, b, to);
      this.push(uid, { t: 'rself', peer: to }); this.notifySelfRead(uid, to);
      if (iBlocked || theyBlocked) return;
      this.push(to, { t: 'read', by: uid });
    } else if (m.t === 'typing') {
      if (!iBlocked && !theyBlocked) this.push(to, { t: 'typing', from: uid });
    } else if (m.t === 'call') {
      if (iBlocked || theyBlocked) { // silently dropped; a blocked caller just hears "Calling…" until they give up
        if (m.kind === 'ring' && theyBlocked && !iBlocked) this.sql.exec('INSERT INTO calls(uid,peer,room,video,dir,st,ts,fin) VALUES(?,?,?,?,?,?,?,1)', uid, to, 'p' + rnd(6), m.data && m.data.video ? 1 : 0, 'out', 'out', Date.now());
        return; }
      const me = this.pub(this.one('SELECT * FROM users WHERE id=?', uid));
      this.pr = this.pr || new Map();
      if (m.kind === 'ring') {
        const key = 'p' + rnd(6), now = Date.now(), v = m.data && m.data.video ? 1 : 0;
        this.sql.exec('INSERT INTO calls(uid,peer,room,video,dir,st,ts) VALUES(?,?,?,?,?,?,?)', uid, to, key, v, 'out', 'out', now);
        this.sql.exec('INSERT INTO calls(uid,peer,room,video,dir,st,ts) VALUES(?,?,?,?,?,?,?)', to, uid, key, v, 'in', 'missed', now);
        this.pr.set(to, { from: uid, fromUser: me, data: m.data, ts: Date.now() });
        this.notify(to, { t: 'ring', from: uid, name: me.name || me.username, video: !!(m.data && m.data.video), av: me.avatar || '' });
        if (this.ctx.getWebSockets('u' + to).length === 0) return; // bg-service delivery acks via ringAck() // caller stays on "Calling…" until the callee's device acks (WS connect or /api/wait)
        ws.send(JSON.stringify({ t: 'call', from: to, kind: 'ringing' }));
      } else if (['end', 'decline', 'accept', 'busy'].includes(m.kind)) {
        const key = this.logKey(uid, to), now = Date.now();
        if (key && key.startsWith('p')) {
          if (m.kind === 'accept') this.sql.exec("UPDATE calls SET st='ok', ans=? WHERE room=? AND ans IS NULL", now, key);
          else if (!this.one('SELECT 1 AS x FROM rooms WHERE pkey=? AND ended=0', key)) this.pfin(key, m.kind === 'decline' ? 'declined' : m.kind === 'busy' ? 'busy' : 'end');
        }
        const pp = this.pr.get(to); if (pp && pp.from === uid) { this.pr.delete(to); if (m.kind === 'end') this.notify(to, { t: 'cancel', from: uid }); }
        const pq = this.pr.get(uid); if (pq && pq.from === to) this.pr.delete(uid);
      }
      this.push(to, { t: 'call', from: uid, fromUser: me, kind: m.kind, data: m.data });
    }
  }
  async webSocketClose(ws) { const { uid, bg } = ws.deserializeAttachment() || {}; if (uid && !bg) this.sql.exec('UPDATE users SET seen=? WHERE id=?', Date.now(), uid); }
}
