import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

const conAccesos = async (page: Page, menus: string[], permisos: string[] = menus) => {
  await page.route('**/rpc/obtener_datos_iniciales', async (r) => { const x = await r.fetch(), d = await x.json(); d.sesion.permisos = 'Voluntario'; await r.fulfill({ response: x, json: d }); });
  await page.route('**/rpc/pd_admin_menus_de', (r) => r.fulfill({ json: { admin: false, menus, permisos } }));
};

test('Panel: cinco secciones y cada una con sus vistas', async ({ page }, info) => {
  const errores = vigilarConsola(page), celular = info.project.name === 'celular';
  await ingresar(page);
  // Celular: el panel está en la barra de abajo y Perfil pasa al menú de la foto.
  if (celular) {
    const barra = page.getByRole('navigation', { name: 'Principal' });
    await expect(barra.getByRole('link', { name: 'Perfil' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cuenta y ajustes' }).click();
    await page.getByRole('menuitem', { name: 'Mi perfil' }).click();
    await expect(page).toHaveURL(/#\/perfil$/);
    await barra.getByRole('link', { name: 'Panel' }).click();
  } else await page.getByRole('complementary').getByRole('link', { name: 'Panel admin' }).click();
  await expect(page.getByRole('heading', { name: 'Por revisar' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Secciones del panel' });
  await expect(nav.getByRole('link')).toHaveText(celular ? [/^Partes/, /^Guardias/, /^Personal/, /^Estadísticas/, /^Historial de cambios/] : ['Por revisar', 'Partes', 'Guardias', 'Personal', 'Estadísticas']);
  for (const [seccion, vistas] of [['Partes', ['Partes', 'Preselecciones']], ['Guardias', ['Calendario', 'Lista', 'Turnos']], ['Personal', ['Personas', 'Cargos', 'Permisos']]] as const) {
    if (celular) await ir(page, 'admin');
    await nav.getByRole('link', { name: seccion, exact: true }).click();
    const sub = page.getByRole('navigation', { name: `Vistas de ${seccion}` });
    await expect(sub.getByRole('link')).toHaveText([...vistas]);
    for (const v of vistas) { await sub.getByRole('link', { name: v }).click(); await expect(sub.getByRole('link', { name: v })).toHaveAttribute('aria-current', 'page'); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
  await ir(page, 'admin');
  await page.getByRole('link', { name: 'Historial de cambios' }).click();
  await expect(page.getByRole('heading', { name: 'Historial de cambios', level: 2 })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Panel: los enlaces guardados del calendario anterior siguen sirviendo', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'admin/estadisticas/calendario');
  await expect(page.getByRole('region', { name: 'Calendario de guardias' })).toBeVisible();
  await expect(page).toHaveURL(/#\/admin\/guardias$/);
});

test('Por revisar: cada pendiente abre donde se resuelve', async ({ page }, info) => {
  const errores = vigilarConsola(page), celular = info.project.name === 'celular';
  await page.route('**/rpc/pd_admin_turnos', async (r) => { const x = await r.fetch(), d = await x.json(); await r.fulfill({ response: x, json: d.filter((t: { desde: string }) => t.desde !== '2026-11-29') }); });
  await page.route('**/rpc/pd_admin_emergencias', async (r) => { const x = await r.fetch(), d = await x.json(); d.forEach((p: { id: number; hora_termino: string | null }) => { if (p.id === 1251) p.hora_termino = null; }); await r.fulfill({ response: x, json: d }); });
  await ingresar(page);
  await ir(page, 'admin');
  const grupo = async (n: string) => { const g = page.getByRole('region', { name: n }); if (celular) await g.getByRole('button', { name: new RegExp(n) }).click(); return g; };
  await (await grupo('Partes con horas por corregir')).getByRole('link', { name: /Sin hora de término/ }).click();
  await expect(page).toHaveURL(/admin\/emergencias\/1251$/);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).first().click();
  await expect(page.getByRole('heading', { name: 'Por revisar' })).toBeVisible();
  // Una noche sin guardia abre el registro con esa fecha y tipo.
  const noche = (await grupo('Noches sin guardia registrada')).getByRole('link', { name: /Jueves 26 de noviembre/ });
  await expect(noche).toContainText(/Teniente: clave 201, sin titular en esa fechaEncargado: Felipe Andrade/);
  await expect(page.getByRole('region', { name: 'Noches sin guardia registrada' }).getByText(/Teniente: [^(]+ \(20\d\)/).first()).toBeVisible();
  // El titular de hoy no aparece en noches anteriores a que asumiera.
  await expect(page.getByText(/Teniente \d° ·/)).toHaveCount(0);
  await noche.click();
  await expect(page.getByRole('heading', { name: 'Nocturna del 26-11-2026' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anoche' })).toHaveAttribute('aria-pressed', 'true');
  // La semana sin turno abre el formulario ya con sus fechas, una sola vez.
  await ir(page, 'admin');
  await (await grupo('Semanas sin turno asignado')).getByRole('link', { name: /Próxima semana/ }).click();
  const form = page.getByRole('dialog', { name: 'Nuevo turno semanal' });
  await expect(form.getByLabel('Desde (domingo)')).toHaveValue('29-11-2026');
  await expect(form.getByLabel('Hasta (sábado)')).toHaveValue('05-12-2026');
  await form.getByRole('button', { name: 'Cerrar' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Turnos de la semana' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Panel: con un solo acceso se entra directo, con su nombre y sin vistas de más', async ({ page }, info) => {
  await conAccesos(page, ['preselecciones']);
  await ingresar(page);
  await ir(page, 'admin');
  if (info.project.name === 'celular') await page.getByRole('navigation', { name: 'Secciones del panel' }).getByRole('link', { name: 'Preselecciones' }).click();
  await expect(page).toHaveURL(/admin\/preselecciones$/);
  await expect(page.getByRole('heading', { name: 'Preselecciones', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: /^Vistas de/ })).toHaveCount(0);
  await expect(page.getByText('Por revisar')).toHaveCount(0);
  // Lo que no le corresponde avisa y devuelve al inicio del panel.
  await ir(page, 'admin/guardias');
  await expect(page.getByText('No tienes acceso a esta parte del panel.').first()).toBeVisible();
  await expect(page).not.toHaveURL(/guardias/);
});

test('Panel: quien lleva guardias revisa noches y turnos, sin nada de administrador', async ({ page }) => {
  const pedidos: string[] = [];
  page.on('request', (q) => { const m = /rpc\/(pd_admin_emergencias|pd_preselecciones_listar)/.exec(q.url()); if (m) pedidos.push(m[1]); });
  await conAccesos(page, ['guardias']);
  await ingresar(page);
  await ir(page, 'admin');
  await expect(page.getByRole('region', { name: 'Noches sin guardia registrada' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Partes de prueba' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Historial de cambios' })).toHaveCount(0);
  expect(pedidos).toEqual([]);
});

test('Sin acceso al panel, la barra del celular sigue con Perfil', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'La barra inferior es solo del celular');
  await conAccesos(page, []);
  await ingresar(page);
  const barra = page.getByRole('navigation', { name: 'Principal' });
  await expect(barra.getByRole('link', { name: 'Perfil' })).toBeVisible();
  await expect(barra.getByRole('link', { name: 'Panel' })).toHaveCount(0);
});

test('Panel: Ayudante ve Estadísticas junto a Partes y Guardias', async ({ page }) => {
  await conAccesos(page, ['emergencias', 'estadisticas', 'guardias', 'preselecciones'], ['emergencias', 'estadisticas', 'guardias', 'preselecciones', 'preselecciones_todas', 'tarjeta_cia']);
  await ingresar(page);
  await ir(page, 'admin');
  const nav = page.getByRole('navigation', { name: 'Secciones del panel' });
  for (const n of ['Partes', 'Guardias', 'Estadísticas']) await expect(nav.getByRole('link', { name: n, exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Estadísticas', exact: true }).click();
  await expect(page).toHaveURL(/admin\/estadisticas/);
  await expect(page.getByRole('navigation', { name: 'Secciones de Estadísticas' })).toBeVisible();
});
