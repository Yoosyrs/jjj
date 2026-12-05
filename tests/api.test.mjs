import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const PORT = 4399;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'entredos-test-'));
let child = null;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const b64 = (text) => Buffer.from(text).toString('base64');

async function request(pathname, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const nextCookie = setCookies.map((item) => item.split(';')[0]).join('; ') || cookie;
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, cookie: nextCookie };
}

before(async () => {
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'production' },
    stdio: 'ignore',
  });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* todavía arrancando */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('El servidor no arrancó a tiempo');
});

after(() => {
  if (child) child.kill('SIGKILL');
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
});

test('flujo completo de pareja con contenido cifrado', async () => {
  const code = 'K7QW3-MNPL4-RTZ2X-VB5YC-HD8SF';
  const codeHash = sha256(code);
  const secret = 'te quiero mucho, mi amor';

  // 1. Registro de la primera persona
  const a = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Ana', email: 'ana@example.com', password: 'secreto123' },
  });
  assert.equal(a.status, 201, 'registro correcto');
  assert.ok(a.cookie, 'sesión con cookie');
  assert.equal(a.data.user.name, 'Ana');
  assert.equal(a.data.pair, null);

  // 2. Crea el espacio de pareja (el servidor solo recibe el hash del código)
  const created = await request('/api/pair/create', {
    method: 'POST',
    body: { codeHash },
    cookie: a.cookie,
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.pair.pendingInvite, true);
  assert.equal(created.data.pair.members, 1);
  const pairId = created.data.pair.id;

  // 3. Registro de la segunda persona y unión con el mismo código
  const b = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Bea', email: 'bea@example.com', password: 'secreto123' },
  });
  assert.equal(b.status, 201);

  const joined = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash },
    cookie: b.cookie,
  });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.pair.id, pairId);
  assert.equal(joined.data.pair.members, 2);
  assert.equal(joined.data.partner.name, 'Ana');

  const wrongCode = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash: sha256('CODIGO-INVENTADO') },
    cookie: b.cookie,
  });
  assert.equal(wrongCode.status, 409, 'no se puede unir dos veces');

  // 4. Verificación del código sin enviarlo en claro
  const verified = await request('/api/pair/verify', {
    method: 'POST',
    body: { codeHash },
    cookie: b.cookie,
  });
  assert.deepEqual(verified.data, { ok: true });
  const rejected = await request('/api/pair/verify', {
    method: 'POST',
    body: { codeHash: sha256('OTRO') },
    cookie: b.cookie,
  });
  assert.deepEqual(rejected.data, { ok: false });

  // 5. Mensajes: solo viaja texto cifrado
  const iv = b64(crypto.randomBytes(12));
  const sent = await request('/api/messages', {
    method: 'POST',
    body: { iv, ct: b64(secret) },
    cookie: a.cookie,
  });
  assert.equal(sent.status, 201);

  const inbox = await request('/api/messages', { cookie: b.cookie });
  assert.equal(inbox.data.messages.length, 1);
  const message = inbox.data.messages[0];
  assert.equal(message.iv, iv);
  assert.notEqual(message.ct, secret, 'el servidor no guarda el texto en claro');
  assert.equal(Buffer.from(message.ct, 'base64').toString('utf8'), secret, 'el cifrado es reversible en el cliente');
  assert.equal(message.senderId, a.data.user.id);

  const badCipher = await request('/api/messages', {
    method: 'POST',
    body: { iv: 'no-es-base64!!', ct: 'x' },
    cookie: a.cookie,
  });
  assert.equal(badCipher.status, 400, 'rechaza cargas que no son cifrado');

  // 6. Fechas compartidas
  const nextMeet = new Date(Date.now() + 5 * 86400000).toISOString();
  const dates = await request('/api/pair', {
    method: 'PATCH',
    body: { anniversary: '2024-02-14T12:00:00.000Z', nextMeetAt: nextMeet },
    cookie: a.cookie,
  });
  assert.equal(dates.status, 200);
  assert.equal(dates.data.pair.nextMeetAt, nextMeet);
  assert.equal(dates.data.pair.anniversary, '2024-02-14T12:00:00.000Z');

  // 7. Ciudad y estado de ánimo
  const profile = await request('/api/me', {
    method: 'PATCH',
    body: { city: { name: 'Madrid', lat: 40.4168, lng: -3.7038, tz: 'Europe/Madrid' }, mood: { emoji: '🥺', label: 'Te extraño' } },
    cookie: a.cookie,
  });
  assert.equal(profile.data.user.city.name, 'Madrid');
  assert.equal(profile.data.user.mood.emoji, '🥺');

  const partnerView = await request('/api/state', { cookie: b.cookie });
  assert.equal(partnerView.data.partner.city.name, 'Madrid');

  // 8. Recuerdos cifrados (título + nota)
  const memory = await request('/api/memories', {
    method: 'POST',
    body: {
      icon: '🌙',
      date: '2024-02-14',
      iv: b64(crypto.randomBytes(12)),
      ct: b64('nuestra primera noche'),
      noteIv: b64(crypto.randomBytes(12)),
      noteCt: b64('llamada hasta las 4'),
    },
    cookie: a.cookie,
  });
  assert.equal(memory.status, 201);
  assert.equal(memory.data.icon, '🌙');
  assert.equal(memory.data.date, '2024-02-14');

  const memories = await request('/api/memories', { cookie: b.cookie });
  assert.equal(memories.data.memories.length, 1);
  assert.equal(memories.data.memories[0].icon, '🌙');
  assert.notEqual(memories.data.memories[0].ct, 'nuestra primera noche');

  const removed = await request(`/api/memories/${memory.data.id}`, { method: 'DELETE', cookie: b.cookie });
  assert.equal(removed.status, 200);
  const empty = await request('/api/memories', { cookie: a.cookie });
  assert.equal(empty.data.memories.length, 0);

  // 9. Pregunta del día: cada miembro responde y ambos ven las dos respuestas
  const answer = await request('/api/daily/answer', {
    method: 'POST',
    body: { iv: b64(crypto.randomBytes(12)), ct: b64('mi respuesta') },
    cookie: a.cookie,
  });
  assert.equal(answer.status, 200);
  assert.ok(answer.data.question.text.length > 0);
  assert.equal(answer.data.question.answers.filter(Boolean).length, 1);

  const secondAnswer = await request('/api/daily/answer', {
    method: 'POST',
    body: { iv: b64(crypto.randomBytes(12)), ct: b64('la tuya') },
    cookie: b.cookie,
  });
  assert.equal(secondAnswer.data.question.answers.filter(Boolean).length, 2);

  // 10. Nada de texto plano en el almacén del servidor
  const stored = fs.readFileSync(path.join(DATA_DIR, 'entredos.json'), 'utf8');
  assert.ok(!stored.includes(secret), 'el mensaje no aparece en claro en disco');
  assert.ok(!stored.includes('nuestra primera noche'), 'el recuerdo no aparece en claro en disco');
  assert.ok(!stored.includes(code), 'el código de pareja no se guarda en el servidor');
  assert.ok(stored.includes(codeHash), 'solo se guarda el hash del código');

  // 11. Desvincular borra el contenido compartido
  const unlinked = await request('/api/pair/unlink', { method: 'POST', cookie: b.cookie });
  assert.equal(unlinked.status, 200);
  assert.equal(unlinked.data.pair, null);
  const afterUnlink = await request('/api/state', { cookie: a.cookie });
  assert.equal(afterUnlink.data.pair, null);
  const noMessages = await request('/api/messages', { cookie: a.cookie });
  assert.equal(noMessages.data.messages.length, 0);
});

