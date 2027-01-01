import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

/** Estadísticas: pasa del año en curso a todo el historial. */
async function verTodo(page: Page) {
  const todo = page.getByRole('button', { name: 'Todo', exact: true }), hoja = page.getByRole('button', { name: /^Período:/ });
  await expect(todo.or(hoja).first()).toBeVisible();
  if (await todo.isVisible()) await todo.click();
  else { await hoja.click(); await page.getByRole('button', { name: 'Todo el historial' }).click(); }
  await expect(page.getByText(/· 252 partes/).first()).toBeVisible();
}

test.describe('Sesión y navegación', () => {
  test('contraseña incorrecta muestra el error en línea', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Clave de voluntario').fill('225');
    await page.getByLabel('Contraseña', { exact: true }).fill('mala');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(page.getByRole('alert')).toContainText('incorrectos');
  });

  test('ingresa, recupera la sesión al recargar y el botón Atrás no saca de la app', async ({ page }) => {
    const errores = vigilarConsola(page);
    await ingresar(page);
    await ir(page, 'guardia');
    await expect(page.getByRole('heading', { name: 'Registrar guardia' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Registrar guardia' })).toBeVisible();
    await ir(page, 'perfil');
    await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Registrar guardia' })).toBeVisible();
    expect(errores).toEqual([]);
  });

  test('sin sesión, cualquier ruta lleva al ingreso', async ({ page }) => {
    await ir(page, 'inventario/lista');
    await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  });
});

test('Emergencia: una fecha de otro año pide confirmación, pero se puede aceptar', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'emergencia?s=cuando');
  const anio = new Date().getFullYear();
  await page.getByLabel('Fecha de inicio').fill('1212' + (anio + 1));
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText(`¿El parte es del año ${anio + 1}?`);
  await dialogo.getByRole('button', { name: 'Corregir la fecha' }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByLabel('Fecha de inicio')).toBeFocused();
  await page.getByLabel('Fecha de inicio').fill('0101' + (anio - 20));
  await dialogo.getByRole('button', { name: `Sí, es de ${anio - 20}` }).click();
  await expect(page.getByLabel('Fecha de inicio')).toHaveValue(`01-01-${anio - 20}`);
  // Con el año actual no hay aviso.
  await page.getByRole('button', { name: 'Hoy' }).click();
  await expect(dialogo).toHaveCount(0);
});

test('Emergencia: se llena en cualquier orden y llega a «Parte registrado»', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  // Primero la asistencia, antes de la fecha.
  await ir(page, 'emergencia?s=asistencia');
  await page.getByRole('checkbox', { name: /Andrés Bittner Saldivia/ }).click();
  await page.getByRole('checkbox', { name: /Camila Rosas Bórquez/ }).click();
  // Camila no fue al lugar: cubrió cuartel (cuenta como asistencia, en el PDF va con O).
  const cuartel = page.getByRole('checkbox', { name: 'Camila Rosas Bórquez: cubrió cuartel' });
  await cuartel.click();
  await expect(cuartel).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('1 al llamado · 1 en cuartel')).toBeVisible();
  // Enviar sin el resto: no avanza y lista lo que falta.
  await ir(page, 'emergencia?s=revisar');
  await expect(page.getByText(/Faltan \d+ datos/)).toBeVisible();
  await ir(page, 'emergencia?s=lugar');
  await page.getByRole('combobox', { name: 'Tipo de acto' }).fill('10-0-1');
  await page.getByLabel('Dirección', { exact: true }).fill('Urmeneta 480');
  await page.getByLabel('Ciudad', { exact: true }).fill('Puerto Montt');
  await ir(page, 'emergencia?s=cuando');
  await page.getByRole('button', { name: 'Hoy' }).click();
  await page.getByLabel('Hora de inicio').fill('1520');
  await page.getByLabel('Hora de término').fill('1605');
  await expect(page.getByLabel('Hora de término')).toHaveValue('16:05');
  await page.getByLabel('Mando CBPM').fill('C-2');
  await page.getByRole('button', { name: /Felipe Andrade Gallardo/ }).click();
  // El borrador sobrevive a una recarga.
  await page.reload();
  await page.getByRole('button', { name: /Continuar/ }).click();
  await ir(page, 'emergencia?s=revisar');
  await expect(page.getByText(/Faltan \d+ datos/)).toHaveCount(0);
  await expect(page.getByText('2 personas en total · 1 cubrieron cuartel.')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar parte' }).click();
  await expect(page.getByRole('heading', { name: /Parte .+ registrado/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Cierra tu sesión/)).toBeVisible();
  // El PDF ya no depende de un servicio externo: se genera en el navegador al abrirlo.
  await expect(page.getByText(/No se pudo generar el PDF/)).toHaveCount(0);
  await page.getByRole('button', { name: /Ver el PDF del parte/ }).click();
  await expect(page.getByRole('button', { name: 'Descargar' })).toBeEnabled({ timeout: 15_000 });
  expect(errores).toEqual([]);
});

