import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

// El backend simulado es uno solo para todas las pruebas: cada proyecto usa su propia persona y sus camas.
const DE = { celular: { u: '245', nombre: 'Joaquín Pinto', a: 2, b: 4 }, escritorio: { u: '246', nombre: 'Constanza Vidal', a: 7, b: 11 } } as const;
const fila = (p: Page, n: number) => p.locator('.pzb-z li').nth(n - 1);

test('Televisor: pide el PIN, lo recuerda, y cada uno se anota y se elimina con su cuenta', async ({ page }, info) => {
  const d = DE[info.project.name as keyof typeof DE], errores = vigilarConsola(page);
  await page.goto('./#/pizarra-tv');
  await page.getByLabel('PIN').fill('9999');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('PIN incorrecto');
  await expect(page.getByText('NACHTWACHE')).toHaveCount(0);
  await page.getByLabel('PIN').fill('1234');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'NACHTWACHE' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'NACHTWACHE' })).toBeVisible();

  const v = page.getByRole('dialog');
  const entrar = async (n: number, usuario: string, clave: string) => {
    await fila(page, n).getByRole('button').click();
    await expect(v.getByLabel('Usuario')).toBeFocused();
    await page.keyboard.type(usuario); await page.keyboard.press('Tab'); await page.keyboard.type(clave); await page.keyboard.press('Enter');
  };
  await entrar(d.a, d.u, 'mala');
  await expect(v.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos');
  await page.keyboard.press('Escape');
  await expect(v).toHaveCount(0);
  await entrar(d.a, d.u, 'buena');
  await expect(v.getByText(/No estás en la Orden del Día/)).toBeVisible();
  await v.getByRole('button', { name: 'Anotarme' }).click();
  await expect(page.getByText(`${d.nombre} quedó en la cama ${d.a}.`)).toBeVisible();
  await expect(fila(page, d.a)).toContainText('Apoyo');
  // Cambio de cama: la anterior queda libre y no vuelve a preguntar cómo viene.
  await entrar(d.b, d.u, 'buena');
  await expect(fila(page, d.b)).toContainText(d.nombre);
  await expect(fila(page, d.a)).toContainText('Libre');
  // Otra persona no puede eliminarla.
  await entrar(d.b, '225', 'buena');
  await expect(v.getByRole('alert')).toContainText('Solo esa persona puede eliminarse');
  await page.keyboard.press('Escape');
  await entrar(d.b, d.u, 'buena');
  await expect(fila(page, d.b)).toContainText('Libre');
  expect(errores).toEqual([]);
});

test('Televisor: si el PIN cambió, vuelve a pedirlo', async ({ page }) => {
  await page.goto('./#/pizarra-tv/00000000-0000-4000-8000-0000000000bb');
  await expect(page.getByLabel('PIN')).toBeVisible();
  await expect(page.getByText('NACHTWACHE')).toHaveCount(0);
});

