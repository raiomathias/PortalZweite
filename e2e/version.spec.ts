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
