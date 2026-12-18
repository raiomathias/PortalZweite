import { expect, test } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

test('Roles: editar permisos del Ayudante y asignar personas', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/roles');
  const ayudante = page.locator('[data-rol="ayudante"]');
  await expect(ayudante.getByRole('heading', { name: 'Ayudante' })).toBeVisible();
  await expect(page.locator('[data-rol="oficial"]')).toBeVisible();
  await ayudante.getByRole('switch', { name: 'Ver Guardias (Ayudante)' }).click();
  await ayudante.getByRole('button', { name: 'Asignar personas' }).click();
  await page.getByRole('dialog').getByLabel('Buscar personas').fill('227');
  await page.getByRole('dialog').getByRole('checkbox').first().click();
  await page.getByRole('dialog').getByRole('button', { name: /^Listo/ }).click();
  await ayudante.getByRole('button', { name: 'Guardar Ayudante' }).click();
  await expect(page.getByText('Rol Ayudante guardado.')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Preselecciones: crear con horario por día, editar un día y borrar', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/preselecciones');
  await page.getByRole('button', { name: 'Nueva preselección' }).first().click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Motivo').fill('Capacitación de rescate');
  await d.getByRole('button', { name: 'Guardar' }).click();
  await expect(d.getByText('Elige al menos una persona.')).toBeVisible();

  await d.getByRole('button', { name: 'Elegir personas' }).click();
  const sel = page.getByRole('dialog').last();
  for (const c of ['226', '227']) { await sel.getByLabel('Buscar personas').fill(c); await sel.getByRole('checkbox').first().click(); }
  await sel.getByRole('button', { name: /^Listo · 2 personas/ }).click();

  await d.getByRole('button', { name: 'Horario por día' }).click();
  await d.locator('#ps-desde').fill('23-11-2026');
  await d.locator('#ps-hasta').fill('25-11-2026');
  await d.getByLabel('Hora de inicio').fill('0800');
  await d.getByLabel('Hora de término').fill('1200');
  await expect(d.locator('[data-dia]')).toHaveCount(3);
  // El martes es de 10 a 11.
  await d.getByLabel('Inicio del 24-11-2026').fill('1000');
  await d.getByLabel('Término del 24-11-2026').fill('1100');
  await d.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(/Preselección guardada/)).toBeVisible();

  await page.getByRole('button', { name: 'Todas' }).click();
  const tarjeta = page.locator('[data-preseleccion]').first();
  await expect(tarjeta.getByText('Capacitación de rescate')).toBeVisible();
  await expect(tarjeta.getByText(/3 días con horario propio/)).toBeVisible();

  await tarjeta.getByRole('button', { name: 'Borrar Capacitación de rescate' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(page.getByText('Preselección borrada.')).toBeVisible();
  expect(errores).toEqual([]);
});