test('Guardia: carga la existente y guarda', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna');
  await expect(page.getByText(/Estás editando una guardia existente/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Emergencias de la guardia' })).toBeVisible();
  // Cada persona es una línea; pieza y cama aparecen al tocarla.
  await expect(page.getByRole('group', { name: 'Pieza' })).toHaveCount(0);
  await page.locator('[data-integrante] button[aria-expanded]').first().click();
  await expect(page.getByRole('group', { name: 'Pieza' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  await expect(page.getByRole('status').filter({ hasText: /guardada/ })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Inventario: mapa, compartimento, lista con búsqueda y cargas', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'inventario');
  await page.getByRole('button', { name: /G3/ }).first().click();
  await expect(page.getByRole('dialog')).toContainText('G3');
  await page.keyboard.press('Escape');
  await ir(page, 'inventario/lista');
  await page.getByRole('searchbox').first().fill('halligan');
  await expect(page.getByText(/Halligan/).first()).toBeVisible();
  await ir(page, 'inventario/cargas');
  await expect(page.getByText('Vencida').first()).toBeVisible();
  // La pestaña activa queda siempre a la vista.
  await expect(page.getByRole('link', { name: 'Niveles de carga' })).toBeInViewport();
  expect(errores).toEqual([]);
});

test('Perfil: podio y ranking por mes y año', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'perfil');
  await expect(page.getByText('Felipe Andrade', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Empatado con/).first()).toBeVisible();
  await expect(page.getByText(/A 0 emergencia/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Año', exact: true }).click();
  await expect(page.getByText('Tú').first()).toBeVisible();
  expect(errores).toEqual([]);
});

test('Admin: partes paginados, cuántos son de prueba y editor', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/emergencias');
  await expect(page.getByText('2026-232').first()).toBeVisible();
  // «De prueba» se cuenta sobre el total aunque el filtro sea «Solo reales».
  await expect(page.getByText('252 partes · 1 de prueba sin mostrar')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cargar 20 más · 20 de 252/ })).toBeVisible();
  await expect(page.getByText('2026-200').first()).toHaveCount(0);
  await ir(page, 'admin/emergencias/1253');
  const editor = page.getByRole('dialog');
  await expect(editor).toContainText('2026-232');
  await expect(editor.getByLabel(/Hora de inicio/)).toHaveValue('15:43');
  // Asistencia: cada persona se puede marcar como «Cubrió cuartel».
  const marcas = editor.getByRole('checkbox', { name: /cubrió cuartel/ });
  await expect(marcas.first()).toBeVisible();
  const antes = await editor.getByRole('checkbox', { name: /cubrió cuartel/, checked: true }).count();
  const libre = editor.getByRole('checkbox', { name: /cubrió cuartel/, checked: false }).first();
  const nombre = await libre.getAttribute('aria-label');
  await libre.click();
  await expect(editor.getByRole('checkbox', { name: nombre!, exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(editor.getByRole('checkbox', { name: /cubrió cuartel/, checked: true })).toHaveCount(antes + 1);
  expect(errores).toEqual([]);
});

test('Estadísticas: mismos totales que la versión anterior y asistencia por llamado de solo lectura', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/resumen');
  // Se abre en el año en curso; el historial completo está a un clic (en celular, dentro de la hoja «Período»).
  await expect(page.getByText(/^Del 01-01-2026 al 27-11-2026 · 231 partes/)).toBeVisible();
  await verTodo(page);
  for (const t of ['252', '2.143', '417', '1 h 49 min']) await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
  await ir(page, 'admin/estadisticas/llamados');
  await expect(page.getByText(/Solo lectura/i).first()).toBeVisible();
  // Usa el período en curso y se puede ordenar por horas hombre o asistentes; un día elegido se busca en todos los partes.
  await expect(page.getByText(/^252 partes; se muestran los 30 más recientes/)).toBeVisible();
  await page.getByLabel('Ordenar por').selectOption('horas');
  await expect(page.getByText(/Los 10 con más horas concentran el \d+ % del total/)).toBeVisible();
  const horas = (await page.locator('h3 button b').allInnerTexts()).slice(0, 5).map((t) => parseInt(t, 10));
  expect(horas.length).toBe(5);
  expect(horas[0]).toBeGreaterThan(0);
  expect([...horas].sort((a, b) => b - a)).toEqual(horas);
  const [excel] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar para Excel' }).click()]);
  expect(excel.suggestedFilename()).toBe('partes_2026-11-27.csv');
  expect(errores).toEqual([]);
});

test('Estadísticas · PDFs: informe con hoja oficial y partes en masa', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/pdfs');
  await expect(page.getByRole('heading', { name: 'Informes en PDF' })).toBeVisible();
  // Primero el de Ayudantía, con el mes anterior ya elegido, aunque las demás vistas estén en el año en curso.
  await expect(page.getByText(/^Del 01-10-2026 al 31-10-2026/)).toBeVisible();
  const dialogo = page.getByRole('dialog');
  await page.getByRole('region', { name: 'Informe de Ayudantía' }).getByRole('button', { name: 'Generar PDF' }).click();
  await expect(dialogo.getByLabel('Desde')).toHaveValue('01-10-2026');
  await expect(dialogo.getByLabel('Hasta')).toHaveValue('31-10-2026');
  const [mensual] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Generar y descargar' }).click()]);
  expect(mensual.suggestedFilename()).toMatch(/\.pdf$/);
  await expect(dialogo).toHaveCount(0);
  await page.getByRole('region', { name: 'Guardias' }).getByRole('button', { name: 'Generar PDF' }).first().click();
  await expect(dialogo.getByLabel('Firma 1', { exact: true })).toHaveValue('Ayudante');
  const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Generar y descargar' }).click()]);
  expect(descarga.suggestedFilename()).toBe('Libro_de_Guardias_2026-10-01_a_2026-10-31.pdf');
  if (info.project.name === 'escritorio') {
    await page.getByRole('button', { name: 'Mes actual' }).click();
    await expect(page.getByText(/17 partes\)/)).toBeVisible();
    const [masivo] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('button', { name: 'Un solo PDF con todos' }).click()]);
    expect(masivo.suggestedFilename()).toBe('Partes_2026-11-01_a_2026-11-27.pdf');
  }
  expect(errores).toEqual([]);
});

test('Estadísticas: cinco entradas, los enlaces antiguos siguen sirviendo y recuerda la vista elegida', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/resumen');
  const nav = page.getByRole('navigation', { name: 'Secciones de estadísticas' });
  await expect(nav.getByRole('link')).toHaveText(['Resumen', 'Emergencias', 'Personas', 'Guardias', 'Informes']);
  for (const l of await nav.getByRole('link').all()) await expect(l).toBeInViewport();
  // Emergencias recuerda la última vista; Informes parte siempre por los listos.
  await nav.getByRole('link', { name: 'Emergencias' }).click();
  await page.getByRole('navigation', { name: 'Vistas de Emergencias' }).getByRole('link', { name: 'Máquinas' }).click();
  await nav.getByRole('link', { name: 'Informes' }).click();
  await page.getByRole('navigation', { name: 'Vistas de Informes' }).getByRole('link', { name: 'Plantillas' }).click();
  await expect(page.getByRole('group', { name: 'Sección' })).toBeVisible();
  await nav.getByRole('link', { name: 'Emergencias' }).click();
  await expect(page).toHaveURL(/estadisticas\/maquinas$/);
  await nav.getByRole('link', { name: 'Informes' }).click();
  await expect(page.getByRole('heading', { name: 'Informes en PDF' })).toBeVisible();
  // Vistas que se juntaron.
  const categoria = page.getByLabel('Categoría', { exact: true });
  for (const [v, c] of [['canjes', 'Canjes'], ['aspirantes', 'Aspirantes'], ['top', 'Todas'], ['asistencia', 'Todas'], ['persona', 'Todas']]) {
    await ir(page, `admin/estadisticas/${v}`);
    await expect(page).toHaveURL(/estadisticas\/personas$/);
    await expect(categoria.locator('option:checked')).toHaveText(c);
  }
  await ir(page, 'admin/estadisticas/horas');
  await expect(page).toHaveURL(/estadisticas\/resumen$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  expect(errores).toEqual([]);
});

