import { readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

/** Informe personalizado de Estadísticas: armar, ver, descargar y guardar como plantilla. */
const abrir = async (page: Page) => { await ingresar(page); await ir(page, 'admin/estadisticas/informe'); await expect(page.getByLabel('Título del informe')).toBeVisible(); };
const esCel = (i: TestInfo) => i.project.name === 'celular';
/** En celular la pantalla va por pasos; en escritorio están las tres columnas a la vista. */
const paso = async (page: Page, i: TestInfo, p: 'Elegir' | 'Armar' | 'Ver') => { if (esCel(i)) await page.getByRole('group', { name: 'Pasos del informe' }).getByRole('button', { name: new RegExp('^' + p) }).click(); };
const contenido = (page: Page) => page.getByRole('list', { name: 'Contenido del informe' });
const nombres = (page: Page) => contenido(page).getByRole('button', { name: /^Subir / }).evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!.slice(6)));
const vista = (page: Page) => page.getByRole('document', { name: 'Vista previa del informe' });
async function agregar(page: Page, i: TestInfo, busca: string, nombre: RegExp) {
  await paso(page, i, 'Elegir');
  await page.getByLabel('Buscar estadística').fill(busca);
  await page.getByRole('button', { name: nombre }).click();
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).first().click();
  await paso(page, i, 'Armar');
}

test('Informe personalizado: varias secciones, opciones, texto, orden, vista previa, PDF y Excel; el borrador sobrevive a recargar', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/pdfs');
  await page.getByRole('link', { name: 'Crear informe' }).click();
  await expect(page).toHaveURL(/estadisticas\/informe$/);
  await expect(page.getByLabel('Período', { exact: true })).toHaveValue('anio');
  await page.getByLabel('Título del informe').fill('Informe de prueba');

  await agregar(page, info, 'horas persona', /^Agregar Horas por persona/);
  await agregar(page, info, 'juntas', /^Agregar Qué máquinas salen juntas/);
  await agregar(page, info, 'noches', /^Agregar Noches/);
  const c = contenido(page);
  await expect(c.getByRole('listitem')).toHaveCount(3);

  // Subopciones: ambos formatos, los 5 primeros y otro período solo para esta estadística.
  await c.getByRole('button', { name: /Horas hombre por persona.*Tabla/ }).click();
  const op = page.getByRole('group', { name: 'Opciones de Horas hombre por persona' });
  await op.getByRole('button', { name: 'Ambos' }).click();
  await op.getByLabel('Cuántos mostrar').selectOption('5');
  await op.getByLabel('Período').selectOption('mes-anterior');
  await expect(c.getByText('Gráfico y tabla · Mes anterior · Los 5 primeros')).toBeVisible();

  await page.getByRole('button', { name: 'Agregar texto' }).click();
  await page.getByRole('group', { name: 'Opciones de Texto' }).getByRole('textbox', { name: 'Texto' }).fill('Conclusión del período.');
  await page.getByLabel('Posición de Texto').selectOption('0');
  await page.getByRole('button', { name: 'Subir Qué máquinas salen juntas' }).click();
  expect((await nombres(page)).slice(0, 3)).toEqual(['Texto', 'Qué máquinas salen juntas', 'Horas hombre por persona']);
  // Quitar se puede deshacer y conserva el lugar.
  await page.getByRole('button', { name: 'Quitar Qué máquinas salen juntas' }).click();
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeFocused();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  expect((await nombres(page))[1]).toBe('Qué máquinas salen juntas');

  await page.reload();
  await expect(contenido(page).getByRole('listitem')).toHaveCount(4);
  await expect(page.getByLabel('Título del informe')).toHaveValue('Informe de prueba');

  await paso(page, info, 'Ver');
  const v = vista(page);
  await expect(v.getByRole('heading', { name: 'Informe de prueba' })).toBeVisible();
  await expect(v.getByText('Conclusión del período.')).toBeVisible();
  await expect(v.getByRole('heading', { name: /2\.\s*Horas hombre por persona/ })).toBeVisible();
  await expect(v.getByText('Período propio: 01-10-2026 al 31-10-2026')).toBeVisible();
  await expect(v.getByRole('img', { name: 'Gráfico de barras: Horas hombre por persona' })).toBeVisible();
  await expect(v.getByRole('columnheader', { name: 'N°' }).first()).toBeVisible();

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('Informe_de_prueba_2026-01-01_a_2026-11-27.pdf');
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.getByRole('button', { name: 'Descargar Excel' })).toBeEnabled();
  const [xls] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar Excel' }).click()]);
  expect(xls.suggestedFilename()).toBe('Informe_de_prueba_2026-01-01_a_2026-11-27.xlsx');
  expect(readFileSync((await xls.path())!).subarray(0, 2).toString()).toBe('PK');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errores).toEqual([]);
});

