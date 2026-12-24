import { readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

/** Informe personalizado: de qué partir, armar sobre la hoja, descargar y guardar como plantilla. */
const abrir = async (page: Page) => { await ingresar(page); await ir(page, 'admin/estadisticas/informe'); await expect(page.getByText('¿Con qué quieres partir?')).toBeVisible(); };
const esCel = (i: TestInfo) => i.project.name === 'celular';
const doc = (page: Page) => page.getByRole('document', { name: 'Informe' });
const partes = (page: Page) => doc(page).getByRole('button', { name: /^Cambiar (?!título)/ });
const nombres = (page: Page) => partes(page).evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!.slice(8)));
const blanco = (page: Page) => page.getByRole('button', { name: /^Hoja en blanco/ }).click();
/** Marca estadísticas en la ventana de agregar y las agrega juntas. */
async function agregar(page: Page, boton: string, l: Array<[string, RegExp]>) {
  await page.getByRole('button', { name: boton, exact: true }).click();
  const v = page.getByRole('dialog', { name: 'Agregar al informe' });
  for (const [busca, nombre] of l) { await v.getByLabel('Buscar estadística').fill(busca); await v.getByRole('checkbox', { name: nombre }).click(); }
  await v.getByRole('button', { name: /^Agregar \d+ estadística/ }).click();
  await expect(v).toBeHidden();
}
/** En celular las opciones están en una hoja que se cierra con «Listo». */
const listo = async (page: Page, i: TestInfo) => { if (esCel(i)) { await page.getByRole('button', { name: 'Listo' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); } };
const todo = async (page: Page) => page.getByRole('button', { name: 'Cambiar título, período y firmas' }).click();

test('Informe personalizado: armar sobre la hoja, opciones, texto, orden, PDF y Excel; el borrador sobrevive a recargar', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/pdfs');
  await page.getByRole('link', { name: 'Crear informe' }).click();
  await expect(page).toHaveURL(/estadisticas\/informe$/);
  await blanco(page);
  await agregar(page, 'Agregar estadísticas', [['horas persona', /^Horas por persona/], ['juntas', /^Qué máquinas salen juntas/], ['noches', /^Noches/]]);
  await expect(partes(page)).toHaveCount(3);
  await todo(page);
  await expect(page.getByLabel('Período', { exact: true })).toHaveValue('anio');
  await page.getByLabel('Título del informe').fill('Informe de prueba');
  await listo(page, info);

  // Subopciones: ambos formatos, los 5 primeros y otro período solo para esta estadística.
  await page.getByRole('button', { name: 'Cambiar Horas hombre por persona' }).click();
  const op = page.getByRole('group', { name: 'Opciones de Horas hombre por persona' });
  await op.getByRole('button', { name: 'Ambos' }).click();
  await op.getByLabel('Cuántos mostrar').selectOption('5');
  await op.getByText('Otro período o filtros').click();
  await op.getByLabel('Período').selectOption('mes-anterior');
  await listo(page, info);

  // El «+» agrega justo en ese lugar.
  await page.getByRole('button', { name: 'Agregar al principio' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Texto propio' }).click();
  await page.getByRole('group', { name: 'Opciones de Texto' }).getByRole('textbox', { name: 'Texto' }).fill('Conclusión del período.');
  await listo(page, info);
  await todo(page);
  await page.getByRole('button', { name: 'Subir Qué máquinas salen juntas' }).click();
  await listo(page, info);
  expect((await nombres(page)).slice(0, 3)).toEqual(['Texto', 'Qué máquinas salen juntas', 'Horas hombre por persona']);
  // Quitar se puede deshacer y conserva el lugar.
  await page.getByRole('button', { name: 'Cambiar Qué máquinas salen juntas' }).click();
  await page.getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(partes(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  expect((await nombres(page))[1]).toBe('Qué máquinas salen juntas');

  await page.reload();
  await expect(partes(page)).toHaveCount(4);
  const v = doc(page);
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

test('Informe personalizado: al partir de un informe listo, la hoja muestra de inmediato el contenido de cada sección', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: /^Guardias/ }).filter({ hasText: 'noches sin guardia' }).click();
  await expect(partes(page)).toHaveCount(5);
  const v = doc(page);
  await expect(v.getByText('Guardias registradas', { exact: true })).toBeVisible();
  await expect(v.getByRole('img', { name: 'Gráfico de columnas: Guardias por día de la semana' })).toBeVisible();
  expect(await v.getByRole('table').count()).toBeGreaterThan(0);
});

test('Informe personalizado: estadística de personas pide a quién y usa la última elegida en la siguiente', async ({ page }, info) => {
  await abrir(page);
  await blanco(page);
  await agregar(page, 'Agregar estadísticas', [['comparacion', /^Comparación con la Compañía/]]);
  // Como falta elegir a la persona, sus opciones se abren solas.
  await page.getByLabel('Buscar por nombre o clave').fill('226');
  await page.getByRole('checkbox', { name: /226/ }).click();
  await listo(page, info);
  await expect(doc(page).getByText(/Felipe Andrade/).first()).toBeVisible();
  await agregar(page, 'Agregar después de Comparación con la Compañía', [['lado', /^Personas lado a lado/]]);
  await expect(partes(page)).toHaveCount(2);
  await expect(doc(page).getByRole('region', { name: 'Comparación entre personas' }).getByText(/Felipe Andrade/).first()).toBeVisible();
});

test('Informe personalizado: guardar, sobrescribir, copiar, abrir y borrar plantillas', async ({ page }, info) => {
  const errores = vigilarConsola(page), n = `Mensual ${info.project.name} ${info.workerIndex}-${Date.now() % 1e5}`;
  await abrir(page);
  await page.getByRole('button', { name: /^Resumen mensual/ }).click();
  await expect(partes(page)).toHaveCount(8);
  const hoja = page.getByRole('dialog', { name: 'Plantillas' }), abrirHoja = () => page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await abrirHoja();
  await hoja.getByLabel('Nombre de la plantilla').fill(n);
  await hoja.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(hoja).toBeHidden();
  await expect(page.getByText(`Plantilla «${n}»`, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar Cifras del período' }).click();
  await page.getByRole('button', { name: 'Quitar', exact: true }).click();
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
  await todo(page);
  await page.getByLabel('Título del informe').fill('Otro título');
  await listo(page, info);
  await abrirHoja();
  await hoja.getByRole('button', { name: `Abrir la plantilla ${n}`, exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reemplazar' }).click();
  await expect(doc(page).getByRole('heading', { name: 'Resumen mensual de actividades' })).toBeVisible();
  await expect(partes(page)).toHaveCount(7);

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
  await expect(partes(page)).toHaveCount(2);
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
  await expect(page.getByText('Las plantillas no están disponibles')).toBeVisible();
  await page.getByRole('button', { name: /^Guardias/ }).filter({ hasText: 'noches sin guardia' }).click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Informe_de_guardias_2026-10-01_a_2026-10-31\.pdf$/);
  await todo(page);
  await page.getByLabel('Título del informe').fill('Cambiado');
  await listo(page, info);
  await page.getByRole('button', { name: 'Empezar otro' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(page.getByText('¿Con qué quieres partir?')).toBeVisible();
});
