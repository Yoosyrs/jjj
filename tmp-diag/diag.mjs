/* Diagnóstico temporal: recorre todas las pantallas con dos usuarios emparejados. */
import pw from '/opt/appjet/browser/node_modules/playwright/index.js';
const { chromium } = pw;

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const out = { steps: [], consoleErrors: [], badResponses: [], tabs: [] };

function log(step, ok, extra = '') {
  out.steps.push({ step, ok, extra: String(extra).slice(0, 300) });
}

const browser = await chromium.launch({
  executablePath: '/opt/appjet/browser-binaries/chromium-1234/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});

function watch(page, tag) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') out.consoleErrors.push(`[${tag}] ${msg.text()}`.slice(0, 300));
  });
  page.on('pageerror', (err) => out.consoleErrors.push(`[${tag}] PAGEERROR ${err.message}`.slice(0, 300)));
  page.on('response', (res) => {
    if (res.url().includes('/api/') && res.status() >= 400 && !res.url().includes('/api/state')) {
      out.badResponses.push(`[${tag}] ${res.status()} ${res.request().method()} ${res.url().replace(BASE, '')}`);
    }
  });
}

async function register(page, name, email) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=email]', { timeout: 15000 });
  await page.fill('input[placeholder="Como te llama tu pareja"]', name);
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', 'prueba12345');
  await page.getByRole('button', { name: 'Crear nuestra cuenta' }).click();
  await page.waitForTimeout(1500);
}

const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pageA = await ctxA.newPage();
watch(pageA, 'A');
await register(pageA, 'Ana', `ana${Date.now()}@example.com`);
log('A registro', true, await pageA.title());

await pageA.getByRole('button', { name: 'Crear nuestro espacio' }).click();
await pageA.waitForTimeout(1800);
const bodyA = await pageA.innerText('body');
const code = (bodyA.match(/[A-Z2-7]{5}(?:-[A-Z2-7]{5}){4}/) || [])[0] || '';
log('A crea espacio', Boolean(code), code);

const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pageB = await ctxB.newPage();
watch(pageB, 'B');
await register(pageB, 'Beto', `beto${Date.now()}@example.com`);
await pageB.getByRole('button', { name: 'Unirme con un código' }).click();
await pageB.fill('input[aria-label="Código de pareja"]', code);
await pageB.getByRole('button', { name: 'Unirme a mi pareja' }).click();
await pageB.waitForTimeout(1800);
log('B se une', (await pageB.innerText('body')).includes('está aquí contigo'));

// Recorrido de todas las pestañas desde B (emparejado)
const tabs = [
  ['home', 'nav .nav__inner button:nth-child(1)'],
  ['chat', 'nav .nav__inner button:nth-child(2)'],
  ['memories', 'nav .nav__inner button:nth-child(3)'],
  ['more', 'nav .nav__inner button:nth-child(4)'],
  ['settings', 'nav .nav__inner button:nth-child(5)'],
];

for (const [name, sel] of tabs) {
  try {
    await pageB.click(sel);
    await pageB.waitForTimeout(1200);
    const text = await pageB.innerText('body');
    const buttons = await pageB.locator('button').count();
    out.tabs.push({ name, ok: text.length > 50, chars: text.length, buttons, head: text.replace(/\s+/g, ' ').slice(0, 160) });
  } catch (err) {
    out.tabs.push({ name, ok: false, error: err.message.slice(0, 200) });
  }
}

// Enviar mensaje de chat
try {
  await pageB.click('nav .nav__inner button:nth-child(2)');
  await pageB.waitForTimeout(800);
  await pageB.fill('input[aria-label="Mensaje"]', 'Hola Ana, ¿me lees?');
  await pageB.click('button[aria-label="Enviar mensaje"]');
  await pageB.waitForTimeout(2000);
  const chatText = await pageB.innerText('body');
  log('B envía mensaje', chatText.includes('Hola Ana, ¿me lees?'), chatText.replace(/\s+/g, ' ').slice(0, 200));
} catch (err) {
  log('B envía mensaje', false, err.message);
}

// A recarga y debería seguir dentro (sin pedir código otra vez)
try {
  await pageA.reload({ waitUntil: 'domcontentloaded' });
  await pageA.waitForTimeout(2500);
  const text = await pageA.innerText('body');
  out.tabs.push({ name: 'A recarga', ok: text.includes('Ana') && !text.includes('Desbloquear'), head: text.replace(/\s+/g, ' ').slice(0, 160) });
} catch (err) {
  out.tabs.push({ name: 'A recarga', ok: false, error: err.message.slice(0, 200) });
}

// Acciones rápidas de Inicio en A (estado de ánimo, ciudad, pregunta)
try {
  await pageA.getByRole('button', { name: /Enamorado/ }).click();
  await pageA.waitForTimeout(1200);
  const text = await pageA.innerText('body');
  log('A estado de ánimo', /Enamorado/.test(text) && !/Sin estado\s*· tú/.test(text), text.replace(/\s+/g, ' ').slice(0, 200));
} catch (err) {
  log('A estado de ánimo', false, err.message);
}

await browser.close();
console.log(JSON.stringify(out, null, 2));
