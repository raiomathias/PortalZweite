import { expect, test } from '@playwright/test';
import { ingresar, ir } from './ayuda';

test('Selector propio: teclado, escribir para saltar y Escape sin cerrar lo de atrás', async ({ page }) => {
  await ingresar(page);
  await ir(page, '_ui');
  const s = page.getByLabel('Selector', { exact: true }), lista = page.getByRole('listbox', { name: 'Opciones' });
  await expect(page.locator('select')).toHaveCount(0);
  await s.focus();
  await page.keyboard.press('ArrowDown');
  await expect(lista).toBeVisible();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await expect(lista).toHaveCount(0);
  await expect(s).toHaveText('HX-2');
  await expect(s).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('b'); await page.keyboard.press('Enter');
  await expect(s).toHaveText('B-2');
  // Abrir la lista no mueve la página.
  await s.scrollIntoViewIfNeeded();
  const antes = (await s.boundingBox())!.y;
  await s.click();
  await expect(lista).toBeVisible();
  expect(Math.abs((await s.boundingBox())!.y - antes)).toBeLessThan(2);
  await page.keyboard.press('Escape');
  await expect(lista).toHaveCount(0);
  await expect(s).toHaveText('B-2');
});

test('Selector propio: las listas largas traen buscador sin tildes', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'perfil');
  await page.getByLabel('Como administrador, puedes ver el de cualquier voluntario:').click();
  const buscar = page.getByLabel('Buscar opción');
  await buscar.fill('sebastian');
  await expect(page.getByRole('option')).toHaveCount(1);
  await buscar.press('Enter');
  await expect(page.getByLabel('Como administrador, puedes ver el de cualquier voluntario:')).toContainText('Sebastián');
});
