import { readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { elegir, ingresar, ir, vigilarConsola } from './ayuda';

/** Informe personalizado: de qué partir, armar sobre la hoja, descargar y guardar como plantilla. */
const abrir = async (page: Page) => { await ingresar(page); await ir(page, 'admin/estadisticas/informe'); await expect(page.getByRole('group', { name: 'Sección' })).toBeVisible(); };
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
  await page.getByRole('navigation', { name: 'Vistas de Informes' }).getByRole('link', { name: 'Plantillas' }).click();
  await expect(page).toHaveURL(/estadisticas\/informe$/);
  await blanco(page);
  await agregar(page, 'Agregar estadísticas', [['horas persona', /^Horas por persona/], ['juntas', /^Qué máquinas salen juntas/], ['noches', /^Noches/]]);
  await expect(partes(page)).toHaveCount(3);
  await todo(page);
  await expect(page.getByRole('button', { name: 'Período: Este año' })).toBeVisible();
  await page.getByLabel('Título del informe').fill('Informe de prueba');
  await listo(page, info);

  // Subopciones: ambos formatos, los 5 primeros y otro período solo para esta estadística.
  await page.getByRole('button', { name: 'Cambiar Horas hombre por persona' }).click();
  const op = page.getByRole('group', { name: 'Opciones de Horas hombre por persona' });
  await op.getByRole('button', { name: 'Ambos' }).click();
  await elegir(op.getByLabel('Cuántos mostrar'), '5');
  await op.getByText('Otro período o filtros').click();
  await op.getByRole('button', { name: 'Período: El del informe' }).click();
  await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
  await expect(op.getByRole('button', { name: 'Período: Mes anterior' })).toBeVisible();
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
  // Se abre siempre en la lista; el borrador se retoma con un toque.
  await page.getByRole('button', { name: /^Seguir con el informe/ }).click();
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
  const hoja = page.getByRole('dialog', { name: 'Guardar como plantilla' }), guardar = () => page.getByRole('button', { name: 'Guardar plantilla', exact: true }).click(), galeria = () => page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await guardar();
  await hoja.getByLabel('Nombre de la plantilla').fill(n);
  await hoja.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(hoja).toBeHidden();
  await expect(page.getByText(`Plantilla «${n}»`, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar Cifras del período' }).click();
  await page.getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(page.getByText(`Plantilla «${n}», con cambios sin guardar`)).toBeVisible();
  await guardar();
  await expect(hoja.getByRole('button', { name: 'Guardar como copia' })).toBeDisabled();
  await hoja.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(hoja).toBeHidden();
  await guardar();
  await hoja.getByLabel('Nombre de la plantilla').fill(n + ' copia');
  await hoja.getByRole('button', { name: 'Guardar como copia' }).click();
  await expect(hoja).toBeHidden();

  // Se puede ir a las plantillas y volver sin perder lo que se lleva; abrir otra con cambios sin guardar pregunta antes.
  await todo(page);
  await page.getByLabel('Título del informe').fill('Otro título');
  await listo(page, info);
  await galeria();
  await page.getByRole('button', { name: /^Seguir con el informe/ }).click();
  await expect(doc(page).getByRole('heading', { name: 'Otro título' })).toBeVisible();
  await galeria();
  await page.getByRole('button', { name: `Abrir la plantilla ${n}`, exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reemplazar' }).click();
  await expect(doc(page).getByRole('heading', { name: 'Resumen mensual de actividades' })).toBeVisible();
  await expect(partes(page)).toHaveCount(7);

  await galeria();
  for (const x of [n + ' copia', n]) {
    await page.getByRole('button', { name: `Eliminar la plantilla ${x}`, exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByRole('button', { name: `Abrir la plantilla ${x}`, exact: true })).toHaveCount(0);
  }
  expect(errores).toEqual([]);
});

test('Plantillas: secciones, buscador y fechas para todas; mes, rango en el calendario y un año antes', async ({ page }) => {
  const errores = vigilarConsola(page);
  await abrir(page);
  for (const s of ['Generales y memoria', 'Emergencias y máquinas', 'Asistencia y personas', 'Guardias']) await expect(page.getByRole('region', { name: s, exact: true })).toBeVisible();
  await page.getByRole('group', { name: 'Sección' }).getByRole('button', { name: /^Emergencias/ }).click();
  await expect(page.getByRole('region', { name: 'Guardias', exact: true })).toHaveCount(0);
  await page.getByRole('group', { name: 'Sección' }).getByRole('button', { name: /^Todas/ }).click();
  await page.getByLabel('Buscar plantilla').fill('comparacion ano');
  await expect(page.getByRole('button', { name: /^Comparación con el año anterior/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Resumen mensual/ })).toHaveCount(0);

  // Un mes: la tarjeta y el informe quedan con él, y la comparación usa el mismo mes un año antes.
  await page.getByRole('button', { name: 'Fechas del informe: Las de cada plantilla' }).click();
  await page.getByRole('button', { name: 'Mes o año' }).click();
  await expect(page.getByRole('button', { name: 'Diciembre 2026' })).toBeDisabled();
  await page.getByRole('button', { name: 'Septiembre 2026' }).click();
  await expect(page.getByRole('button', { name: 'Fechas del informe: Septiembre 2026' })).toBeVisible();
  await page.getByRole('button', { name: /^Comparación con el año anterior.*Septiembre 2026/ }).click();
  await expect(doc(page).getByText('Período: 01-09-2026 al 30-09-2026')).toBeVisible();
  await expect(doc(page).getByText('Período propio: 01-09-2025 al 30-09-2025').first()).toBeVisible();

  // Dos días tocados en el calendario, también al revés.
  await page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await page.getByRole('button', { name: /^Fechas del informe/ }).click();
  await page.getByRole('button', { name: 'Fechas', exact: true }).click();
  await page.getByRole('button', { name: 'Martes 15 de septiembre de 2026' }).click();
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  await page.getByRole('button', { name: 'Jueves 20 de agosto de 2026' }).click();
  await expect(page.getByLabel('Desde')).toHaveValue('20-08-2026');
  await expect(page.getByLabel('Hasta')).toHaveValue('15-09-2026');
  await page.getByRole('button', { name: 'Usar estas fechas' }).click();
  await page.getByRole('button', { name: /^Guardias del mes/ }).click();
  await expect(doc(page).getByText('Período: 20-08-2026 al 15-09-2026')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Plantillas: la ficha y la comparación piden a quién antes de abrirse', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: /^Ficha de un voluntario/ }).click();
  let v = page.getByRole('dialog', { name: 'Ficha de un voluntario' });
  await expect(v.getByRole('button', { name: 'Abrir informe' })).toBeDisabled();
  for (const c of ['225', '226']) { await v.getByLabel('Buscar por nombre o clave').fill(c); await v.getByRole('checkbox', { name: new RegExp(c) }).click(); }
  await expect(v.getByRole('list', { name: /elegidos/ }).getByRole('button')).toHaveCount(1);
  await v.getByRole('button', { name: 'Abrir informe' }).click();
  await expect(partes(page)).toHaveCount(6);
  await expect(doc(page).getByText(/Felipe Andrade/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await page.getByRole('button', { name: /^Comparar voluntarios/ }).click();
  v = page.getByRole('dialog', { name: 'Comparar voluntarios' });
  await v.getByLabel('Buscar por nombre o clave').fill('225'); await v.getByRole('checkbox', { name: /225/ }).click();
  await expect(v.getByRole('button', { name: 'Abrir informe' })).toBeDisabled();
  await v.getByLabel('Buscar por nombre o clave').fill('226'); await v.getByRole('checkbox', { name: /226/ }).click();
  await v.getByRole('button', { name: 'Abrir informe' }).click();
  await expect(partes(page)).toHaveCount(4);
});

test('Calendario propio: se abre desde el campo de fecha, cambia de mes y año, y se maneja con el teclado', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'emergencia');
  const campo = page.getByRole('textbox', { name: 'Fecha de inicio' });
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrir calendario' }).click();
  const cal = page.getByRole('dialog', { name: 'Calendario' });
  await expect(cal.getByRole('grid', { name: 'Noviembre 2026' })).toBeVisible();
  await expect(page.getByText('Indica la fecha de inicio')).toHaveCount(0);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  await expect(campo).toHaveValue('20-11-2026');
  await expect(cal).toBeHidden();
  await page.getByRole('button', { name: 'Abrir calendario' }).click();
  await cal.getByRole('button', { name: /elegir mes y año/ }).click();
  await cal.getByRole('button', { name: 'Octubre 2026' }).click();
  await cal.getByRole('button', { name: 'Sábado 31 de octubre de 2026' }).click();
  await expect(campo).toHaveValue('31-10-2026');
  await page.getByRole('button', { name: 'Abrir calendario' }).click();
  await cal.getByRole('button', { name: 'Hoy' }).click();
  await expect(campo).toHaveValue('27-11-2026');
  await campo.fill('26-11-2026');
  await expect(campo).toHaveValue('26-11-2026');
  expect(errores).toEqual([]);
});

test('Informe personalizado: plantilla ajena y antigua se abre con aviso y solo permite guardar copia', async ({ page }) => {
  const config = { version: 1, titulo: 'De antes', periodo: { k: 'mes' }, bloques: [{ tipo: 'dato', dato: 'ya.no.existe' }, { tipo: 'dato', dato: 'persona.cifras', op: { personas: ['zz9'] } }, { tipo: 'dato', dato: 'guardias.cifras' }] };
  await page.route('**/rpc/pd_informe_plantillas', (r) => r.fulfill({ json: [{ id: 5, nombre: 'Ajena', config, autor: '226', autor_nombre: 'Felipe Andrade', actualizado_en: '2026-10-01T10:00:00-03:00', editable: false }] }));
  await abrir(page);
  await expect(page.getByRole('button', { name: /^Eliminar/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrir la plantilla Ajena' }).click();
  await expect(partes(page)).toHaveCount(2);
  await expect(page.getByText('Se omitió una estadística que ya no existe.')).toBeVisible();
  await expect(page.getByText(/ya no está en los datos \(clave zz9\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar plantilla', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Guardar como plantilla' });
  await expect(hoja.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
  await hoja.getByLabel('Nombre de la plantilla').fill('Mi copia');
  await expect(hoja.getByRole('button', { name: 'Guardar como copia' })).toBeEnabled();
});

test('Informe personalizado: sin plantillas en el servidor, lo demás funciona y se explica', async ({ page }, info) => {
  await page.route('**/rpc/pd_informe_plantillas', (r) => r.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Could not find the function public.pd_informe_plantillas' } }));
  await abrir(page);
  await expect(page.getByText('Las plantillas guardadas no están disponibles')).toBeVisible();
  await page.getByRole('button', { name: /^Guardias/ }).filter({ hasText: 'noches sin guardia' }).click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Informe_de_guardias_2026-10-01_a_2026-10-31\.pdf$/);
  // Partir de cero con cambios sin guardar pregunta antes.
  await todo(page);
  await page.getByLabel('Título del informe').fill('Cambiado');
  await listo(page, info);
  await page.getByRole('button', { name: 'Plantillas', exact: true }).click();
  await page.getByRole('button', { name: 'Hoja en blanco' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reemplazar' }).click();
  await expect(partes(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Agregar estadísticas' })).toBeVisible();
});