test('Pizarra con sesión: se anota sin pedir la contraseña y solo ofrece eliminar la propia', async ({ page }) => {
  // Las dos pruebas usan la misma cuenta: aquí el servidor se simula aparte para que no se crucen.
  let cama: number | null = null; const mandados: Array<Record<string, unknown>> = [];
  await page.route(/rpc\/pd_pizarra$/, async (r) => { const res = await r.fetch(), p = await res.json(); const base = p.camas.filter((c: { clave: string; cama: number }) => c.clave !== '225' && c.cama !== 9); if (cama) base.push({ ...p.camas[0], cama, clave: '225', nombre: 'Matías Schwerter Paredes', estado: 'apoyo' }); await r.fulfill({ response: res, json: { ...p, camas: base } }); });
  await page.route(/rpc\/pd_pizarra_(anotar|salir)$/, async (r) => {
    const d = r.request().postDataJSON(); mandados.push(d);
    if (r.request().url().endsWith('salir')) { cama = null; return r.fulfill({ json: { ok: true, nombre: 'x', cama: d.p_cama } }); }
    if (!d.p_tipo) return r.fulfill({ json: { falta_tipo: true, nombre: 'Matías Schwerter Paredes', reemplazables: [{ clave: '232', nombre: 'Tomás Alvarado' }] } });
    cama = d.p_cama; return r.fulfill({ json: { ok: true, nombre: 'x', cama, cambio: false } });
  });
  await ingresar(page);
  await ir(page, 'guardia/pizarra');
  await expect(page.getByRole('button', { name: /Eliminarme de la cama/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Elegir cama 9', exact: true }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByLabel('Contraseña')).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Reemplazo' }).click();
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  await expect(hoja.getByRole('alert')).toHaveText('Elige a quién reemplazas.');
  await hoja.getByRole('radio', { name: /Tomás Alvarado/ }).click();
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  await expect(page.getByText('Quedaste en la cama 9.')).toBeVisible();
  expect(mandados.at(-1)).toMatchObject({ p_usuario: null, p_contrasena: null, p_cama: 9, p_tipo: 'reemplazo', p_reemplaza: '232' });
  await page.getByRole('button', { name: 'Eliminarme de la cama 9', exact: true }).click();
  await page.getByRole('button', { name: 'Eliminarme', exact: true }).click();
  await expect(page.getByText('La cama 9 quedó libre.')).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('Pizarra: el mando asigna carro y llamados, también uno escrito a mano', async ({ page }, info) => {
  const esc = info.project.name === 'escritorio', quien = esc ? 'Diego Vargas' : 'Camila Rosas';
  await ingresar(page);
  await ir(page, 'guardia/pizarra');
  await page.getByRole('button', { name: 'Asignar salidas' }).click();
  await page.getByRole('button', { name: new RegExp(quien + '.*Cama') }).click();
  const carro = page.getByRole('group', { name: `Carro de ${quien}` }).getByRole('button', { name: esc ? 'B-2' : 'H-2', exact: true });
  const antes = await carro.getAttribute('aria-pressed');
  await carro.click();
  await expect(carro).toHaveAttribute('aria-pressed', String(antes !== 'true'));
  const extra = esc ? 'Entrega de agua' : 'Rescate animal';
  await page.getByLabel('Otro tipo de llamado').fill(extra);
  await page.getByRole('button', { name: 'Agregar' }).click();
  await page.reload();
  await ir(page, 'guardia/pizarra');
  await page.getByRole('button', { name: 'Asignar salidas' }).click();
  await expect(page.getByRole('button', { name: new RegExp(quien + '.*Cama') })).toContainText(extra);
});

test('Pizarra: sin mando no se ofrece asignar', async ({ page }) => {
  await page.route(/rpc\/pd_pizarra$/, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...(await res.json()), mando: false } }); });
  await ingresar(page);
  await ir(page, 'guardia/pizarra');
  await expect(page.getByText('Pieza 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Asignar salidas' })).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('Libro de guardia: la nocturna nueva parte con la pizarra y se puede corregir', async ({ page }) => {
  const mandados: Array<{ p_datos: { integrantes: Array<Record<string, unknown>> } }> = [];
  page.on('request', (r) => { if (r.url().endsWith('/pd_guardar_guardia')) mandados.push(r.postDataJSON()); });
  await ingresar(page);
  await page.route(/rpc\/pd_obtener_guardia$/, (r) => r.fulfill({ json: null }));
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Nocturna');
  await expect(page.getByText(/Se llenó con \d+ personas anotadas en la pizarra/)).toBeVisible();
  await expect(page.locator('[data-integrante="227"]')).toContainText('Pieza 1, cama 3');
  await expect(page.locator('[data-integrante="231"]')).toContainText('Pieza 3, cama 10');
  await expect(page.getByText('Falta tocar «Guardar guardia»')).toHaveCount(0);
  // Uno realmente no se quedó: se quita.
  await page.locator('[data-integrante="227"]').getByRole('button').first().click();
  await page.getByRole('button', { name: /Quitar a Camila Rosas/ }).click();
  await page.getByRole('button', { name: /También conduce/ }).click();
  await page.getByRole('button', { name: 'Guardar guardia' }).click();
  await expect.poll(() => mandados.length).toBe(1);
  const i = mandados[0].p_datos.integrantes;
  expect(i.find((x) => x.clave === '226')).toMatchObject({ esJefe: true, esConductor: true, pieza: '1', cama: '1', deTurno: true });
  expect(i.find((x) => x.clave === '231')).toMatchObject({ pieza: '3', cama: '10', deTurno: true, observacion: 'Reemplaza a Valentina Ojeda' });
  expect(i.find((x) => x.clave === '244')).toMatchObject({ deTurno: false });
  expect(i.some((x) => x.clave === '227')).toBe(false);
});

test('Libro de guardia: si ya estaba guardada, avisa de quienes están en la pizarra y faltan', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Nocturna');
  const aviso = page.getByText('En la pizarra, pero no en esta guardia');
  await expect(aviso).toBeVisible();
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(aviso).toHaveCount(0);
});

test('Televisor: la pizarra cabe completa en cualquier pantalla', async ({ page }) => {
  await page.goto('./#/pizarra-tv');
  await page.getByLabel('PIN').fill('1234');
  await page.keyboard.press('Enter');
  for (const [width, height] of [[1333, 755], [1080, 1920], [390, 780]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => { const r = (await page.locator('.pzb-hoja').boundingBox())!; return r.x >= -1 && r.y >= -1 && r.x + r.width <= width + 1 && Math.abs(r.y + r.height - height) <= 2; }).toBe(true);
    await fila(page, 9).getByRole('button').click();
    const v = (await page.getByRole('dialog').boundingBox())!;
    expect(v.x >= 0 && v.x + v.width <= width && v.y >= 0 && v.y + v.height <= height).toBe(true);
    await page.keyboard.press('Escape');
  }
});
