/* Diagnóstico temporal 3: simula un borrado de datos del servidor y comprueba
   que la app devuelve al usuario a su espacio anterior sin escribir el código. */
import pw from '/opt/appjet/browser/node_modules/playwright/index.js';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const { chromium } = pw;

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = '/tmp/rec-data';
const out = { steps: [], consoleErrors: [] };
const say = (step, ok, extra = '') => out.steps.push({ step, ok, extra: String(extra).slice(0, 200) });

let srv = null;
async function start() {
  srv = spawn('node', ['server/index.js'], { env: { ...process.env, DATA_DIR: DATA, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${BASE}/api/health`).catch(() => null);
      if (r && r.ok) return;
    } catch { /* aún arrancando */ }
    await new Promise((r) => setTimeout(r, 200));
  }
}
async function stop() {
  if (!srv) return;
  srv.kill('SIGKILL');
  srv = null;
  await new Promise((r) => setTimeout(r, 400));
}

fs.rmSync(DATA, { recursive: true, force: true });
await start();

const browser = await chromium.launch({ executablePath: '/opt/appjet/browser-binaries/chromium-1234/chrome-linux64/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 160)); });

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.getByLabel('Tu nombre').fill('Ana Recover');
await page.locator('input[type=email]').fill('ana.recover@example.com');
await page.locator('input[type=password]').fill('prueba12345');
await page.getByRole('button', { name: 'Crear nuestra cuenta' }).click();
await page.getByRole('button', { name: 'Crear nuestro espacio' }).click();
await page.waitForTimeout(1200);
const before = await page.locator('body').innerText();
const code = (before.match(/[A-Z2-7]{5}(?:-[A-Z2-7]{5}){4}/) || [''])[0];
say('crea espacio', Boolean(code), code);

// Simula lo que pasa al publicar una versión nueva: el servidor pierde los datos.
await stop();
fs.rmSync(DATA, { recursive: true, force: true });
await start();

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
const afterWipe = await page.locator('body').innerText();
say('tras el borrado pide volver a entrar', /Vuelve a entrar|Crear cuenta/i.test(afterWipe), afterWipe.slice(0, 80));

await page.getByRole('button', { name: 'Entrar', exact: true }).click();
await page.locator('input[type=email]').fill('ana.recover@example.com');
await page.locator('input[type=password]').fill('prueba12345');
await page.getByRole('button', { name: 'Entrar', exact: true }).last().click();
await page.waitForTimeout(1200);
const loginFailed = await page.locator('body').innerText();
say('el acceso avisa y ofrece crear la cuenta', /Crear mi cuenta con este correo/.test(loginFailed));

await page.getByRole('button', { name: 'Crear mi cuenta con este correo' }).click();
await page.getByLabel('Tu nombre').fill('Ana Recover');
await page.getByRole('button', { name: 'Crear nuestra cuenta' }).click();
await page.waitForTimeout(2500);
const after = await page.locator('body').innerText();
const codeAfter = (after.match(/[A-Z2-7]{5}(?:-[A-Z2-7]{5}){4}/) || [''])[0];
say('recupera su espacio anterior', codeAfter === code && Boolean(codeAfter), codeAfter);
say('avisa de la recuperación', /Te hemos devuelto a tu espacio de siempre/.test(after));
say('no pide el código a mano', !/Desbloquear/.test(after));

await browser.close();
await stop();
console.log(JSON.stringify(out, null, 2));
