/* Diagnóstico temporal 2: cerrar sesión y volver a entrar; también entrar con contraseña incorrecta. */
import pw from '/opt/appjet/browser/node_modules/playwright/index.js';
const { chromium } = pw;

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const out = { steps: [], consoleErrors: [] };

const browser = await chromium.launch({
  executablePath: '/opt/appjet/browser-binaries/chromium-1234/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => out.consoleErrors.push(`PAGEERROR ${e.message}`.slice(0, 200)));
page.on('response', (r) => {
  if (r.url().includes('/api/') && r.status() >= 400) out.consoleErrors.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`);
});

const email = `login${Date.now()}@example.com`;
const pass = 'prueba12345';

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('input[type=email]', { timeout: 15000 });
await page.fill('input[placeholder="Como te llama tu pareja"]', 'Lola');
await page.fill('input[type=email]', email);
await page.fill('input[type=password]', pass);
await page.getByRole('button', { name: 'Crear nuestra cuenta' }).click();
await page.waitForTimeout(1800);
out.steps.push({ step: 'registro', text: (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 140) });

await page.getByRole('button', { name: 'Crear nuestro espacio' }).click();
await page.waitForTimeout(1800);
out.steps.push({ step: 'crea espacio', ok: (await page.innerText('body')).includes('Solo falta tu pareja') });

// Ir a Ajustes y cerrar sesión
await page.click('nav .nav__inner button:nth-child(5)');
await page.waitForTimeout(1000);
const signOut = page.getByRole('button', { name: /Cerrar sesión/i }).first();
out.steps.push({ step: 've botón cerrar sesión', ok: await signOut.count() > 0 });
await signOut.click();
await page.waitForTimeout(1500);
const afterOut = (await page.innerText('body')).replace(/\s+/g, ' ');
out.steps.push({ step: 'tras cerrar sesión', text: afterOut.slice(0, 160) });

// Volver a entrar: cambiar a modo "Entrar"
const modes = await page.locator('button').allInnerTexts();
out.steps.push({ step: 'botones de entrada', text: modes.map((t) => t.replace(/\n/g, ' ')).slice(0, 12) });

const enterBtn = page.getByRole('button', { name: /^Entrar$/ }).first();
if (await enterBtn.count()) {
  await enterBtn.click();
  await page.waitForTimeout(400);
} else {
  const toggle = page.getByRole('button', { name: /Ya tengo cuenta|Entrar/i }).first();
  if (await toggle.count()) { await toggle.click(); await page.waitForTimeout(400); }
}

await page.fill('input[type=email]', email);
await page.fill('input[type=password]', pass);
const submit = page.getByRole('button', { name: /Entrar|Iniciar sesión|Volver a entrar/i }).last();
out.steps.push({ step: 'submit entrar', text: await submit.innerText() });
await submit.click();
await page.waitForTimeout(2500);
const afterLogin = (await page.innerText('body')).replace(/\s+/g, ' ');
out.steps.push({ step: 'tras entrar', text: afterLogin.slice(0, 240), ok: /Lola/.test(afterLogin) });

await browser.close();
console.log(JSON.stringify(out, null, 2));
