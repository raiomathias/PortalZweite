import { expect, test } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

test('Roles: editar permisos del Ayudante (viene con el cargo) y asignar personas al Oficial', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/roles');
  const ayudante = page.locator('[data-rol="ayudante"]');
  await expect(ayudante.getByRole('heading', { name: 'Ayudante' })).toBeVisible();
  await expect(page.locator('[data-rol="oficial"]')).toBeVisible();
  await ayudante.getByRole('switch', { name: 'Guardias (Ayudante)' }).click();
  await expect(ayudante.getByRole('button', { name: 'Asignar personas' })).toHaveCount(0);
  await ayudante.getByRole('button', { name: 'Guardar Ayudante' }).click();
  await expect(page.getByText('Rol Ayudante guardado.')).toBeVisible();
  const oficial = page.locator('[data-rol="oficial"]');
  await oficial.getByRole('button', { name: 'Asignar personas' }).click();
  await page.getByRole('dialog').getByLabel('Buscar personas').fill('227');
  await page.getByRole('dialog').getByRole('checkbox').first().click();
  await page.getByRole('dialog').getByRole('button', { name: /^Listo/ }).click();
  await oficial.getByRole('button', { name: 'Guardar Oficial' }).click();
  await expect(page.getByText('Rol Oficial guardado.')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Preselecciones: crear con horario por día, editar un día y borrar', async ({ page }, info) => {
  // El mock comparte su estado entre pruebas en paralelo: cada proyecto busca su propia tarjeta.
  const motivo = `Capacitación de rescate ${info.project.name}`;
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/preselecciones');
  await page.getByRole('button', { name: 'Nueva preselección' }).first().click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Motivo').fill(motivo);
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
  const tarjeta = page.locator('[data-preseleccion]').filter({ hasText: motivo }).first();
  await expect(tarjeta.getByText(motivo)).toBeVisible();
  await expect(tarjeta.getByText(/3 días con horario propio/)).toBeVisible();

  await tarjeta.getByRole('button', { name: `Borrar ${motivo}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(page.getByText('Preselección borrada.')).toBeVisible();
  expect(errores).toEqual([]);
});

/** Crea por la interfaz una preselección de día completo para hoy (27-11-2026 en los datos de ejemplo). */
async function preseleccionarHoy(page: import('@playwright/test').Page, claves: string[]) {
  await ir(page, 'admin/preselecciones');
  await page.getByRole('button', { name: 'Nueva preselección' }).first().click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Motivo').fill('Curso de trauma');
  await d.getByRole('button', { name: 'Elegir personas' }).click();
  const sel = page.getByRole('dialog').last();
  for (const c of claves) { await sel.getByLabel('Buscar personas').fill(c); await sel.getByRole('checkbox').first().click(); }
  await sel.getByRole('button', { name: /^Listo/ }).click();
  await d.locator('#ps-desde').fill('27-11-2026');
  await d.locator('#ps-hasta').fill('27-11-2026');
  await d.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(/Preselección guardada/)).toBeVisible();
}

test('Parte nuevo: los preseleccionados aparecen cubriendo cuartel y se puede marcar que fueron', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await preseleccionarHoy(page, ['211', '215']);
  await ir(page, 'emergencia?s=cuando');
  await page.getByRole('button', { name: 'Hoy' }).click();
  await page.getByLabel('Hora de inicio').fill('1520');
  await ir(page, 'emergencia?s=asistencia');
  const bloque = page.locator('[data-preseleccionados]');
  await expect(bloque.locator('[data-preseleccionado]')).toHaveCount(2);
  await expect(bloque.getByText('Curso de trauma').first()).toBeVisible();
  // Jorge dejó el curso y fue a la emergencia: pasa a la asistencia normal.
  await bloque.getByRole('checkbox', { name: 'Jorge Hoffmann Vera: fue a la emergencia' }).click();
  await expect(bloque.locator('[data-preseleccionado]')).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: 'Jorge Hoffmann Vera: cubrió cuartel' })).toHaveAttribute('aria-checked', 'false');
  await ir(page, 'emergencia?s=revisar');
  await expect(page.locator('[data-resumen-preseleccion]')).toHaveText('1 persona más por preselección (cubren cuartel).');
  expect(errores).toEqual([]);
});

test('Editor de parte: preseleccionados bloqueados, «fue» y quitar solo de este parte', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await preseleccionarHoy(page, ['211', '215']);
  await ir(page, 'admin/emergencias/1253');
  const editor = page.getByRole('dialog');
  const bloque = editor.locator('[data-preseleccionados]');
  await expect(bloque.locator('[data-preseleccionado]')).toHaveCount(2);
  await bloque.getByRole('checkbox', { name: 'Jorge Hoffmann Vera: fue a la emergencia' }).click();
  await expect(editor.getByRole('checkbox', { name: 'Jorge Hoffmann Vera: cubrió cuartel' })).toHaveAttribute('aria-checked', 'false');
  await bloque.getByRole('button', { name: 'Quitar a Ricardo Schwerter Oyarzún de este parte' }).click();
  await expect(editor.locator('[data-preseleccionados]')).toHaveCount(0);
  await expect(editor.getByText('Cambios sin guardar')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Claves radiales: un cargo de ayudante da permisos de «Ayudante» y uno administrativo no da ninguno', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  // El mock es compartido: cada proyecto crea su propio cargo.
  const celular = info.project.name === 'celular', clave = celular ? '206' : '206-A', nombre = celular ? 'Ayudante Primero' : 'Ayudante Segundo';
  const persona = celular ? 'Camila Rosas Bórquez' : 'Andrés Bittner Saldivia';
  await ingresar(page);
  await ir(page, 'admin/cargos');
  await page.getByRole('button', { name: 'Nuevo cargo' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Clave radial').fill(clave);
  await hoja.getByLabel('Nombre del cargo').fill(nombre);
  await hoja.getByLabel('Categoría').selectOption('administrativo');
  await expect(hoja.getByText('Los cargos administrativos no dan permisos extra.')).toBeVisible();
  await expect(hoja.getByLabel('Permisos que da')).toHaveCount(0);
  await hoja.getByLabel('Categoría').selectOption('operativo');
  await hoja.getByLabel('Permisos que da').selectOption('ayudante');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  const tarjeta = page.locator(`[data-cargo="${clave}"]`);
  await expect(tarjeta.getByText('Da permisos de Ayudante')).toBeVisible();
  await tarjeta.getByRole('button', { name: 'Asignar persona' }).click();
  await hoja.getByRole('searchbox', { name: 'Persona' }).fill(persona);
  await hoja.getByRole('button', { name: new RegExp(persona) }).click();
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(tarjeta.getByText(new RegExp(`^Hoy: ${persona}`))).toBeVisible();
  await ir(page, 'admin/roles');
  await expect(page.locator('[data-rol="ayudante"]').getByText(/por su cargo/)).toContainText(persona);
  await expect(page.locator('[data-rol="oficial"]').getByText(new RegExp(`por su cargo.*${persona}`))).toHaveCount(0);
  await ir(page, 'admin/cargos');
  await page.screenshot({ path: `${process.env.CAPS ?? 'test-results'}/cargo-${info.project.name}.png`, fullPage: true });
  expect(errores).toEqual([]);
});
