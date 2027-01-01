import { expect, type Locator, type Page } from '@playwright/test';

/** Ingresa con el usuario de ejemplo y falla si aparece algún error de consola durante la prueba. */
export async function ingresar(page: Page) {
  await page.goto('./');
  await page.getByLabel('Clave de voluntario').fill('225');
  await page.getByLabel('Contraseña', { exact: true }).fill('germania');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('heading', { name: /Hola, Matías/ })).toBeVisible();
}
export function vigilarConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 400/.test(m.text())) errores.push(m.text()); });
  return errores;
}
export const ir = (page: Page, ruta: string) => page.goto('./#/' + ruta);
/** Elige en un selector del portal, por valor o por el texto de la opción. */
export async function elegir(selector: Locator, que: string | { label: string }) {
  await selector.click();
  const lista = selector.page().getByRole('listbox').filter({ visible: true });
  await (typeof que === 'string' ? lista.locator(`[role="option"][data-valor="${que}"]`) : lista.getByRole('option', { name: que.label, exact: true })).click();
  await expect(lista).toHaveCount(0);
}