test('Estadísticas · Personas: una sola lista por asistencia, horas o guardias, con el detalle de canjes y aspirantes', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/personas');
  await verTodo(page);
  const tabla = page.getByRole('table').first(), primera = tabla.locator('tbody tr').first(), mostrar = page.getByRole('group', { name: 'Mostrar' });
  for (const [b, col] of [['Guardias', 'Guardias'], ['Asistencia', 'Partes'], ['Horas', 'Horas hombre']]) {
    await mostrar.getByRole('button', { name: b }).click();
    await expect(tabla.getByRole('columnheader', { name: col, exact: true })).toHaveAttribute('aria-sort', 'descending');
    await expect(primera.locator('td').first()).toHaveText('1');
  }
  // El detalle de un grupo aparece debajo de la lista solo al filtrar por él.
  await expect(page.getByRole('heading', { name: 'Detalle de canjes' })).toHaveCount(0);
  await page.getByLabel('Categoría', { exact: true }).selectOption({ label: 'Canjes' });
  await expect(page.getByRole('heading', { name: 'Detalle de canjes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Actos a los que asisten' })).toBeVisible();
  await page.getByText('Primera y última asistencia').click();
  await expect(page.getByRole('table')).toHaveCount(2);
  await page.getByLabel('Categoría', { exact: true }).selectOption({ label: 'Todas' });
  await page.getByText('Por categoría y en el tiempo').click();
  await expect(page.getByRole('rowheader', { name: 'Honorarios' })).toBeVisible();
  // Buscar y abrir la ficha.
  await page.getByPlaceholder('Buscar por nombre o clave').fill('226');
  await page.getByRole('link', { name: /Andrade Gallardo/ }).click();
  await expect(page).toHaveURL(/\/admin\/estadisticas\/persona\/226$/);
  await expect(page.getByRole('navigation', { name: 'Secciones de estadísticas' }).getByRole('link', { name: 'Personas' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Horas por mes' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  expect(errores).toEqual([]);
});

test('Estadísticas · Personas: con guardias pero sin partes en el período, la lista funciona', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.route('**/rpc/pd_admin_stats_datos', async (r) => { const resp = await r.fetch(), d = await resp.json(); d.partes = []; await r.fulfill({ response: resp, json: d }); });
  await ingresar(page);
  for (const v of ['personas', 'canjes']) {
    await ir(page, `admin/estadisticas/${v}`);
    await page.getByRole('group', { name: 'Mostrar' }).getByRole('button', { name: 'Guardias' }).click();
    await expect(page.getByRole('table').first().locator('tbody tr').first().locator('td').first()).toHaveText('1');
  }
  expect(errores).toEqual([]);
});

test('Estadísticas · Resumen: horas hombre al llamado y en cuartel', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/resumen');
  await verTodo(page);
  await expect(page.getByText('4.020 h', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Horas cubriendo cuartel')).toBeVisible();
  await page.getByRole('button', { name: 'Horas hombre', exact: true }).click();
  // El gráfico tiene su alternativa en tabla.
  await page.getByRole('button', { name: 'Ver tabla' }).click();
  await expect(page.getByRole('columnheader', { name: /Cubriendo cuartel/ })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Estadísticas · Horas hombre: los partes sin duración no suman y se puede ver cuáles son', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.route('**/rpc/pd_admin_stats_datos', async (r) => {
    const resp = await r.fetch(); const d = await resp.json();
    d.partes.filter((p: { p: unknown }) => !p.p).slice(0, 3).forEach((p: { ht: string | null }) => { p.ht = null; });
    await r.fulfill({ response: resp, json: d });
  });
  await ingresar(page);
  await ir(page, 'admin/estadisticas/resumen');
  await verTodo(page);
  await page.getByRole('button', { name: '3 partes sin duración' }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText(/Sin hora de término/)).toHaveCount(3);
  await expect(hoja.getByText('Corregir')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.getByText('4.020 h', { exact: true })).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Estadísticas: el 1 de enero el año nuevo está vacío y se ofrece ver el anterior o todo', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.addInitScript(() => localStorage.setItem('pz-reloj-mock', '2027-01-01T12:00:00-03:00'));
  await ingresar(page);
  for (const v of ['resumen', 'llamados', 'actos', 'maquinas', 'horarios', 'personas']) {
    await ir(page, `admin/estadisticas/${v}`);
    await expect(page.getByRole('heading', { name: /^(Aún no hay (partes|registros) en 2027|No hay partes en este período)$/ })).toBeVisible();
  }
  await ir(page, 'admin/estadisticas/guardias');
  await expect(page.getByRole('heading', { name: 'Aún no hay guardias en 2027' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Año 2027' }).or(page.getByRole('button', { name: /Período: Año 2027/ })).first()).toBeVisible();
  await page.getByRole('button', { name: 'Ver 2026' }).click();
  await expect(page.getByText(/^Del 01-01-2026 al .*239 guardias$/)).toBeVisible();
  await expect(page.getByText('Guardias registradas', { exact: true })).toBeVisible();
  await verTodo(page);
  expect(errores).toEqual([]);
});

test('Estadísticas: un filtro que deja sin partes se puede quitar sin perder el período', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'admin/estadisticas/actos');
  await page.getByRole('button', { name: 'Filtros' }).click();
  await page.getByLabel('Partes', { exact: true }).selectOption('pruebas');
  await page.getByLabel('Máquina', { exact: true }).selectOption('H-2');
  await page.getByLabel('Origen de datos').selectOption('excel');
  await page.getByRole('button', { name: 'Ver resultados' }).click();
  await expect(page.getByRole('button', { name: 'Filtros (3)' })).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await expect(page.getByRole('button', { name: 'Filtros', exact: true })).toBeVisible();
  await expect(page.getByText(/^Del 01-01-2026 al 27-11-2026 · 231 partes/)).toBeVisible();
});

test('Ficha de una persona: es la misma en Estadísticas y en Personal, cada una con su retorno', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  const total = page.getByText(/^\d+ h$/).first(), celular = info.project.name === 'celular';
  /** Sección abierta: en computador la pestaña activa; en celular el título. */
  const enSeccion = async (n: string) => { if (celular) await expect(page.getByRole('heading', { name: n, level: 1 })).toBeVisible(); else await expect(page.getByRole('navigation', { name: 'Secciones del panel' }).getByRole('link', { name: n })).toHaveAttribute('aria-current', 'page'); };
  await ir(page, 'admin/estadisticas/persona/226');
  await expect(page.getByRole('heading', { name: 'Felipe Andrade Gallardo' })).toBeVisible();
  const horas = await total.innerText();
  await enSeccion('Estadísticas');
  await expect(page.getByRole('link', { name: 'Ficha en Personal' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Registros' }).click();
  await expect(page.getByRole('heading', { name: 'Partes que reportó' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Guardias que creó' })).toBeVisible();
  await page.getByRole('button', { name: 'Cambiar persona' }).click();
  await expect(page).toHaveURL(/\/admin\/estadisticas\/personas$/);

  await ir(page, 'admin/personal/226');
  await expect(page.getByRole('heading', { name: 'Felipe Andrade Gallardo' })).toBeVisible();
  await expect(total).toHaveText(horas);
  await enSeccion('Personal');
  await expect(page.getByRole('button', { name: 'Cambiar persona' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeEnabled();
  // El PDF ofrece las horas hombre y se genera con el período elegido.
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  await expect(page.getByRole('checkbox', { name: /^Horas hombre/ })).toBeChecked();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Generar y descargar' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Ficha_.*_2026-01-01_a_2026-11-27\.pdf$/);
  await page.getByRole('link', { name: 'Personal', exact: true }).last().click();
  await expect(page).toHaveURL(/\/admin\/personal$/);
  expect(errores).toEqual([]);
});

test('Ficha de una persona: sin ser Administrador de sistema no aparece «Editar», y si el servidor no autoriza se explica', async ({ page }) => {
  let listados = 0;
  await page.route('**/rpc/obtener_datos_iniciales', async (r) => { const x = await r.fetch(), d = await x.json(); d.sesion.permisos = 'Voluntario'; await r.fulfill({ response: x, json: d }); });
  await page.route('**/rpc/pd_admin_menus_de', (r) => r.fulfill({ json: { admin: false, menus: ['estadisticas'], permisos: [] } }));
  page.on('request', (q) => { if (/listar_usuarios|pd_admin_menus_usuarios/.test(q.url())) listados++; });
  await ingresar(page);
  await ir(page, 'admin/estadisticas/persona/226');
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('link', { name: 'Personal', exact: true })).toHaveCount(await page.getByRole('navigation', { name: 'Secciones del panel' }).getByRole('link', { name: 'Personal' }).count());
  expect(listados).toBe(0);
  // Respuesta de hoy del servidor a quien no tiene el menú «Estadísticas».
  await page.route('**/rpc/pd_admin_stats_datos', (r) => r.fulfill({ status: 400, json: { code: 'P0001', message: 'No autorizado', details: null, hint: null } }));
  await page.reload();
  await ir(page, 'admin/personal/226');
  await expect(page.getByText('No se pudo cargar la ficha')).toBeVisible();
  await expect(page.getByText(/No autorizado/)).toBeVisible();
});

test('Guardia: inasistencia justificada con motivo y atraso en minutos; se ven en Estadísticas', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna');
  await expect(page.getByText(/Estás editando una guardia existente/)).toBeVisible();
  // Dos integrantes que no son jefe ni conductor: una inasistencia justificada con motivo y un atraso de 25 minutos.
  const filas = page.getByRole('region', { name: 'Resto de integrantes' }).locator('[data-integrante]');
  const falta = filas.nth(0), tarde = filas.nth(1);
  await falta.getByRole('button').first().click();
  await falta.getByRole('button', { name: 'No asistió' }).click();
  await falta.locator('label', { hasText: /^Justificado$/ }).click();
  await falta.getByLabel(/Motivo de la inasistencia/).fill('Trabajo');
  await expect(falta.getByText('Inasistencia justificada (Trabajo)')).toBeVisible();
  await tarde.getByRole('button').first().click();
  await tarde.getByRole('button', { name: 'Presente', exact: true }).click();
  await tarde.locator('label', { hasText: 'Llegó atrasado' }).click();
  const pedido = page.waitForRequest((r) => r.url().includes('/rpc/pd_guardar_guardia'));
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  await expect(page.getByRole('alert').or(page.getByRole('status')).filter({ hasText: /minutos de atraso/ }).first()).toBeVisible();
  await page.getByLabel(/Minutos de atraso/).first().fill('25');
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  const datos = JSON.parse((await pedido).postData() || '{}').p_datos;
  const obs = datos.integrantes.map((i: { observacion: string; deTurno: boolean }) => [i.deTurno, i.observacion]);
  expect(obs).toContainEqual([false, 'Justificado – Trabajo']);
  expect(obs).toContainEqual([true, 'Atraso 25 min']);
  // Estadísticas: atrasos y nuevas etiquetas.
  await ir(page, 'admin/estadisticas/guardias');
  await expect(page.getByText('Inasistencias injustificadas').first()).toBeVisible();
  // Una sola tabla de personas: se ordena por cualquier dato (en celular, se elige cuál mostrar).
  const tabla = page.getByRole('region', { name: 'Por persona' });
  const dato = tabla.getByLabel('Mostrar');
  if (await dato.isVisible()) await dato.selectOption({ label: 'Min. de atraso' });
  else await tabla.getByRole('button', { name: 'Min. de atraso' }).click();
  await expect(tabla.locator('tbody tr').first().locator('td').first()).toHaveText('1');
  await expect(tabla.locator('tbody tr').first()).toContainText(/[1-9]\d*/);
  expect(errores).toEqual([]);
});

test('Invitaciones: el administrador genera una y la persona crea su propia contraseña', async ({ page, context }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/personal');
  await page.getByRole('button', { name: 'Invitar a Camila Rosas Bórquez' }).or(page.getByRole('button', { name: 'Invitaciones' })).first().click();
  const hoja = page.getByRole('dialog', { name: 'Invitaciones personales' });
  await hoja.getByRole('button', { name: 'Todos', exact: true }).click();
  await hoja.getByRole('searchbox').fill('Camila');
  const casilla = hoja.getByRole('checkbox', { name: /Camila Rosas/ });
  if ((await casilla.getAttribute('aria-checked')) !== 'true') await casilla.click();
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes('/rpc/pd_admin_crear_invitaciones')), hoja.getByRole('button', { name: /Generar 1 invitación/ }).click()]);
  const codigo: string = (await resp.json())[0].codigo;
  await expect(hoja.getByText('Los enlaces solo se ven ahora')).toBeVisible();
  await hoja.getByRole('button', { name: 'Ver QR' }).click();
  await expect(hoja.getByRole('img', { name: /Código QR de la invitación de Camila/ })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent('download'), hoja.getByRole('button', { name: 'PDF para imprimir' }).click()]);
  expect(pdf.suggestedFilename()).toBe('Invitaciones_Portal_Zweite.pdf');
  // La persona abre su enlace en otro navegador (sin sesión).
  const otra = await context.browser()!.newPage();
  await otra.goto(new URL('./#/activar/' + codigo, page.url()).toString());
  await expect(otra.getByText('Camila Rosas Bórquez')).toBeVisible();
  await otra.getByLabel('Contraseña nueva').fill('CamilaRosas2026');
  await otra.getByLabel('Repite la contraseña').fill('CamilaRosas2026');
  await otra.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect(otra.getByText('Sin tu nombre y apellido')).toHaveClass(/text-peligro/);
  await otra.getByLabel('Contraseña nueva').fill('Faro-Calbuco#58');
  await otra.getByLabel('Repite la contraseña').fill('Faro-Calbuco#58');
  await otra.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect(otra.getByRole('heading', { name: /Hola,/ })).toBeVisible();
  // El mismo enlace ya no sirve.
  await otra.goto(new URL('./#/activar/' + codigo, page.url()).toString());
  await expect(otra.getByText('Esta invitación no sirve')).toBeVisible();
  await otra.close();
  expect(errores).toEqual([]);
});

test('Resumen anual: historia en Mi perfil, cada lámina se comparte como imagen y el admin ve el de otros', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarConsola(page);
  // Cada lámina también existe en una copia oculta (la que se convierte en imagen): se mira la primera.
  await ingresar(page);
  await ir(page, 'perfil');
  await page.getByRole('button', { name: 'Ver mi año' }).click();
  await expect(page.getByText('Segunda Compañía · Germania').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pausar' }).click();
  await page.getByRole('button', { name: 'Lámina siguiente' }).click();
  await expect(page.getByText('Saliste a').first()).toBeVisible();
  // Compartir: sin menú del sistema (navegador de pruebas) descarga la imagen.
  const [img] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Compartir' }).click()]);
  expect(img.suggestedFilename()).toBe('segunda-2026-225-emergencias.png');
  await expect(page.getByRole('status').filter({ hasText: 'Imagen descargada' })).toBeVisible();
  for (let i = 0; i < 12; i++) {
    if (await page.getByRole('button', { name: 'Ver de nuevo' }).isVisible()) break;
    await page.getByRole('button', { name: 'Lámina siguiente' }).click();
  }
  await expect(page.getByText(/Gracias por este año de servicio, Matías/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Más llamados con' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dupla del año' }).first()).toBeVisible();
  // Descargar animación: arma el video de toda la historia y lo descarga con un toque nuevo.
  await page.getByRole('button', { name: 'Descargar animación' }).click();
  await expect(page.getByRole('heading', { name: 'Video listo' })).toBeVisible({ timeout: 180_000 });
  const [vid] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar o compartir' }).click()]);
  expect(vid.suggestedFilename()).toMatch(/^segunda-2026-225\.(mp4|webm)$/);
  await page.getByRole('dialog', { name: 'Video listo' }).getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: 'Cerrar' }).click();
  // Vista de administrador: el de otra persona.
  await page.getByLabel('Como administrador, puedes ver el de cualquier voluntario:').selectOption('226');
  await page.getByRole('button', { name: 'Ver', exact: true }).click();
  await expect(page.getByText(/Felipe Andrade Gallardo · Clave 226/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Ver mi año' })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Resumen de la compañía: tarjeta en Inicio en diciembre para la oficialidad y video de la historia', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarConsola(page);
  await page.addInitScript(() => localStorage.setItem('pz-reloj-mock', '2026-12-03T12:00:00-03:00'));
  await ingresar(page);
  await expect(page.getByText('La Segunda en 2026')).toBeVisible();
  await page.getByRole('button', { name: 'Ver el año' }).click();
  await expect(page.getByRole('img', { name: /La Segunda en 2026: \d+ emergencias/ })).toBeVisible();
  for (let i = 0; i < 12; i++) {
    if (await page.getByRole('button', { name: 'Descargar animación' }).isVisible()) break;
    await page.getByRole('button', { name: 'Lámina siguiente' }).click();
  }
  await expect(page.getByRole('button', { name: 'Ver de nuevo' })).toBeVisible();
  await page.getByRole('button', { name: 'Descargar animación' }).click();
  await expect(page.getByRole('heading', { name: 'Video listo' })).toBeVisible({ timeout: 180_000 });
  const [vid] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar o compartir' }).click()]);
  expect(vid.suggestedFilename()).toMatch(/^segunda-2026-compania\.(mp4|webm)$/);
  expect(errores).toEqual([]);
});

test('Estadísticas · Horarios: horas de salida más comunes', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/estadisticas/horarios');
  await expect(page.getByText('Hora más común').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Horarios más comunes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hora × día de la semana' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Horarios' })).toHaveAttribute('aria-current', 'page');
  const [ancho, vista] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(ancho).toBeLessThanOrEqual(vista);
  expect(errores).toEqual([]);
});