test('Informe personalizado: estadística de personas pide a quién y usa la última elegida en la siguiente', async ({ page }, info) => {
  await abrir(page);
  await agregar(page, info, 'comparacion', /^Agregar Comparación con la Compañía/);
  const c = contenido(page);
  await expect(c.getByText(/Falta elegir personas/)).toBeVisible();
  await page.getByLabel('Buscar por nombre o clave').fill('226');
  await page.getByRole('checkbox', { name: /226/ }).click();
  await expect(c.getByText(/Falta elegir personas/)).toBeHidden();
  await agregar(page, info, 'lado', /^Agregar Personas lado a lado/);
  await expect(c.getByRole('listitem').filter({ hasText: 'Comparación entre personas' }).getByText(/Felipe Andrade/).first()).toBeVisible();
});

test('Informe personalizado: guardar, sobrescribir, copiar, abrir y borrar plantillas', async ({ page }, info) => {
  const errores = vigilarConsola(page), n = `Mensual ${info.project.name} ${info.workerIndex}-${Date.now() % 1e5}`;
  await abrir(page);
  await page.getByRole('button', { name: /^Resumen mensual/ }).click();
  await expect(contenido(page).getByRole('listitem')).toHaveCount(8);
  await expect(page.getByLabel('Período', { exact: true })).toHaveValue('mes-anterior');
  const hoja = page.getByRole('dialog', { name: 'Plantillas' }), abrirHoja = () => page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await abrirHoja();
  await hoja.getByLabel('Nombre de la plantilla').fill(n);
  await hoja.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(hoja).toBeHidden();
  await expect(page.getByText(`Plantilla «${n}»`, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Quitar Cifras del período' }).click();
  await expect(page.getByText(`Plantilla «${n}», con cambios sin guardar`)).toBeVisible();
  await abrirHoja();
  await expect(hoja.getByRole('button', { name: 'Guardar como copia' })).toBeDisabled();
  await hoja.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(hoja).toBeHidden();
  await abrirHoja();
  await hoja.getByLabel('Nombre de la plantilla').fill(n + ' copia');
  await hoja.getByRole('button', { name: 'Guardar como copia' }).click();
  await expect(hoja).toBeHidden();

  // Con cambios sin guardar, abrir otra pregunta antes.
  await page.getByLabel('Título del informe').fill('Otro título');
  await abrirHoja();
  await hoja.getByRole('button', { name: `Abrir la plantilla ${n}`, exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reemplazar' }).click();
  await expect(page.getByLabel('Título del informe')).toHaveValue('Resumen mensual de actividades');
  await expect(contenido(page).getByRole('listitem')).toHaveCount(7);

  await abrirHoja();
  for (const x of [n + ' copia', n]) {
    await hoja.getByRole('button', { name: `Eliminar la plantilla ${x}`, exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(hoja.getByRole('button', { name: `Abrir la plantilla ${x}`, exact: true })).toHaveCount(0);
  }
  expect(errores).toEqual([]);
});

test('Informe personalizado: plantilla ajena y antigua se abre con aviso y solo permite guardar copia', async ({ page }) => {
  const config = { version: 1, titulo: 'De antes', periodo: { k: 'mes' }, bloques: [{ tipo: 'dato', dato: 'ya.no.existe' }, { tipo: 'dato', dato: 'persona.cifras', op: { personas: ['zz9'] } }, { tipo: 'dato', dato: 'guardias.cifras' }] };
  await page.route('**/rpc/pd_informe_plantillas', (r) => r.fulfill({ json: [{ id: 5, nombre: 'Ajena', config, autor: '226', autor_nombre: 'Felipe Andrade', actualizado_en: '2026-10-01T10:00:00-03:00', editable: false }] }));
  await abrir(page);
  await page.getByRole('button', { name: 'Abrir la plantilla Ajena' }).click();
  await expect(contenido(page).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText('Se omitió una estadística que ya no existe.')).toBeVisible();
  await expect(page.getByText(/ya no está en los datos \(clave zz9\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Plantillas' });
  await expect(hoja.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: /^Eliminar/ })).toHaveCount(0);
  await hoja.getByLabel('Nombre de la plantilla').fill('Mi copia');
  await expect(hoja.getByRole('button', { name: 'Guardar como copia' })).toBeEnabled();
});

test('Informe personalizado: sin plantillas en el servidor, lo demás funciona y se explica', async ({ page }, info) => {
  await page.route('**/rpc/pd_informe_plantillas', (r) => r.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Could not find the function public.pd_informe_plantillas' } }));
  await abrir(page);
  await page.getByRole('button', { name: /^Guardias/ }).filter({ hasText: 'noches sin guardia' }).click();
  await page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Plantillas' });
  await expect(hoja.getByText('Las plantillas no están disponibles')).toBeVisible();
  await expect(hoja.getByLabel('Nombre de la plantilla')).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await paso(page, info, 'Ver');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Informe_de_guardias_2026-10-01_a_2026-10-31\.pdf$/);
  await paso(page, info, 'Armar');
  await page.getByLabel('Título del informe').fill('Cambiado');
  await page.getByRole('button', { name: 'Empezar de nuevo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(page.getByText('parte de uno de estos informes')).toBeVisible();
});