test('notificaciones push y tema por usuario', async () => {
  const user = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Nora', email: 'nora@example.com', password: 'secreto123' },
  });
  assert.equal(user.status, 201);

  const key = await request('/api/push/key', { cookie: user.cookie });
  assert.equal(key.status, 200);
  assert.ok(typeof key.data.publicKey === 'string' && key.data.publicKey.length > 20);

  const invalid = await request('/api/push/subscribe', {
    method: 'POST',
    cookie: user.cookie,
    body: { endpoint: 'http://no-es-seguro', keys: { p256dh: 'corto', auth: 'x' } },
  });
  assert.equal(invalid.status, 400);

  const endpoint = 'https://push.example.com/send/abc123def456';
  const subscribed = await request('/api/push/subscribe', {
    method: 'POST',
    cookie: user.cookie,
    body: { endpoint, keys: { p256dh: 'B'.repeat(40), auth: 'C'.repeat(16) } },
  });
  assert.equal(subscribed.status, 201);
  assert.equal(subscribed.data.subscriptions, 1);

  const status = await request('/api/push/status', { cookie: user.cookie });
  assert.equal(status.data.subscriptions, 1);

  const unsubscribed = await request('/api/push/unsubscribe', {
    method: 'POST',
    cookie: user.cookie,
    body: { endpoint },
  });
  assert.equal(unsubscribed.data.subscriptions, 0);

  const theme = await request('/api/me', {
    method: 'PATCH',
    cookie: user.cookie,
    body: { theme: 'medianoche' },
  });
  assert.equal(theme.status, 200);
  assert.equal(theme.data.user.theme, 'medianoche');

  const invalidTheme = await request('/api/me', {
    method: 'PATCH',
    cookie: user.cookie,
    body: { theme: 'NO VALIDO' },
  });
  assert.equal(invalidTheme.status, 400);

  const cleared = await request('/api/me', { method: 'PATCH', cookie: user.cookie, body: { theme: null } });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.user.theme, null);
});