test('Calendario de guardias: vistas, filtros, detalle y edición que mueve la guardia', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/guardias');
  const mes = page.getByRole('region', { name: 'Calendario de guardias' });
  await expect(mes.getByRole('heading', { name: 'Noviembre 2026' })).toBeVisible();
  await expect(mes.getByRole('button', { name: /^Guardia nocturna del / }).first()).toBeVisible();
  // Semana y lista. Los filtros parten cerrados.
  await mes.getByRole('button', { name: 'Semana', exact: true }).click();
  await expect(mes.getByText('Jefe de guardia').first()).toBeVisible();
  await page.getByRole('navigation', { name: 'Vistas de Guardias' }).getByRole('link', { name: 'Lista' }).click();
  const cal = page.getByRole('region', { name: 'Lista de guardias' });
  await expect(cal.getByLabel('Jefe de guardia', { exact: true })).toHaveCount(0);
  await cal.getByRole('button', { name: 'Filtros', exact: true }).click();
  await cal.getByRole('button', { name: 'Diurna', exact: true }).click();
  await expect(cal.getByRole('button', { name: /^Guardia nocturna del / })).toHaveCount(0);
  await expect(cal.getByRole('button', { name: 'Filtros (1)' })).toBeVisible();
  await cal.getByRole('button', { name: 'Todas', exact: true }).click();
  // Abrir una guardia nocturna, editarla (el aviso de mover aparece al cambiar el tipo) y guardar.
  // No se mueve de verdad y cada proyecto edita una guardia distinta: el backend simulado es compartido.
  const noches = cal.getByRole('button', { name: /^Guardia nocturna del / });
  await (info.project.name === 'celular' ? noches.first() : noches.last()).click();
  const panel = page.getByRole('dialog', { name: /^Guardia nocturna · / });
  await expect(panel.getByText(/Integrantes ·/).first()).toBeVisible();
  await panel.getByRole('button', { name: 'Editar guardia' }).click();
  await panel.getByRole('button', { name: 'Diurna', exact: true }).click();
  await expect(panel.getByText('Se moverá la guardia')).toBeVisible();
  await panel.getByRole('button', { name: 'Nocturna', exact: true }).click();
  await expect(panel.getByText('Se moverá la guardia')).toHaveCount(0);
  const pedido = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_editar_guardia'));
  await panel.getByRole('button', { name: 'Guardar cambios' }).click();
  const cuerpo = (await pedido).postDataJSON();
  expect(cuerpo.p_datos).toMatchObject({ tipo: 'Nocturna' });
  expect(typeof cuerpo.p_id).toBe('number');
  await expect(panel.getByRole('button', { name: 'Editar guardia' })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Calendario: turno semanal visible (oficial y responsable), ficha del grupo y alta/baja de turnos', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/guardias');
  const cal = page.getByRole('region', { name: 'Calendario de guardias' });
  await cal.getByRole('button', { name: 'Mes', exact: true }).click();
  await expect(cal.getByRole('heading', { name: 'Noviembre 2026' })).toBeVisible();
  // Las semanas parten el domingo y cada una muestra su turno sin hacer clic.
  await expect(cal.getByText('Dom', { exact: true }).first()).toBeVisible();
  const banda = cal.getByRole('button', { name: 'Turno del 22-11 al 28-11: oficial 201, responsable Felipe Andrade. Ver grupo completo' });
  await expect(banda).toBeVisible();
  await expect(banda.getByText('Felipe Andrade')).toBeVisible();
  // Ficha con el grupo completo.
  await banda.click();
  const hoja = page.getByRole('dialog', { name: 'Turno del 22-11 al 28-11' });
  await expect(hoja.getByRole('region', { name: 'Integrantes' }).getByText('Camila Rosas')).toBeVisible();
  await expect(hoja.getByText('Viernes')).toBeVisible();
  // Alta de un turno nuevo (semana siguiente a la última cargada) y baja para dejar el backend simulado igual.
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await cal.getByRole('button', { name: 'Más acciones' }).click();
  await page.getByRole('menuitem', { name: 'Todos los turnos' }).click();
  const lista = page.getByRole('region', { name: 'Turnos de la semana' });
  await expect(lista.getByRole('button', { name: /^Turno del 27-12 al 02-01: sin oficial/ })).toBeVisible();
  await lista.getByRole('button', { name: 'Turno de la semana', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nuevo turno semanal' });
  await form.getByLabel('Oficial de turno').selectOption('202');
  await form.getByLabel('Responsable').fill('Prueba Turno');
  await form.getByRole('textbox', { name: 'Integrante 1' }).fill('Ana Prueba');
  const alta = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_guardar_turno'));
  await form.getByRole('button', { name: 'Guardar turno' }).click();
  const cuerpo = (await alta).postDataJSON();
  expect(cuerpo.p_datos).toMatchObject({ oficial: '202', responsable: 'Prueba Turno', integrantes: ['Ana Prueba'] });
  expect(cuerpo.p_datos.desde < cuerpo.p_datos.hasta).toBe(true);
  const ficha = page.getByRole('dialog', { name: /^Turno del / });
  await expect(ficha.getByText('Ana Prueba')).toBeVisible();
  await ficha.getByRole('button', { name: 'Editar turno' }).click();
  const baja = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_eliminar_turno'));
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar turno' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await baja;
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Calendario: turnos por día (fin de semana y especiales) visibles en el día, ficha y alta/baja', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/guardias');
  const cal = page.getByRole('region', { name: 'Calendario de guardias' });
  await cal.getByRole('button', { name: 'Mes', exact: true }).click();
  await expect(cal.getByRole('heading', { name: 'Noviembre 2026' })).toBeVisible();
  // Diurno de fin de semana: se ve en el día sin hacer clic; al tocarlo, los voluntarios.
  const finde = cal.getByRole('button', { name: /^Turno fin de semana, diurna del .*Ver integrantes$/ }).first();
  await expect(finde).toBeVisible();
  await finde.click();
  const ficha = page.getByRole('dialog', { name: 'Turno fin de semana' });
  await expect(ficha.getByText('Ingreso 12:00 hasta 20:00 hrs')).toBeVisible();
  await expect(ficha.getByRole('region', { name: 'Voluntarios' }).getByRole('listitem')).toHaveCount(3);
  await ficha.getByRole('button', { name: 'Cerrar' }).click();
  // Turnos especiales de fin de año: el oficial a cargo (o el conductor) se ve sin hacer clic.
  await cal.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(cal.getByRole('button', { name: /^Turno especial fin de año, nocturna del .*conductor/ }).first()).toBeVisible();
  await cal.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(cal.getByRole('button', { name: /^Turno especial fin de año, diurna del .*a cargo Ignacio Grob/ })).toBeVisible();
  // Alta y baja (cada proyecto usa un tipo distinto: el backend simulado es compartido).
  const tipo = info.project.name === 'celular' ? 'Diurno' : 'Nocturno';
  await cal.getByRole('button', { name: 'Asignar turno' }).click();
  await page.getByRole('menuitem', { name: 'Turno de un día' }).click();
  const form = page.getByRole('dialog', { name: 'Nuevo turno por día' });
  await form.getByRole('button', { name: tipo, exact: true }).click();
  await form.getByLabel('Nombre del turno').fill('Turno prueba');
  await form.getByLabel('Oficial a cargo').fill('Oficial Prueba');
  await form.getByRole('textbox', { name: 'Voluntario 1' }).fill('Ana Prueba');
  const alta = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_guardar_turno_dia'));
  await form.getByRole('button', { name: 'Guardar turno' }).click();
  expect((await alta).postDataJSON().p_datos).toMatchObject({ titulo: 'Turno prueba', a_cargo: 'Oficial Prueba', integrantes: ['Ana Prueba'], tipo: tipo === 'Diurno' ? 'Diurna' : 'Nocturna' });
  const nueva = page.getByRole('dialog', { name: 'Turno prueba' });
  await expect(nueva.getByText('Oficial Prueba')).toBeVisible();
  await nueva.getByRole('button', { name: 'Editar turno' }).click();
  const baja = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_eliminar_turno_dia'));
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar turno' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await baja;
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Calendario: descarga una imagen PNG de la vista actual (mes, semana y lista)', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/guardias');
  const mes = page.getByRole('region', { name: 'Calendario de guardias' });
  for (const [vista, nombre] of [['Mes', /^calendario-guardias-mes-2026-11\.png$/], ['Semana', /^calendario-guardias-semana-2026-11-22\.png$/], ['Lista', /^calendario-guardias-lista-2026-11-01_2026-11-30\.png$/]] as const) {
    if (vista === 'Lista') await ir(page, 'admin/guardias/lista'); else await mes.getByRole('button', { name: vista, exact: true }).click();
    const cal = vista === 'Lista' ? page.getByRole('region', { name: 'Lista de guardias' }) : mes;
    await cal.getByRole('button', { name: 'Hoy' }).click();
    await cal.getByRole('button', { name: 'Más acciones' }).click();
    const descarga = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Descargar imagen' }).click();
    const d = await descarga;
    expect(d.suggestedFilename()).toMatch(nombre);
    const ruta = await d.path();
    const fs = await import('node:fs');
    const png = fs.readFileSync(ruta);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBeGreaterThan(1000); // ancho ≥ 1000 px (incluye lo que queda fuera al desplazar)
  }
  await expect(page.getByText('Imagen descargada.').first()).toBeVisible();
  expect(errores).toEqual([]);
});

