// GTC registration bot — Cloudflare Worker.
//   POST /apply  ← the registration form (JSON). Saves the application, notifies admins in Telegram.
//   POST /tg     ← Telegram webhook. /start <key> makes a chat an admin; /export sends the .xlsx.
//   POST /feedback ← ratings from the site concept (billsharifzade.github.io/gtc). One Telegram
//                    message per reviewer session, edited in place as they rate; sent to the chats
//                    in feedback_chats (/feedback_here), or to the first admin when that is empty.
// Secrets (set with `wrangler secret`, never committed): BOT_TOKEN, ADMIN_KEY, WEBHOOK_SECRET.
import { buildXlsx, formatLocal } from './xlsx.js';

const COURSE = 'Cybersecurity BootCamp (from Zero to Hero)';

let schemaReady;
function db(env) {
  schemaReady ??= env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL,
      name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
      company TEXT, position TEXT, format TEXT, seats INTEGER, comment TEXT, course TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS admins (chat_id INTEGER PRIMARY KEY, name TEXT, added_at INTEGER)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS feedback_chats (chat_id INTEGER PRIMARY KEY)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS feedback_msgs (session TEXT NOT NULL, chat_id INTEGER NOT NULL, message_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (session, chat_id))`),
  ]).catch(e => { schemaReady = undefined; throw e; });
  return schemaReady.then(() => env.DB);
}

const html = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

async function tg(env, method, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: isForm ? undefined : { 'Content-Type': 'application/json' },
    body: isForm ? body : JSON.stringify(body),
  });
  if (!res.ok) console.error('telegram', method, res.status, await res.text());
  return res.ok;
}
const say = (env, chat_id, text) => tg(env, 'sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true });
// Same as tg(), but returns Telegram's JSON so callers can read message_id or the error text
async function tgJson(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!data.ok && !/not modified/.test(data.description || '')) console.error('telegram', method, data.description);
  return data;
}

/* ---------- Form endpoint ---------- */
function cors(env, req) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim());
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

async function apply(req, env, ctx) {
  const h = cors(env, req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);

  let d;
  try { d = JSON.parse((await req.text()).slice(0, 20000)); } catch { return json({ error: 'json' }, 400, h); }
  if (!d || typeof d !== 'object') return json({ error: 'json' }, 400, h);
  if (d.website) return json({ ok: true }, 200, h); // honeypot field: bots fill it, people never see it

  const a = {
    name: clean(d.name, 120), phone: clean(d.phone, 40), email: clean(d.email, 160).toLowerCase(),
    company: clean(d.company, 160), position: clean(d.position, 160),
    format: d.format === 'Онлайн' ? 'Онлайн' : 'Очно',
    seats: Math.min(50, Math.max(1, parseInt(d.seats, 10) || 1)),
    comment: String(d.comment ?? '').trim().slice(0, 1500),
  };
  if (a.name.length < 2 || a.phone.replace(/\D/g, '').length < 9 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email))
    return json({ error: 'invalid' }, 422, h);

  const DB = await db(env);
  const now = Date.now();
  // Flood guard, and a double-tap of the submit button is saved once
  const recent = await DB.prepare('SELECT COUNT(*) AS n FROM applications WHERE created_at > ?').bind(now - 60_000).first();
  if (recent.n >= 30) return json({ error: 'busy' }, 429, h);
  const dup = await DB.prepare('SELECT id FROM applications WHERE email = ? AND phone = ? AND created_at > ?').bind(a.email, a.phone, now - 600_000).first();
  if (dup) return json({ ok: true }, 200, h);

  const { meta } = await DB.prepare(
    'INSERT INTO applications (created_at, name, phone, email, company, position, format, seats, comment, course) VALUES (?,?,?,?,?,?,?,?,?,?)'
  ).bind(now, a.name, a.phone, a.email, a.company, a.position, a.format, a.seats, a.comment, COURSE).run();

  ctx.waitUntil((async () => {
    const { results } = await DB.prepare('SELECT chat_id FROM admins').all();
    const text = [
      `<b>Новая заявка № ${meta.last_row_id}</b>`, html(COURSE), '',
      `<b>${html(a.name)}</b>`, `Телефон: ${html(a.phone)}`, `Почта: ${html(a.email)}`,
      a.company ? `Компания: ${html(a.company)}` : null, a.position ? `Должность: ${html(a.position)}` : null,
      `Формат: ${a.format} · слушателей: ${a.seats}`, a.comment ? `\n${html(a.comment)}` : null,
    ].filter(v => v != null).join('\n');
    await Promise.all(results.map(r => say(env, r.chat_id, text)));
  })());
  return json({ ok: true }, 200, h);
}

/* ---------- Concept feedback ---------- */
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
async function feedbackChats(DB) {
  const { results } = await DB.prepare('SELECT chat_id FROM feedback_chats').all();
  if (results.length) return results.map(r => r.chat_id);
  const first = await DB.prepare('SELECT chat_id FROM admins ORDER BY added_at ASC LIMIT 1').first();
  return first ? [first.chat_id] : [];
}
// The concept sends the reviewer's device, so desktop and phone ratings are told apart without
// the reviewer having to write it into their name.
const DEVICE_ICON = { 'Телефон': '📱', 'Планшет': '📟', 'Компьютер': '🖥' };
function deviceLine(dev) {
  if (!dev || typeof dev !== 'object') return null;
  const type = clean(dev.type, 20), w = parseInt(dev.w, 10), h = parseInt(dev.h, 10);
  if (!type) return null;
  const extra = [clean(dev.os, 20), clean(dev.br, 24)].filter(Boolean).map(html);
  if (w > 0 && h > 0) extra.push(`экран ${Math.min(w, 9999)}×${Math.min(h, 9999)}`);
  return `Устройство: ${DEVICE_ICON[type] || '💻'} <b>${html(type)}</b>${extra.length ? ' · ' + extra.join(' · ') : ''}`;
}
function feedbackText(d, session, now) {
  const name = clean(d.name, 60), final = d.final === true, devType = clean(d.device?.type, 20), round = Math.min(99, parseInt(d.round, 10) || 1);
  const rows = d.ratings.slice(0, 40).map(r => ({
    label: clean(r?.label, 90), score: Math.min(5, Math.max(0, parseInt(r?.score, 10) || 0)),
    tags: (Array.isArray(r?.tags) ? r.tags : []).slice(0, 8).map(t => clean(t, 40)).filter(Boolean),
    text: String(r?.text ?? '').trim().slice(0, 600), device: clean(r?.device, 20),
  })).filter(r => r.label);
  const scored = rows.filter(r => r.score);
  const avg = scored.length ? scored.reduce((n, r) => n + r.score, 0) / scored.length : 0;
  const head = [
    `<b>${final ? '✅ Итоговые оценки концепта сайта' : '⭐ Оценки концепта сайта'}${round > 1 ? ` · версия ${round}` : ''}</b>`,
    `${name ? `От: <b>${html(name)}</b> · ` : ''}сессия <code>${session.slice(0, 6)}</code>`,
    deviceLine(d.device),
    scored.length ? `Средняя: <b>${avg.toFixed(1).replace('.', ',')}</b> из 5 · разделов: ${rows.length}` : `Разделов: ${rows.length}`,
    '',
  ].filter(v => v !== null);
  const foot = `<i>${final ? 'Отправлено клиентом' : 'Обновляется автоматически'} · ${formatLocal(now)} (Душанбе)</i>`;
  const body = [];
  let size = head.join('\n').length + foot.length, shown = 0;
  for (const r of rows) {
    const other = r.device && r.device !== devType ? ` <i>(${html(r.device.toLowerCase())})</i>` : '';
    const block = [`${r.score ? stars(r.score) : '—'} <b>${html(r.label)}</b>${other}`, r.tags.length ? `<i>${html(r.tags.join(', '))}</i>` : '', r.text ? `«${html(r.text)}»` : '', ''].filter((v, i) => v || i === 3).join('\n');
    if (size + block.length > 3800) break;
    body.push(block); size += block.length + 1; shown++;
  }
  if (shown < rows.length) body.push(`…и ещё ${rows.length - shown}\n`);
  return { text: [...head, ...body, foot].join('\n'), name, final };
}
async function feedback(req, env) {
  const h = cors(env, req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  let d;
  try { d = JSON.parse((await req.text()).slice(0, 60000)); } catch { return json({ error: 'json' }, 400, h); }
  const session = String(d?.session ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
  if (session.length < 6 || !Array.isArray(d?.ratings) || !d.ratings.length) return json({ error: 'invalid' }, 422, h);

  const DB = await db(env), now = Date.now();
  // Abuse guard: the endpoint is public, so cap edits per minute and new reviewers per hour
  const busy = await DB.prepare('SELECT COUNT(*) AS n FROM feedback_msgs WHERE updated_at > ?').bind(now - 60_000).first();
  if (busy.n >= 40) return json({ error: 'busy' }, 429, h);
  const known = await DB.prepare('SELECT 1 FROM feedback_msgs WHERE session = ? LIMIT 1').bind(session).first();
  if (!known) {
    const fresh = await DB.prepare('SELECT COUNT(DISTINCT session) AS n FROM feedback_msgs WHERE created_at > ?').bind(now - 3_600_000).first();
    if (fresh.n >= 20) return json({ error: 'busy' }, 429, h);
  }
  const chats = await feedbackChats(DB);
  if (!chats.length) return json({ error: 'no-recipient' }, 503, h);
  const { text, name, final } = feedbackText(d, session, now);
  const msg = { text, parse_mode: 'HTML', disable_web_page_preview: true };

  const sent = await Promise.all(chats.map(async chatId => {
    const prev = await DB.prepare('SELECT message_id, created_at FROM feedback_msgs WHERE session = ? AND chat_id = ?').bind(session, chatId).first();
    let messageId = null;
    if (prev) {
      const r = await tgJson(env, 'editMessageText', { chat_id: chatId, message_id: prev.message_id, ...msg });
      if (r.ok || /not modified/.test(r.description || '')) messageId = prev.message_id;
    }
    if (!messageId) {
      const r = await tgJson(env, 'sendMessage', { chat_id: chatId, ...msg });
      if (!r.ok) return false;
      messageId = r.result.message_id;
    } else if (final) {
      // Edits are silent; a short reply makes Telegram notify about the final submission
      await tgJson(env, 'sendMessage', { chat_id: chatId, text: `✅ ${html(name || 'Клиент')} отправил(а) итоговые оценки — подробности выше.`, parse_mode: 'HTML', reply_parameters: { message_id: messageId, allow_sending_without_reply: true } });
    }
    await DB.prepare('INSERT OR REPLACE INTO feedback_msgs (session, chat_id, message_id, created_at, updated_at) VALUES (?,?,?,?,?)')
      .bind(session, chatId, messageId, prev?.created_at ?? now, now).run();
    return true;
  }));
  return sent.some(Boolean) ? json({ ok: true }, 200, h) : json({ error: 'telegram' }, 502, h);
}

/* ---------- Telegram webhook ---------- */
async function isAdmin(DB, chatId) {
  return !!(await DB.prepare('SELECT 1 FROM admins WHERE chat_id = ?').bind(chatId).first());
}

async function exportXlsx(env, DB, chatId) {
  await tg(env, 'sendChatAction', { chat_id: chatId, action: 'upload_document' });
  const { results } = await DB.prepare('SELECT * FROM applications ORDER BY created_at ASC, id ASC').all();
  const now = Date.now();
  const file = buildXlsx(results, { course: COURSE, now });
  const stamp = formatLocal(now).slice(0, 10).split('.').reverse().join('-');
  const form = new FormData();
  form.set('chat_id', String(chatId));
  form.set('caption', `Заявок: ${results.length} · слушателей: ${results.reduce((n, a) => n + (a.seats || 0), 0)}`);
  form.set('document', new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `GTC-zayavki-${stamp}.xlsx`);
  if (!(await tg(env, 'sendDocument', form))) await say(env, chatId, 'Не удалось отправить файл. Попробуйте ещё раз.');
}

async function telegram(req, env) {
  if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  const msg = (await req.json().catch(() => ({}))).message;
  if (!msg?.text || msg.chat?.type !== 'private') return new Response('ok');

  const chatId = msg.chat.id;
  const [cmdRaw, arg = ''] = msg.text.trim().split(/\s+/);
  const cmd = cmdRaw.split('@')[0].toLowerCase();
  const DB = await db(env);

  if (cmd === '/start' && arg && arg === env.ADMIN_KEY) {
    const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ');
    await DB.prepare('INSERT OR REPLACE INTO admins (chat_id, name, added_at) VALUES (?,?,?)').bind(chatId, name, Date.now()).run();
    await say(env, chatId, 'Доступ администратора включён.\n\nНовые заявки будут приходить сюда.\n/export — все заявки в Excel\n/stats — сколько заявок\n/stop — отключить доступ');
    return new Response('ok');
  }

  if (!(await isAdmin(DB, chatId))) {
    await say(env, chatId, 'Этот бот собирает заявки на курсы Green Train Center. Чтобы записаться, заполните форму на сайте. Команды доступны только администраторам.');
    return new Response('ok');
  }

  if (cmd === '/export') await exportXlsx(env, DB, chatId);
  else if (cmd === '/feedback_here') {
    await DB.batch([DB.prepare('DELETE FROM feedback_chats'), DB.prepare('INSERT INTO feedback_chats (chat_id) VALUES (?)').bind(chatId)]);
    await say(env, chatId, 'Оценки концепта сайта теперь приходят только в этот чат.');
  }
  else if (cmd === '/stats') {
    const s = await DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(seats),0) AS seats, MAX(created_at) AS last FROM applications').first();
    await say(env, chatId, s.n ? `Заявок: <b>${s.n}</b>\nСлушателей: <b>${s.seats}</b>\nПоследняя: ${formatLocal(s.last)} (Душанбе)` : 'Заявок пока нет.');
  } else if (cmd === '/stop') {
    await DB.prepare('DELETE FROM admins WHERE chat_id = ?').bind(chatId).run();
    await say(env, chatId, 'Доступ отключён. Заявки сюда больше не приходят.');
  } else await say(env, chatId, '/export — все заявки в Excel\n/stats — сколько заявок\n/feedback_here — присылать оценки концепта сайта сюда\n/stop — отключить доступ');
  return new Response('ok');
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/apply') return await apply(req, env, ctx);
      if (pathname === '/feedback') return await feedback(req, env);
      if (pathname === '/tg' && req.method === 'POST') return await telegram(req, env);
    } catch (e) {
      console.error(e);
      // Telegram retries on non-200, so a broken update must not loop forever
      return pathname === '/tg' ? new Response('ok') : json({ error: 'server' }, 500, cors(env, req));
    }
    return new Response('GTC registration bot', { status: 200 });
  },
};