test('acceso sin sesión y credenciales incorrectas', async () => {
  const anonymous = await request('/api/messages');
  assert.equal(anonymous.status, 401);

  const wrong = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'ana@example.com', password: 'incorrecta' },
  });
  assert.equal(wrong.status, 401);

  const missing = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'X', email: 'no-es-correo', password: '123' },
  });
  assert.equal(missing.status, 400);

  const duplicate = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Ana otra', email: 'ana@example.com', password: 'secreto123' },
  });
  assert.equal(duplicate.status, 409);
});

test('un código válido funciona aunque el espacio aún no exista', async () => {
  const code = 'MNPQR-STUVW-XYZ23-ABCDE-FGH45';
  const codeHash = sha256(code);

  const first = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Eva', email: 'eva@example.com', password: 'secreto123' },
  });
  assert.equal(first.status, 201);

  const joinedFirst = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash },
    cookie: first.cookie,
  });
  assert.equal(joinedFirst.status, 200, 'el código válido siempre funciona');
  assert.equal(joinedFirst.data.pair.members, 1);
  assert.equal(joinedFirst.data.pair.pendingInvite, true);
  const pairId = joinedFirst.data.pair.id;

  const second = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Fer', email: 'fer@example.com', password: 'secreto123' },
  });
  assert.equal(second.status, 201);

  const joinedSecond = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash },
    cookie: second.cookie,
  });
  assert.equal(joinedSecond.status, 200);
  assert.equal(joinedSecond.data.pair.id, pairId, 'el mismo código lleva al mismo espacio');
  assert.equal(joinedSecond.data.pair.members, 2);
  assert.equal(joinedSecond.data.partner.name, 'Eva');
});

test('quien ya creó su espacio vacío puede unirse al de su pareja', async () => {
  const ownCode = sha256('ABCDE-FGH23-JKLMN-PQR45-STUVW');
  const partnerCode = sha256('WXY23-ZABCD-EFG45-HJKLM-NPQR2');

  const first = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Cris', email: 'cris@example.com', password: 'secreto123' },
  });
  assert.equal(first.status, 201);
  const partnerPair = await request('/api/pair/create', {
    method: 'POST',
    body: { codeHash: partnerCode },
    cookie: first.cookie,
  });
  assert.equal(partnerPair.status, 201);

  const second = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Dani', email: 'dani@example.com', password: 'secreto123' },
  });
  assert.equal(second.status, 201);

  // Dani crea su propio espacio sin querer...
  const own = await request('/api/pair/create', {
    method: 'POST',
    body: { codeHash: ownCode },
    cookie: second.cookie,
  });
  assert.equal(own.status, 201);
  assert.equal(own.data.pair.pendingInvite, true);

  // ...y después se une al de Cris con el código de ella.
  const joined = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash: partnerCode },
    cookie: second.cookie,
  });
  assert.equal(joined.status, 200, 'se une aunque ya tuviera un espacio propio vacío');
  assert.equal(joined.data.pair.id, partnerPair.data.pair.id);
  assert.equal(joined.data.pair.members, 2);
  assert.equal(joined.data.partner.name, 'Cris');

  // Ya vinculado, no puede volver a unirse a otro espacio.
  const again = await request('/api/pair/join', {
    method: 'POST',
    body: { codeHash: ownCode },
    cookie: second.cookie,
  });
  assert.equal(again.status, 409, 'con pareja vinculada no se cambia de espacio');
});