// Sin la copia local: así la falla del archivo la decide la prueba y no lo que ya esté guardado.
test.describe('Archivo de una versión anterior', () => {
  test.use({ serviceWorkers: 'block' });
  test('Si una sección no carga porque se publicó una versión nueva, la página se recarga sola (sin pantalla en blanco)', async ({ page }) => {
    await ingresar(page);
    // Simula el archivo del calendario de una versión anterior que ya no existe en el servidor (solo la primera vez).
    let bloqueado = 0;
    await page.route(/\/assets\/Calendario-[^/]+\.js$/, (r) => (bloqueado++ === 0 ? r.fulfill({ status: 404, body: 'no existe' }) : r.continue()));
    const recarga = page.waitForEvent('load');
    await ir(page, 'admin/guardias');
    await recarga;
    await expect(page.getByRole('region', { name: 'Calendario de guardias' })).toBeVisible();
    expect(bloqueado).toBeGreaterThanOrEqual(2);
  });
});

// Con la copia local activa, a veces responde ella y no la respuesta simulada.
test.describe('Error al dibujar', () => {
  test.use({ serviceWorkers: 'block' });
  test('Un error al dibujar una pantalla muestra «Recargar» en vez de dejarla en blanco', async ({ page }) => {
    await ingresar(page);
    // Respuesta con forma inválida: la pantalla de calendario falla al dibujarse.
    await page.route(/\/rpc\/pd_admin_turnos_dia$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[{"id":1,"fecha":"2026-11-02","tipo":"Diurna","titulo":"X","integrantes":null}]' }));
    await ir(page, 'admin/guardias');
    const aviso = page.getByRole('alert').filter({ hasText: 'Algo falló al abrir esta pantalla' });
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Recargar' })).toBeVisible();
    // El menú sigue disponible y al cambiar de sección se recupera.
    await page.unroute(/\/rpc\/pd_admin_turnos_dia$/);
    await ir(page, 'perfil');
    await expect(aviso).toHaveCount(0);
  });
});

test('Conductor rentado: marca en Personal, se elige como conductor (no en asistencia) y las estadísticas permiten mostrarlo', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  // Personal: sin lista, con la marca «Conductor rentado».
  await ir(page, 'admin/personal');
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('Óscar');
  await expect(page.getByText('Conductor rentado').first()).toBeVisible();
  await page.getByRole('button', { name: 'Editar a Óscar Vidal Muñoz' }).or(page.getByRole('button', { name: /^Óscar Vidal Muñoz Clave 262/ })).first().click();
  await expect(page.getByRole('switch', { name: 'Conductor rentado' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Aparece en las listas' })).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  // Emergencia: está entre los conductores, pero no en la asistencia.
  await ir(page, 'emergencia?s=material');
  await page.getByRole('button', { name: /^B-2/ }).click();
  await page.getByRole('searchbox', { name: 'Conductor de B-2' }).fill('Óscar');
  await expect(page.getByRole('button', { name: /Óscar Vidal Muñoz/ })).toBeVisible();
  await ir(page, 'emergencia?s=asistencia');
  await expect(page.getByRole('checkbox', { name: /Andrés Bittner Saldivia/ })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Óscar Vidal Muñoz/ })).toHaveCount(0);
  // Estadísticas · Máquinas: «Salidas por conductor» lo oculta por defecto y se puede mostrar desde Filtros.
  await ir(page, 'admin/estadisticas/maquinas');
  await expect(page.getByRole('heading', { name: 'Salidas por conductor' })).toBeVisible();
  await expect(page.getByText(/salida\(s\) del conductor rentado no se muestran/)).toBeVisible();
  await expect(page.getByText('Óscar Vidal Muñoz (rentado)')).toHaveCount(0);
  const filtro = page.getByLabel('Conductor rentado');
  if (!(await filtro.isVisible())) await page.getByRole('button', { name: /Filtros/ }).first().click();
  await filtro.selectOption('si');
  const ver = page.getByRole('button', { name: 'Ver resultados' });
  if (await ver.isVisible()) await ver.click();
  await expect(page.getByText('Óscar Vidal Muñoz (rentado)').first()).toBeVisible();
  await expect(page.getByText(/salida\(s\) del conductor rentado no se muestran/)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Claves radiales: cargos con período, mando con la clave del cargo y unión en estadísticas', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  // El mock comparte su estado entre proyectos: una clave nueva distinta en cada uno.
  const nueva = info.project.name === 'celular' ? '207' : '203', titulo = `Teniente 3° (${nueva})`;
  await ingresar(page);
  await ir(page, 'admin/cargos');
  const capitan = page.locator('[data-cargo="42"]');
  await expect(capitan.getByRole('heading', { name: 'Capitán' })).toBeVisible();
  await expect(capitan.getByText('Hoy: Matías Schwerter Paredes (225)')).toBeVisible();
  // Sin desborde horizontal en celular: el botón de eliminar queda dentro de la pantalla.
  const caja = (await capitan.getByRole('button', { name: 'Eliminar el cargo Capitán' }).boundingBox())!;
  expect(caja.x + caja.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  // Nuevo cargo y su titular.
  await page.getByRole('button', { name: 'Nuevo cargo' }).click();
  await page.getByLabel('Clave radial').fill(nueva);
  await page.getByLabel('Nombre del cargo').fill('Teniente 3°');
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  const t3 = page.locator(`[data-cargo="${nueva}"]`);
  await expect(t3.getByText('Sin titular vigente')).toBeVisible();
  await t3.getByRole('button', { name: 'Asignar persona' }).click();
  const hoja = page.getByRole('dialog', { name: titulo });
  await hoja.getByRole('searchbox', { name: 'Persona' }).fill('Camila');
  await hoja.getByRole('button', { name: /Camila Rosas Bórquez/ }).click();
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(t3.getByText(/^Hoy: Camila Rosas Bórquez/)).toBeVisible();
  // Categorías: parte como operativo y se pasa a administrativo.
  const operativos = page.getByRole('region', { name: 'Operativos' }), administrativos = page.getByRole('region', { name: 'Administrativos' });
  await expect(operativos.locator(`[data-cargo="${nueva}"]`)).toBeVisible();
  await t3.getByRole('button', { name: 'Editar el cargo Teniente 3°' }).click();
  await page.getByLabel('Categoría').selectOption('administrativo');
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  await expect(administrativos.locator(`[data-cargo="${nueva}"]`)).toBeVisible();
  await expect(operativos.locator('[data-cargo="42"]')).toBeVisible();
  // Una clave de voluntario no puede ser clave de cargo.
  await page.getByRole('button', { name: 'Nuevo cargo' }).click();
  await page.getByLabel('Clave radial').fill('225');
  await page.getByLabel('Nombre del cargo').fill('Director');
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(/ya es la clave de voluntario/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  // En el parte, el mando se elige por la clave del cargo.
  await ir(page, 'emergencia?s=cuando');
  await page.getByRole('searchbox', { name: 'Mando de Compañía (OBAC)' }).fill('42');
  await page.getByRole('button', { name: /Capitán · Matías Schwerter Paredes/ }).click();
  await ir(page, 'emergencia?s=revisar');
  await expect(page.getByText('Capitán · Matías Schwerter Paredes (42)')).toBeVisible();
  // Estadísticas: la clave 42 no aparece como conductor aparte.
  await ir(page, 'admin/estadisticas/maquinas');
  await expect(page.getByRole('heading', { name: 'Salidas por conductor' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '42', exact: true })).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Claves radiales: el próximo período se deja preparado y rige solo desde las 00:00 de Chile', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/cargos');
  await page.getByRole('button', { name: /(Preparar|Editar) próximo período/ }).click();
  const hoja = page.getByRole('dialog', { name: 'Próximo período' });
  await expect(hoja.getByLabel('Desde')).toHaveValue('01-01-2027');
  await expect(hoja.getByLabel('Hasta')).toHaveValue('31-12-2028');
  await hoja.getByLabel('Próximo período de Teniente 4°').selectOption('mantiene');
  await hoja.getByLabel('Próximo período de Capitán').selectOption('cambia');
  // El mock se comparte entre proyectos: el otro puede haberlo dejado preparado ya con la misma persona.
  const buscar = hoja.getByRole('searchbox', { name: 'Asume como Capitán' });
  if (await buscar.isVisible()) {
    await hoja.getByRole('button', { name: 'Guardar período' }).click();
    await expect(page.getByText('Elige quién asume como Capitán.')).toBeVisible();
    await buscar.fill('Andrés Bittner');
    await hoja.getByRole('button', { name: /Andrés Bittner Saldivia/ }).click();
  }
  await expect(hoja.getByText(/\d se mantienen? · 1 cambia/)).toBeVisible();
  await hoja.getByRole('button', { name: 'Guardar período' }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page.getByText('Próximo período preparado:')).toBeVisible();
  await expect(page.locator('[data-cargo="42"]').getByText('Hoy: Matías Schwerter Paredes (225)')).toBeVisible();
  const linea = page.locator('[data-linea="42"]');
  await expect(linea.getByText(/^Próximo: Andrés Bittner Saldivia \(244\), desde 01-01-2027 hasta 31-12-2028/)).toBeAttached();
  // «Oficial» viene con el cargo: se ve en Roles y en la ficha, sin asignarlo a mano.
  await ir(page, 'admin/roles');
  await expect(page.locator('[data-rol="oficial"]').getByText(/por su cargo:.*Felipe Andrade Gallardo/)).toBeVisible();
  await ir(page, 'admin/personal');
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('Felipe Andrade');
  await page.getByRole('button', { name: 'Editar a Felipe Andrade Gallardo' }).or(page.getByRole('button', { name: /^Felipe Andrade Gallardo Clave 226/ })).first().click();
  await expect(page.getByText(/permisos de «Oficial» por ser Teniente 4° \(204\)/)).toBeVisible();
  await page.keyboard.press('Escape');
  // El mismo 42 en el parte: antes de medianoche es el titular saliente; a las 00:00 de Chile, el nuevo.
  const titularEl = async (iso: string) => {
    await page.evaluate((x) => localStorage.setItem('pz-reloj-mock', x), iso);
    await ir(page, 'emergencia?s=cuando'); await page.reload();
    await page.getByRole('searchbox', { name: 'Mando de Compañía (OBAC)' }).fill('42');
  };
  await titularEl('2026-12-31T23:59:00-03:00');
  await expect(page.getByRole('button', { name: /Capitán · Matías Schwerter Paredes/ })).toBeVisible();
  await titularEl('2027-01-01T00:00:00-03:00');
  await expect(page.getByRole('button', { name: /Capitán · Andrés Bittner Saldivia/ })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Guardia: de madrugada propone la nocturna de ayer; horario especial y emergencias conservadas', async ({ page }, info) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await page.evaluate(() => localStorage.setItem('pz-reloj-mock', '2026-11-27T01:30:00-03:00'));
  await ir(page, 'guardia'); await page.reload();
  await expect(page.getByRole('heading', { name: 'Nocturna del 26-11-2026' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'En curso' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Hora de ingreso')).toHaveValue('20:00');
  await expect(page.getByLabel('Hora de egreso')).toHaveValue('07:00');
  // «Atrás» con cambios pregunta y permite seguir editando.
  await page.getByLabel('Hora de egreso').fill('0930');
  await expect(page.getByText(/Horario especial\. Termina el 27-11-2026/)).toBeVisible();
  await page.evaluate(() => window.history.back());
  await expect(page.getByRole('alertdialog', { name: 'La guardia aún no se guarda' })).toBeVisible();
  await page.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(page.getByLabel('Hora de egreso')).toHaveValue('09:30');
  // Un enlace del portal también pregunta.
  if (info.project.name === 'celular') { await page.getByRole('button', { name: 'Cuenta y ajustes' }).click(); await page.getByRole('menuitem', { name: 'Mi perfil' }).click(); }
  else await page.evaluate(() => (document.querySelector('a[href="#/perfil"]') as HTMLElement).click());
  await page.getByRole('alertdialog').getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/#\/perfil$/);
  expect(errores).toEqual([]);
});

test('Guardia: una emergencia ya vinculada fuera del horario se muestra y no se pierde al guardar', async ({ page }) => {
  await ingresar(page);
  await page.route('**/rpc/pd_obtener_guardia', async (r) => {
    const resp = await r.fetch(), g = await resp.json();
    g.emergencias = [...(g.emergencias ?? []), { parte_id: 987654, codigo: '2026-FUERA' }]; g.hora_egreso = '21:00';
    await r.fulfill({ response: resp, json: g });
  });
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna');
  const otra = page.getByRole('checkbox', { name: /2026-FUERA/ });
  await expect(otra).toHaveAttribute('aria-checked', 'true');
  await expect(otra).toContainText('se mantiene si no la desmarcas');
  const pedido = page.waitForRequest((r) => r.url().includes('/rpc/pd_guardar_guardia'));
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  const d = (await pedido).postDataJSON().p_datos;
  expect(d.parteIds).toContain('987654');
  expect(d).toMatchObject({ horaIngreso: null, horaEgreso: '21:00' });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('Personal: editar antes de que carguen los accesos no los borra', async ({ page }) => {
  await ingresar(page);
  let soltar = () => {};
  const espera = new Promise<void>((ok) => { soltar = ok; });
  await page.route('**/rpc/pd_admin_menus_usuarios', async (r) => { await espera; await r.fulfill({ json: { 226: ['estadisticas'] } }); });
  const llamadas: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rpc/pd_admin_set_menus')) llamadas.push(r.postData() ?? ''); });
  await ir(page, 'admin/personal');
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('Felipe Andrade');
  await page.getByRole('button', { name: 'Editar a Felipe Andrade Gallardo' }).or(page.getByRole('button', { name: /^Felipe Andrade Gallardo Clave 226/ })).first().click();
  const hoja = page.getByRole('dialog', { name: 'Editar persona' });
  await expect(hoja.getByText(/Aún no se carga el acceso actual/)).toBeVisible();
  soltar();
  await expect(hoja.getByRole('checkbox', { name: 'Estadísticas' })).toHaveAttribute('aria-checked', 'true');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja).toHaveCount(0);
  expect(llamadas).toEqual([]);
});

test('Atrás con cambios sin guardar pregunta: parte, calendario y preselección', async ({ page }) => {
  await ingresar(page);
  const seguirYDescartar = async (hoja: ReturnType<typeof page.getByRole>, url: RegExp) => {
    await page.evaluate(() => window.history.back());
    await page.getByRole('alertdialog').getByRole('button', { name: 'Seguir editando' }).click();
    await expect(hoja).toBeVisible();
    await page.evaluate(() => window.history.back());
    await page.getByRole('alertdialog').getByRole('button', { name: /Salir sin guardar|Descartar/ }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page).toHaveURL(url);
  };
  await ir(page, 'admin/preselecciones');
  await page.getByRole('button', { name: /Nueva/ }).first().click();
  const pre = page.getByRole('dialog', { name: 'Nueva preselección' });
  await pre.getByLabel('Motivo').fill('Prueba');
  await seguirYDescartar(pre, /admin\/preselecciones/);
  await expect(pre).toHaveCount(0);
  await ir(page, 'admin/guardias');
  const cal = page.getByRole('region', { name: 'Calendario de guardias' });
  await cal.getByRole('button', { name: /^Guardia nocturna del / }).first().click();
  const panel = page.getByRole('dialog', { name: /^Guardia nocturna · / });
  await panel.getByRole('button', { name: 'Editar guardia' }).click();
  await panel.getByLabel('Observaciones generales de la guardia').fill('Cambio');
  await seguirYDescartar(panel, /admin\/guardias/);
  await expect(panel.getByRole('button', { name: 'Editar guardia' })).toBeVisible();
});

test('Claves radiales: un cambio de hoy lleva hora y rige desde ella', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'admin/cargos');
  await page.getByRole('button', { name: /(Preparar|Editar) próximo período/ }).click();
  const hoja = page.getByRole('dialog', { name: 'Próximo período' });
  await hoja.getByLabel('Desde').fill('27-11-2026');
  await hoja.getByLabel('Próximo período de Teniente 4°').selectOption('mantiene');
  await hoja.getByRole('button', { name: 'Guardar período' }).click();
  await expect(page.getByText('Para un cambio de hoy, indica la hora.')).toBeVisible();
  await hoja.getByLabel('Hora de inicio').fill('1500');
  await expect(hoja.getByText(/sigue hasta el 27-11-2026 a las 15:00/)).toBeVisible();
  // No se guarda de verdad: el backend simulado es compartido con las demás pruebas.
  await page.route('**/rpc/pd_admin_periodo_guardar', (r) => r.fulfill({ json: { ok: true } }));
  const pedido = page.waitForRequest((r) => r.url().includes('/rpc/pd_admin_periodo_guardar'));
  await hoja.getByRole('button', { name: 'Guardar período' }).click();
  expect((await pedido).postDataJSON()).toMatchObject({ p_desde: '2026-11-27', p_desde_hora: '15:00' });
  await expect(page.getByText('Cambio guardado: rige desde hoy a las 15:00.')).toBeVisible();
});

test('Guardia: después de guardar, «atrás» vuelve a la página anterior de una vez', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'perfil');
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna');
  await page.getByLabel('Observaciones generales de la guardia').fill('Cambio');
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  await expect(page.getByRole('status').filter({ hasText: /guardada/ })).toBeVisible();
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/#\/perfil$/);
});
