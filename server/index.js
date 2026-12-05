import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createRequire } from 'node:module';
import { db, save } from './store.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');
import { questionForDay, dayKey } from './questions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'ed_sess';
const DAY = 86400000;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

/* ---------------------------------------------------------------- helpers */

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const uid = (prefix) => `${prefix}_${crypto.randomBytes(9).toString('hex')}`;

if (!db.meta.sessionSecret) {
  db.meta.sessionSecret = crypto.randomBytes(32).toString('hex');
  save();
}

// Claves VAPID para notificaciones push (se generan una vez y se reutilizan).
if (!db.meta.vapid?.publicKey || !db.meta.vapid?.privateKey) {
  db.meta.vapid = webpush.generateVAPIDKeys();
  save();
}
webpush.setVapidDetails('mailto:hola@entredos.app', db.meta.vapid.publicKey, db.meta.vapid.privateKey);

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function signToken(userId) {
  const body = b64url(JSON.stringify({ uid: userId, exp: Date.now() + 60 * DAY }));
  const sig = crypto.createHmac('sha256', db.meta.sessionSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function readToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', db.meta.sessionSecret).update(body).digest('base64url');
  if (!safeEqual(expected, sig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.uid || !payload?.exp || payload.exp < Date.now()) return null;
    return payload.uid;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function setSession(res, userId) {
  const secure = process.env.NODE_ENV === 'production' || process.env.FORCE_SECURE_COOKIES === '1';
  const attrs = [
    `${SESSION_COOKIE}=${signToken(userId)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (secure) attrs.push('Secure');
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSession(res) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function checkPassword(user, password) {
  try {
    const { hash } = hashPassword(password, user.salt);
    return safeEqual(hash, user.passwordHash);
  } catch {
    return false;
  }
}

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  mood: user.mood || null,
  city: user.city || null,
  theme: user.theme || null,
  sound: user.sound || null,
  anim: user.anim || null,
  lastSeenAt: user.lastSeenAt || null,
  joinedAt: user.createdAt,
});

const findUser = (id) => db.users.find((u) => u.id === id) || null;
const findPair = (id) => db.pairs.find((p) => p.id === id) || null;
const partnerOf = (user) => {
  const pair = user?.pairId ? findPair(user.pairId) : null;
  if (!pair) return null;
  const otherId = pair.members.find((m) => m !== user.id);
  return otherId ? findUser(otherId) : null;
};

/* ----------------------------------------------------------- rate limits */

const attempts = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const entry = attempts.get(key);
    if (!entry || entry.reset < now) {
      attempts.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' });
    }
    next();
  };
}

/* ------------------------------------------------------------ middleware */

function requireAuth(req, res, next) {
  const token = parseCookies(req)[SESSION_COOKIE];
  const userId = readToken(token);
  const user = userId ? findUser(userId) : null;
  if (!user) return res.status(401).json({ error: 'Sesión no válida' });
  req.user = user;
  if (!user.lastSeenAt || Date.now() - Date.parse(user.lastSeenAt) > 30000) {
    user.lastSeenAt = new Date().toISOString();
    save();
  }
  next();
}

/* --------------------------------------------------------------- stream */

const streams = new Map();

function sseSend(userId, event, payload) {
  const set = streams.get(userId);
  if (!set) return;
  const chunk = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(chunk);
    } catch {
      set.delete(res);
    }
  }
}

function notifyPair(pair, event, payload) {
  if (!pair) return;
  for (const memberId of pair.members) sseSend(memberId, event, payload);
}

/* --------------------------------------------------------- notifications */

const pushSubsOf = (userId) => db.pushSubs.filter((sub) => sub.userId === userId);

async function pushToUser(userId, payload) {
  const subs = pushSubsOf(userId);
  if (!subs.length) return 0;
  let sent = 0;
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload),
          { TTL: 3600 },
        );
        sent += 1;
      } catch (err) {
        // 404/410: el navegador invalidó la suscripción.
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          db.pushSubs = db.pushSubs.filter((item) => item.id !== sub.id);
          save();
        } else {
          console.warn('[push] no se pudo enviar:', err?.statusCode || err?.message);
        }
      }
    }),
  );
  return sent;
}

function pushToPartner(pair, senderId, payload) {
  if (!pair) return;
  for (const memberId of pair.members) {
    if (memberId !== senderId) {
      pushToUser(memberId, payload).catch(() => {});
    }
  }
}

/* ----------------------------------------------------------------- state */

function dailyAnswers(pair) {
  const q = questionForDay();
  const store = (pair.daily && pair.daily[q.dateKey]) || {};
  return {
    ...q,
    answers: pair.members.map((memberId) => {
      const answer = store[memberId];
      return answer ? { userId: memberId, iv: answer.iv, ct: answer.ct, at: answer.at } : null;
    }),
  };
}

function pairSummary(pair) {
  if (!pair) return null;
  return {
    id: pair.id,
    createdAt: pair.createdAt,
    anniversary: pair.anniversary || null,
    nextMeetAt: pair.nextMeetAt || null,
    members: pair.members.length,
    pendingInvite: pair.members.length < 2,
  };
}

function statePayload(user) {
  const pair = user.pairId ? findPair(user.pairId) : null;
  const partner = partnerOf(user);
  return {
    user: publicUser(user),
    partner: partner ? publicUser(partner) : null,
    pair: pairSummary(pair),
    question: pair && partner ? dailyAnswers(pair) : null,
    serverTime: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ auth */

app.post('/api/auth/register', rateLimit(20, 10 * 60 * 1000), (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
  const password = String(req.body?.password || '');

  if (name.length < 2) return res.status(400).json({ error: 'Escribe tu nombre (mínimo 2 letras).' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Ese correo no parece válido.' });
  if (password.length < 8) return res.status(400).json({ error: 'La contraseña necesita al menos 8 caracteres.' });
  if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });

  const { salt, hash } = hashPassword(password);
  const user = {
    id: uid('u'),
    name,
    email,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    pairId: null,
    mood: null,
    city: null,
  };
  db.users.push(user);
  save();
  setSession(res, user.id);
  res.status(201).json(statePayload(user));
});

app.post('/api/auth/login', rateLimit(30, 10 * 60 * 1000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.users.find((u) => u.email === email);
  if (!user || !checkPassword(user, password)) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }
  setSession(res, user.id);
  res.json(statePayload(user));
});

app.post('/api/auth/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

/* ----------------------------------------------------------------- state */

app.get('/api/state', requireAuth, (req, res) => {
  res.json(statePayload(req.user));
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, users: db.users.length, pairs: db.pairs.length });
});

/* ---------------------------------------------------------------- users */

// Lista de personas registradas. Solo datos públicos de perfil:
// nunca correo, hash de contraseña ni nada del contenido cifrado.
app.get('/api/users', requireAuth, (req, res) => {
  const me = req.user;
  const users = db.users
    .map((user) => {
      const pair = user.pairId ? findPair(user.pairId) : null;
      const isPartner = Boolean(pair && me.pairId && pair.id === me.pairId && user.id !== me.id);
      return {
        id: user.id,
        name: user.name,
        city: user.city || null,
        mood: user.mood || null,
        joinedAt: user.createdAt || null,
        lastSeenAt: user.lastSeenAt || null,
        paired: Boolean(pair && pair.members.length > 1),
        isMe: user.id === me.id,
        isPartner,
      };
    })
    .sort((a, b) => {
      if (a.isPartner !== b.isPartner) return a.isPartner ? -1 : 1;
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      return String(a.name).localeCompare(String(b.name), 'es');
    });

  res.json({
    users,
    total: users.length,
    pairedCount: users.filter((item) => item.paired).length,
    waitingCount: users.filter((item) => !item.paired).length,
  });
});

/* --------------------------------------------------------- push (avisos) */

app.get('/api/push/key', requireAuth, (req, res) => {
  res.json({ publicKey: db.meta.vapid.publicKey });
});

app.get('/api/push/status', requireAuth, (req, res) => {
  res.json({ subscriptions: pushSubsOf(req.user.id).length });
});

app.post('/api/push/subscribe', requireAuth, (req, res) => {
  const endpoint = String(req.body?.endpoint || '');
  const p256dh = String(req.body?.keys?.p256dh || '');
  const auth = String(req.body?.keys?.auth || '');
  if (
    !/^https:\/\/[^\s]{10,600}$/.test(endpoint) ||
    !/^[A-Za-z0-9_-]{20,200}$/.test(p256dh) ||
    !/^[A-Za-z0-9_-]{8,100}$/.test(auth)
  ) {
    return res.status(400).json({ error: 'Suscripción de notificaciones no válida.' });
  }
  const user = req.user;
  db.pushSubs = db.pushSubs.filter((sub) => sub.endpoint !== endpoint);
  db.pushSubs.push({
    id: uid('n'),
    userId: user.id,
    endpoint,
    keys: { p256dh, auth },
    createdAt: new Date().toISOString(),
  });
  save();
  res.status(201).json({ ok: true, subscriptions: pushSubsOf(user.id).length });
});

app.post('/api/push/unsubscribe', requireAuth, (req, res) => {
  const endpoint = String(req.body?.endpoint || '');
  // Sin endpoint se dan de baja todas las suscripciones del usuario;
  // antes esa llamada no borraba nada (el filtro nunca coincidía).
  db.pushSubs = db.pushSubs.filter(
    (sub) => !(sub.userId === req.user.id && (!endpoint || sub.endpoint === endpoint)),
  );
  save();
  res.json({ ok: true, subscriptions: pushSubsOf(req.user.id).length });
});

app.post('/api/push/test', requireAuth, async (req, res) => {
  const sent = await pushToUser(req.user.id, {
    title: 'EntreDos 💞',
    body: 'Las notificaciones funcionan: aquí estaré cuando te escriba.',
    url: '/',
    tag: 'entredos-test',
  });
  res.json({ ok: true, sent });
});

/* ------------------------------------------------------------- profile */

app.patch('/api/me', requireAuth, (req, res) => {
  const user = req.user;
  if (typeof req.body?.name === 'string') {
    const name = req.body.name.trim().slice(0, 40);
    if (name.length < 2) return res.status(400).json({ error: 'El nombre es demasiado corto.' });
    user.name = name;
  }
  if (req.body?.city !== undefined) {
    const city = req.body.city;
    if (city === null) {
      user.city = null;
    } else {
      const name = String(city?.name || '').trim().slice(0, 60);
      const lat = Number(city?.lat);
      const lng = Number(city?.lng);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return res.status(400).json({ error: 'Ciudad no válida.' });
      }
      user.city = { name, lat, lng, tz: String(city?.tz || '').slice(0, 60) };
    }
  }
  if (req.body?.mood !== undefined) {
    const mood = req.body.mood;
    if (mood === null) {
      user.mood = null;
    } else {
      const emoji = String(mood?.emoji || '').slice(0, 8);
      const label = String(mood?.label || '').slice(0, 40);
      if (!emoji || !label) return res.status(400).json({ error: 'Estado de ánimo no válido.' });
      user.mood = { emoji, label, at: new Date().toISOString() };
    }
  }
  if (req.body?.theme !== undefined) {
    if (req.body.theme === null) {
      user.theme = null;
    } else {
      const theme = String(req.body.theme).trim();
      if (!/^[a-z0-9-]{2,24}$/.test(theme)) return res.status(400).json({ error: 'Tema no válido.' });
      user.theme = theme;
    }
  }
  for (const field of ['sound', 'anim']) {
    if (req.body?.[field] === undefined) continue;
    if (req.body[field] === null) {
      user[field] = null;
      continue;
    }
    const value = String(req.body[field]).trim();
    if (!/^[a-z0-9-]{2,24}$/.test(value)) {
      return res.status(400).json({ error: 'Esa opción no es válida.' });
    }
    user[field] = value;
  }
  save();
  notifyPair(user.pairId ? findPair(user.pairId) : null, 'state', { reason: 'profile' });
  res.json(statePayload(user));
});

/* ------------------------------------------------------------------ pair */

app.post('/api/pair/create', requireAuth, (req, res) => {
  const user = req.user;
  if (user.pairId) return res.status(409).json({ error: 'Ya tienes una pareja vinculada.' });
  const codeHash = String(req.body?.codeHash || '');
  if (!/^[a-f0-9]{64}$/.test(codeHash)) return res.status(400).json({ error: 'Código no válido.' });

  const pair = {
    id: uid('p'),
    codeHash,
    createdAt: new Date().toISOString(),
    members: [user.id],
    anniversary: null,
    nextMeetAt: null,
    daily: {},
  };
  db.pairs.push(pair);
  user.pairId = pair.id;
  save();
  res.status(201).json(statePayload(user));
});

app.post('/api/pair/join', requireAuth, rateLimit(40, 10 * 60 * 1000), (req, res) => {
  const user = req.user;
  const current = user.pairId ? findPair(user.pairId) : null;

  // Ya vinculado con otra persona: no se cambia sin desvincular.
  if (current && current.members.length > 1) {
    return res.status(409).json({ error: 'Ya tienes una pareja vinculada.' });
  }
  // Espacio propio que ya tiene contenido: se conserva para no perder nada.
  if (current) {
    const hasContent =
      db.messages.some((m) => m.pairId === current.id) || db.memories.some((m) => m.pairId === current.id);
    if (hasContent) {
      return res.status(409).json({
        error: 'Tu espacio ya tiene mensajes o recuerdos. No se puede cambiar por otro espacio.',
      });
    }
  }

  const codeHash = String(req.body?.codeHash || '');
  if (!/^[a-f0-9]{64}$/.test(codeHash)) return res.status(400).json({ error: 'Código no válido.' });

  let pair = db.pairs.find((p) => p.codeHash === codeHash);
  if (current && pair && pair.id === current.id) {
    return res.status(409).json({ error: 'Ese código es el de tu propio espacio. Pídele a tu pareja el suyo.' });
  }
  if (pair && pair.members.length >= 2) {
    return res.status(409).json({ error: 'Ese código ya fue usado por otra persona.' });
  }

  // El espacio propio, vacío y sin pareja, se descarta para unirse al de la otra persona.
  if (current) {
    current.members = current.members.filter((id) => id !== user.id);
    if (current.members.length === 0) {
      const index = db.pairs.findIndex((p) => p.id === current.id);
      if (index >= 0) db.pairs.splice(index, 1);
    }
    user.pairId = null;
  }

  // El código es la llave: si el espacio todavía no existe en el servidor (tu pareja aún no
  // lo ha creado, o los datos se reiniciaron al publicar una versión nueva), lo creamos ahora
  // con ese mismo código. Así el emparejamiento funciona en cualquier orden.
  if (!pair) {
    pair = {
      id: uid('p'),
      codeHash,
      createdAt: new Date().toISOString(),
      members: [],
      anniversary: null,
      nextMeetAt: null,
      daily: {},
    };
    db.pairs.push(pair);
  }

  pair.members.push(user.id);
  user.pairId = pair.id;
  save();
  notifyPair(pair, 'state', { reason: 'paired' });
  pushToPartner(pair, user.id, {
    title: `${user.name} se ha unido 💞`,
    body: 'Ya podéis escribir y cifrar mensajes juntos.',
    url: '/?tab=chat',
    tag: 'entredos-paired',
  });
  res.json(statePayload(user));
});

// Verifica (sin revelar el código al servidor) que el código introducido es el de la pareja.
app.post('/api/pair/verify', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Todavía no tienes pareja vinculada.' });
  const codeHash = String(req.body?.codeHash || '');
  res.json({ ok: pair.codeHash === codeHash });
});

app.patch('/api/pair', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Todavía no tienes pareja vinculada.' });

  if (req.body?.anniversary !== undefined) {
    const value = req.body.anniversary;
    if (value === null || value === '') {
      pair.anniversary = null;
    } else {
      const ts = Date.parse(value);
      if (Number.isNaN(ts)) return res.status(400).json({ error: 'Fecha no válida.' });
      pair.anniversary = new Date(ts).toISOString();
    }
  }
  if (req.body?.nextMeetAt !== undefined) {
    const value = req.body.nextMeetAt;
    if (value === null || value === '') {
      pair.nextMeetAt = null;
    } else {
      const ts = Date.parse(value);
      if (Number.isNaN(ts)) return res.status(400).json({ error: 'Fecha no válida.' });
      pair.nextMeetAt = new Date(ts).toISOString();
    }
  }
  save();
  notifyPair(pair, 'state', { reason: 'pair' });
  res.json(statePayload(user));
});

app.post('/api/pair/unlink', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (pair) {
    for (const memberId of pair.members) {
      const member = findUser(memberId);
      if (member) member.pairId = null;
    }
    db.pairs = db.pairs.filter((p) => p.id !== pair.id);
    db.messages = db.messages.filter((m) => m.pairId !== pair.id);
    db.memories = db.memories.filter((m) => m.pairId !== pair.id);
    db.goals = db.goals.filter((g) => g.pairId !== pair.id);
    db.anniversaries = db.anniversaries.filter((a) => a.pairId !== pair.id);
    notifyPair(pair, 'state', { reason: 'unlinked' });
  }
  user.pairId = null;
  save();
  res.json(statePayload(user));
});

/* -------------------------------------------------------------- messages */

const MAX_MESSAGES_PER_PAIR = 4000;

app.get('/api/messages', requireAuth, (req, res) => {
  const user = req.user;
  if (!user.pairId) return res.json({ messages: [] });
  const limit = Math.min(Number(req.query.limit) || 300, 500);
  const list = db.messages
    .filter((m) => m.pairId === user.pairId)
    .slice(-limit)
    .map((m) => ({ id: m.id, senderId: m.senderId, iv: m.iv, ct: m.ct, createdAt: m.createdAt, kind: m.kind || 'text' }));
  res.json({ messages: list });
});

app.post('/api/messages', requireAuth, (req, res) => {
  const user = req.user;
  if (!user.pairId) return res.status(400).json({ error: 'Necesitas una pareja para escribir.' });
  const iv = String(req.body?.iv || '');
  const ct = String(req.body?.ct || '');
  const kind = req.body?.kind === 'photo' ? 'photo' : 'text';
  const ctPattern = kind === 'photo' ? CIPHER_CT_PHOTO : CIPHER_CT;
  if (!CIPHER_IV.test(iv) || !ctPattern.test(ct)) {
    return res.status(400).json({ error: 'Mensaje cifrado no válido.' });
  }
  const message = {
    id: uid('m'),
    pairId: user.pairId,
    senderId: user.id,
    iv,
    ct,
    kind,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(message);
  const pairMessages = db.messages.filter((m) => m.pairId === user.pairId);
  if (pairMessages.length > MAX_MESSAGES_PER_PAIR) {
    const remove = new Set(pairMessages.slice(0, pairMessages.length - MAX_MESSAGES_PER_PAIR).map((m) => m.id));
    db.messages = db.messages.filter((m) => !remove.has(m.id));
  }
  save();
  const pair = findPair(user.pairId);
  notifyPair(pair, 'message', {
    id: message.id,
    senderId: message.senderId,
    iv: message.iv,
    ct: message.ct,
    kind: message.kind,
    createdAt: message.createdAt,
    senderName: user.name,
  });
  pushToPartner(pair, user.id, {
    title: `${user.name} te ha escrito 💌`,
    body: kind === 'photo' ? 'Te ha enviado una foto cifrada.' : 'Tienes un mensaje cifrado esperándote.',
    url: '/?tab=chat',
    tag: `entredos-msg-${message.id}`,
    kind: 'message',
  });
  res.status(201).json({ id: message.id, createdAt: message.createdAt });
});

app.post('/api/typing', requireAuth, (req, res) => {
  const user = req.user;
  if (!user.pairId) return res.json({ ok: true });
  notifyPair(findPair(user.pairId), 'typing', { userId: user.id, name: user.name, at: Date.now() });
  res.json({ ok: true });
});

/* ------------------------------------------------------------- memories */

const CIPHER_IV = /^[A-Za-z0-9+/=]{8,64}$/;
const CIPHER_CT = /^[A-Za-z0-9+/=]{8,20000}$/;
const CIPHER_CT_PHOTO = /^[A-Za-z0-9+/=]{8,4000000}$/;

const publicMemory = (m) => ({
  id: m.id,
  authorId: m.authorId,
  icon: m.icon,
  date: m.date,
  iv: m.iv,
  ct: m.ct,
  noteIv: m.noteIv || null,
  noteCt: m.noteCt || null,
  photoIv: m.photoIv || null,
  photoCt: m.photoCt || null,
  frame: m.frame || null,
  createdAt: m.createdAt,
});

app.get('/api/memories', requireAuth, (req, res) => {
  const user = req.user;
  if (!user.pairId) return res.json({ memories: [] });
  const memories = db.memories
    .filter((m) => m.pairId === user.pairId)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(publicMemory);
  res.json({ memories });
});

app.post('/api/memories', requireAuth, (req, res) => {
  const user = req.user;
  if (!user.pairId) return res.status(400).json({ error: 'Necesitas una pareja para guardar recuerdos.' });
  const iv = String(req.body?.iv || '');
  const ct = String(req.body?.ct || '');
  const icon = String(req.body?.icon || '💞').slice(0, 8);
  const noteIv = req.body?.noteIv ? String(req.body.noteIv) : null;
  const noteCt = req.body?.noteCt ? String(req.body.noteCt) : null;
  if (!CIPHER_IV.test(iv) || !CIPHER_CT.test(ct)) {
    return res.status(400).json({ error: 'Recuerdo cifrado no válido.' });
  }
  if ((noteIv && !CIPHER_IV.test(noteIv)) || (noteCt && !CIPHER_CT.test(noteCt))) {
    return res.status(400).json({ error: 'Nota cifrada no válida.' });
  }
  const photoIv = req.body?.photoIv ? String(req.body.photoIv) : null;
  const photoCt = req.body?.photoCt ? String(req.body.photoCt) : null;
  const frame = req.body?.frame ? String(req.body.frame).slice(0, 20) : null;
  if (photoIv && (!CIPHER_IV.test(photoIv) || !CIPHER_CT_PHOTO.test(photoCt || ''))) {
    return res.status(400).json({ error: 'Foto cifrada no válida.' });
  }
  const rawDate = String(req.body?.date || '').slice(0, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
  const memory = {
    id: uid('r'),
    pairId: user.pairId,
    authorId: user.id,
    icon,
    date,
    iv,
    ct,
    noteIv: noteIv && noteCt ? noteIv : null,
    noteCt: noteIv && noteCt ? noteCt : null,
    photoIv: photoIv && photoCt ? photoIv : null,
    photoCt: photoIv && photoCt ? photoCt : null,
    frame: photoIv && photoCt ? frame : null,
    createdAt: new Date().toISOString(),
  };
  db.memories.push(memory);
  save();
  notifyPair(findPair(user.pairId), 'memory', publicMemory(memory));
  pushToPartner(findPair(user.pairId), user.id, {
    title: `${user.name} guardó un recuerdo ✨`,
    body: 'Abrid juntos vuestra historia.',
    url: '/?tab=memories',
    tag: `entredos-mem-${memory.id}`,
    kind: 'memory',
  });
  res.status(201).json(publicMemory(memory));
});

app.delete('/api/memories/:id', requireAuth, (req, res) => {
  const user = req.user;
  const memory = db.memories.find((m) => m.id === req.params.id && m.pairId === user.pairId);
  if (!memory) return res.status(404).json({ error: 'Recuerdo no encontrado.' });
  db.memories = db.memories.filter((m) => m.id !== memory.id);
  save();
  notifyPair(findPair(user.pairId), 'memory', { id: memory.id, reason: 'deleted' });
  res.json({ ok: true });
});

/* ---------------------------------------------------------------- daily */

app.post('/api/daily/answer', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Necesitas una pareja para responder.' });
  const iv = String(req.body?.iv || '');
  const ct = String(req.body?.ct || '');
  if (!CIPHER_IV.test(iv) || !CIPHER_CT.test(ct)) {
    return res.status(400).json({ error: 'Respuesta cifrada no válida.' });
  }
  pair.daily = pair.daily || {};
  const key = dayKey();
  pair.daily[key] = { ...(pair.daily[key] || {}), [user.id]: { iv, ct, at: new Date().toISOString() } };
  // conserva solo 60 días
  const keys = Object.keys(pair.daily).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - 60))) delete pair.daily[old];
  save();
  notifyPair(pair, 'state', { reason: 'daily' });
  res.json(statePayload(user));
});

/* --------------------------------------------------------------- stream */

app.get('/api/events', requireAuth, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 4000\n\n');
  const userId = req.user.id;
  if (!streams.has(userId)) streams.set(userId, new Set());
  streams.get(userId).add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      /* ignore */
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    const set = streams.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) streams.delete(userId);
    }
  });
});

/* -------------------------------------------------- metas y aniversarios */

const goalsOf = (pairId) => db.goals.filter((g) => g.pairId === pairId);
const anniversariesOf = (pairId) => db.anniversaries.filter((a) => a.pairId === pairId);

app.get('/api/goals', requireAuth, (req, res) => {
  if (!req.user.pairId) return res.json({ goals: [] });
  res.json({ goals: goalsOf(req.user.pairId) });
});

app.post('/api/goals', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Necesitas una pareja para compartir metas.' });
  const title = String(req.body?.title || '').trim().slice(0, 140);
  if (title.length < 2) return res.status(400).json({ error: 'Escribe la meta (mínimo 2 letras).' });
  const goal = {
    id: uid('g'),
    pairId: pair.id,
    title,
    emoji: String(req.body?.emoji || '🎯').slice(0, 8),
    done: false,
    by: user.id,
    createdAt: new Date().toISOString(),
  };
  db.goals.push(goal);
  save();
  notifyPair(pair, 'goals', { reason: 'created', id: goal.id });
  res.status(201).json({ goal });
});

app.patch('/api/goals/:id', requireAuth, (req, res) => {
  const user = req.user;
  const goal = db.goals.find((g) => g.id === req.params.id && g.pairId === user.pairId);
  if (!goal) return res.status(404).json({ error: 'Meta no encontrada.' });
  if (req.body?.title !== undefined) {
    const title = String(req.body.title).trim().slice(0, 140);
    if (title.length < 2) return res.status(400).json({ error: 'Título demasiado corto.' });
    goal.title = title;
  }
  if (req.body?.done !== undefined) {
    goal.done = Boolean(req.body.done);
    goal.doneAt = goal.done ? new Date().toISOString() : null;
    goal.doneBy = goal.done ? user.id : null;
  }
  save();
  notifyPair(findPair(user.pairId), 'goals', { reason: 'updated', id: goal.id });
  res.json({ goal });
});

app.delete('/api/goals/:id', requireAuth, (req, res) => {
  const user = req.user;
  const before = db.goals.length;
  db.goals = db.goals.filter((g) => !(g.id === req.params.id && g.pairId === user.pairId));
  if (db.goals.length === before) return res.status(404).json({ error: 'Meta no encontrada.' });
  save();
  notifyPair(findPair(user.pairId), 'goals', { reason: 'deleted' });
  res.json({ ok: true });
});

app.get('/api/anniversaries', requireAuth, (req, res) => {
  if (!req.user.pairId) return res.json({ anniversaries: [] });
  res.json({ anniversaries: anniversariesOf(req.user.pairId) });
});

app.post('/api/anniversaries', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Necesitas una pareja para guardar fechas.' });
  const title = String(req.body?.title || '').trim().slice(0, 80);
  if (title.length < 2) return res.status(400).json({ error: 'Ponle un nombre a la fecha.' });
  const rawDate = String(req.body?.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return res.status(400).json({ error: 'Fecha no válida.' });
  const item = {
    id: uid('a'),
    pairId: pair.id,
    title,
    date: rawDate,
    emoji: String(req.body?.emoji || '💗').slice(0, 8),
    yearly: req.body?.yearly !== false,
    by: user.id,
    createdAt: new Date().toISOString(),
  };
  db.anniversaries.push(item);
  save();
  notifyPair(pair, 'anniversaries', { reason: 'created', id: item.id });
  res.status(201).json({ anniversary: item });
});

app.delete('/api/anniversaries/:id', requireAuth, (req, res) => {
  const user = req.user;
  const before = db.anniversaries.length;
  db.anniversaries = db.anniversaries.filter(
    (a) => !(a.id === req.params.id && a.pairId === user.pairId),
  );
  if (db.anniversaries.length === before) return res.status(404).json({ error: 'Fecha no encontrada.' });
  save();
  notifyPair(findPair(user.pairId), 'anniversaries', { reason: 'deleted' });
  res.json({ ok: true });
});

/* ---------------------------------------------------------- diario privado */

const publicDiary = (entry) => ({
  id: entry.id,
  date: entry.date,
  mood: entry.mood || null,
  iv: entry.iv,
  ct: entry.ct,
  createdAt: entry.createdAt,
});

app.get('/api/diary', requireAuth, (req, res) => {
  const entries = db.diary
    .filter((entry) => entry.userId === req.user.id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 200)
    .map(publicDiary);
  res.json({ entries });
});

app.post('/api/diary', requireAuth, (req, res) => {
  const iv = String(req.body?.iv || '');
  const ct = String(req.body?.ct || '');
  if (!CIPHER_IV.test(iv) || !CIPHER_CT.test(ct)) {
    return res.status(400).json({ error: 'Entrada cifrada no válida.' });
  }
  const rawDate = String(req.body?.date || '').slice(0, 10);
  const entry = {
    id: uid('d'),
    userId: req.user.id,
    date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10),
    mood: String(req.body?.mood || '').slice(0, 8) || null,
    iv,
    ct,
    createdAt: new Date().toISOString(),
  };
  db.diary.push(entry);
  save();
  res.status(201).json({ entry: publicDiary(entry) });
});

app.delete('/api/diary/:id', requireAuth, (req, res) => {
  const before = db.diary.length;
  db.diary = db.diary.filter((entry) => !(entry.id === req.params.id && entry.userId === req.user.id));
  if (db.diary.length === before) return res.status(404).json({ error: 'Entrada no encontrada.' });
  save();
  res.json({ ok: true });
});

/* ------------------------------------------------------- fotos del chat */

app.get('/api/photos', requireAuth, (req, res) => {
  if (!req.user.pairId) return res.json({ photos: [] });
  const photos = db.messages
    .filter((m) => m.pairId === req.user.pairId && m.kind === 'photo')
    .slice(-60)
    .map((m) => ({ id: m.id, senderId: m.senderId, iv: m.iv, ct: m.ct, createdAt: m.createdAt }));
  res.json({ photos });
});

/* ------------------------------------------------------------- llamadas */

const callSignals = new Map();
const CALL_TYPES = new Set(['invite', 'accept', 'decline', 'offer', 'answer', 'ice', 'hangup']);

app.get('/api/call/state', requireAuth, (req, res) => {
  if (!req.user.pairId) return res.json({ signal: null });
  const last = callSignals.get(req.user.pairId) || null;
  res.json({ signal: last && last.from !== req.user.id ? last : null });
});

app.post('/api/call/signal', requireAuth, (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  if (!pair) return res.status(400).json({ error: 'Necesitas una pareja para llamar.' });
  const type = String(req.body?.type || '');
  if (!CALL_TYPES.has(type)) return res.status(400).json({ error: 'Señal de llamada no válida.' });
  const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};
  const signal = { type, from: user.id, name: user.name, payload, at: Date.now() };
  callSignals.set(pair.id, signal);
  notifyPair(pair, 'call', signal);
  if (type === 'invite') {
    pushToPartner(pair, user.id, {
      title: `${user.name} te está llamando ${payload.video ? '📹' : '📞'}`,
      body: 'Abre EntreDos para contestar.',
      url: '/?tab=more&call=incoming',
      tag: 'entredos-call',
      kind: 'call',
    });
  }
  res.json({ ok: true });
});

/* ------------------------------------------- ayuda con el código de pareja */

app.post('/api/pair/request-code', requireAuth, async (req, res) => {
  const user = req.user;
  const pair = user.pairId ? findPair(user.pairId) : null;
  const partner = partnerOf(user);
  if (!pair || !partner) {
    return res.status(400).json({ error: 'Todavía no hay nadie vinculado a tu espacio.' });
  }
  notifyPair(pair, 'code', { from: user.id, name: user.name, at: Date.now() });
  const sent = await pushToUser(partner.id, {
    title: `${user.name} necesita el código 💞`,
    body: 'Ábrelo en Ajustes → Vuestro código secreto y compártelo.',
    url: '/?tab=settings',
    tag: 'entredos-code',
    kind: 'code',
  });
  res.json({ ok: true, sent, partnerName: partner.name });
});

/* ---------------------------------------------------------------- static */

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

const distDir = path.join(__dirname, '..', 'client', 'dist');
const indexHtml = path.join(distDir, 'index.html');

if (fs.existsSync(indexHtml)) {
  app.use(
    express.static(distDir, {
      index: false,
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(indexHtml, (err) => err && next(err));
  });
} else {
  app.use((req, res) => res.status(503).type('text/plain').send('Ejecuta "npm run build" para generar el cliente.'));
}

app.use((err, req, res, _next) => {
  console.error('[error]', err?.message || err);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Algo salió mal. Inténtalo de nuevo.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EntreDos escuchando en http://0.0.0.0:${PORT}`);
});
