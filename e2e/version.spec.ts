import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir } from './ayuda';

/** Simula que una versión nueva tomó el control de la pestaña abierta. */
const versionNueva = async (page: Page) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => { (window as unknown as { vieja: boolean }).vieja = true; navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
};
const recargada = (page: Page) => page.waitForFunction(() => !(window as unknown as { vieja?: boolean }).vieja);

test('Versión nueva: recarga sola si no se tocó nada; con algo a medio hacer avisa y espera a cambiar de sección', async ({ page }) => {
  await ingresar(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ir(page, 'admin/estadisticas/calendario');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Descargar imagen' })).toBeVisible();
  await versionNueva(page);
  await recargada(page);
  await expect(page.getByRole('button', { name: 'Descargar imagen' })).toBeVisible();

  await page.evaluate(() => sessionStorage.removeItem('pz-recarga-por-version'));
  await ir(page, 'emergencia');
  const mando = page.getByRole('textbox', { name: 'Mando CBPM' });
  await mando.fill('Comandante de prueba');
  await versionNueva(page);
  const aviso = page.getByText('Hay una versión nueva del portal.');
  await expect(aviso).toBeVisible();
  await expect(mando).toHaveValue('Comandante de prueba');
  await page.getByRole('button', { name: 'Después' }).click();
  await expect(aviso).toBeHidden();
  await expect(mando).toHaveValue('Comandante de prueba');
  await ir(page, 'inventario');
  await recargada(page);
  await expect(page).toHaveURL(/#\/inventario/);
});
