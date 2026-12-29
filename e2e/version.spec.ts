import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir } from './ayuda';

const aviso = (page: Page) => page.getByText('Hay una nueva versión');

test('Versión nueva: con la versión publicada no avisa', async ({ page }) => {
  const r = page.waitForResponse(/version\.json/);
  await ingresar(page);
  expect((await (await r).json()).id).toBeTruthy();
  await expect(aviso(page)).toHaveCount(0);
});

test('Versión nueva: una copia antigua muestra el aviso; se puede dejar para después y «Recargar» trae la nueva', async ({ page }) => {
  let vieja = true;
  await page.route('**/version.json*', (r) => (vieja ? r.fulfill({ json: { id: 'otra' } }) : r.continue()));
  await ingresar(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ir(page, 'emergencia');
  await expect(aviso(page)).toBeVisible();
  const mando = page.getByRole('textbox', { name: 'Mando CBPM' });
  await page.getByRole('button', { name: 'Después' }).click();
  await expect(aviso(page)).toBeHidden();
  await mando.fill('Comandante de prueba');
  await ir(page, 'inventario');
  await expect(aviso(page)).toBeVisible();

  // Se deja una marca en la copia guardada: tras recargar no debe quedar nada de ella.
  await page.evaluate(async () => {
    (window as unknown as { vieja: boolean }).vieja = true;
    const k = (await caches.keys()).find((x) => x.includes('precache'))!;
    await (await caches.open(k)).put('/PortalZweite/marca-vieja', new Response('x'));
  });
  vieja = false;
  await page.getByRole('button', { name: 'Recargar' }).click();
  await page.waitForFunction(() => !(window as unknown as { vieja?: boolean }).vieja);
  await expect(page).toHaveURL(/#\/inventario/);
  await expect(page.getByRole('button', { name: /Menú de/ }).or(page.getByText('Inventario').first()).first()).toBeVisible();
  await expect(aviso(page)).toHaveCount(0);
  expect(await page.evaluate(async () => !!(await caches.match('/PortalZweite/marca-vieja')))).toBe(false);
});

test('Versión nueva: un archivo que no se puede bajar no deja pegada la copia antigua ni muestra avisos de más', async ({ page, baseURL }) => {
  // Intermediario que primero entrega el portal tal cual y después «publica» una versión con un archivo que no se puede bajar.
  let nueva = false;
  const srv = createServer(async (q, r) => {
    const o = await fetch(new URL(q.url!, baseURL));
    let cuerpo = Buffer.from(await o.arrayBuffer());
    if (nueva && q.url!.endsWith('/sw.js')) cuerpo = Buffer.from(cuerpo.toString().replace('[{', '[{"revision":null,"url":"assets/no-se-puede.js"},{'));
    if (q.url!.includes('no-se-puede')) { r.destroy(); return; }
    r.writeHead(o.status, { 'content-type': o.headers.get('content-type') ?? '' }).end(cuerpo);
  });
  await new Promise<void>((ok) => srv.listen(0, ok));
  try {
    const url = `http://localhost:${(srv.address() as AddressInfo).port}${new URL(baseURL!).pathname}`;
    const copias = () => page.evaluate(async () => (await caches.keys()).filter((k) => k.includes('precache')).length);
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    expect(await copias()).toBe(1);
    nueva = true;
    await page.reload();
    await expect.poll(() => page.evaluate(async () => {
      const g = (await navigator.serviceWorker.getRegistration())!;
      return !g.installing && !g.waiting && (await caches.keys()).filter((k) => k.includes('precache')).length;
    })).toBe(2);
    await page.waitForTimeout(500);
    await expect(aviso(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  } finally { srv.closeAllConnections(); srv.close(); }
});
