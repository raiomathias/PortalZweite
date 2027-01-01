import { expect, test } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

const TV = 'pizarra-tv/00000000-0000-4000-8000-0000000000aa';
// El backend simulado es uno solo para todas las pruebas: cada proyecto usa su propia persona y sus camas.
const DE = { celular: { u: '245', nombre: 'Joaquín Pinto', a: 2, b: 4, ap: '247' }, escritorio: { u: '246', nombre: 'Constanza Vidal', a: 7, b: 11, ap: '243' } } as const;

test('Pizarra: me anoto con mi cuenta, me cambio y solo yo puedo eliminarme; el televisor lo muestra', async ({ page, context }, info) => {
  const d = DE[info.project.name as keyof typeof DE], errores = vigilarConsola(page);
  const tv = await context.newPage();
  await tv.goto('./#/' + TV);
  await expect(tv.getByRole('heading', { name: 'NACHTWACHE' })).toBeVisible();
  await ingresar(page);
  await ir(page, 'guardia/pizarra');
  await expect(page.getByRole('heading', { name: /Nocturna del 27-11-2026/ })).toBeVisible();

  await page.getByRole('button', { name: `Elegir cama ${d.a}`, exact: true }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Usuario').fill(d.u);
  await hoja.getByLabel('Contraseña').fill('mala');
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  await expect(hoja.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos');
  await hoja.getByLabel('Contraseña').fill('buena');
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  // No está en la Orden del Día: dice cómo viene.
  await expect(hoja.getByText(/No estás en la Orden del Día/)).toBeVisible();
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  await expect(page.getByText(`${d.nombre} quedó en la cama ${d.a}.`)).toBeVisible();
  await expect(tv.locator('.pzb-z li').nth(d.a - 1)).toContainText(d.nombre);
  await expect(tv.locator('.pzb-z li').nth(d.a - 1)).toContainText('Apoyo');

  // Cambio de cama: la anterior queda libre y no vuelve a preguntar.
  await page.getByRole('button', { name: `Elegir cama ${d.b}`, exact: true }).click();
  await hoja.getByLabel('Usuario').fill(d.u); await hoja.getByLabel('Contraseña').fill('buena');
  await hoja.getByRole('button', { name: 'Anotarme' }).click();
  await expect(page.getByText(`${d.nombre} se cambió a la cama ${d.b}.`)).toBeVisible();
  await expect(tv.locator('.pzb-z li').nth(d.a - 1)).toContainText('Libre');

  // Otra persona no puede eliminarla.
  await page.getByRole('button', { name: `Eliminarme de la cama ${d.b}`, exact: true }).click();
  await hoja.getByLabel('Usuario').fill('225'); await hoja.getByLabel('Contraseña').fill('buena');
  await hoja.getByRole('button', { name: 'Eliminarme' }).click();
  await expect(hoja.getByRole('alert')).toContainText('Solo esa persona puede eliminarse');
  await hoja.getByLabel('Usuario').fill(d.u);
  await hoja.getByRole('button', { name: 'Eliminarme' }).click();
  await expect(tv.locator('.pzb-z li').nth(d.b - 1)).toContainText('Libre');
  expect(errores).toEqual([]);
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
  await expect(page.getByRole('button', { name: 'Eliminarme de la cama 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Asignar salidas' })).toHaveCount(0);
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

test('Televisor: un enlace que no vale lo dice y no muestra datos', async ({ page }) => {
  await page.goto('./#/pizarra-tv/otro');
  await expect(page.getByText('Este enlace de la pizarra ya no es válido')).toBeVisible();
});
