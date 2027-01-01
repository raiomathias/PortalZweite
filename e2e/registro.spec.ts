import { expect, test, type Page } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

const resto = (page: Page) => page.getByRole('region', { name: 'Resto de integrantes' }).locator('[data-integrante]');
const cerrarSesion = async (page: Page) => {
  await page.getByRole('button', { name: 'Cuenta y ajustes' }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
};

test('Guardia: propone la de anoche si falta; copiar la anterior, deshacer, turno de la semana y cama repetida', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await expect(page.getByRole('link', { name: /Guardia de anoche/ })).toBeVisible();
  await ir(page, 'guardia');
  await expect(page.getByRole('heading', { name: 'Nocturna del 26-11-2026' })).toBeVisible();

  await page.getByRole('button', { name: /^Copiar la anterior/ }).click();
  const copiados = await resto(page).count();
  expect(copiados).toBeGreaterThan(1);
  await expect(page.getByText(/Se copió la guardia del 25-11-2026/)).toBeVisible();
  // «Deshacer» devuelve las personas, no lo demás.
  await page.getByLabel('Observaciones generales de la guardia').fill('Sin novedad');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(resto(page)).toHaveCount(0);
  await expect(page.getByLabel('Observaciones generales de la guardia')).toHaveValue('Sin novedad');

  await page.getByRole('button', { name: /^Traer turno de la semana/ }).click();
  await expect(resto(page)).toHaveCount(5);
  // El turno no dice quién fue jefe ni conductor: siguen siendo obligatorios.
  await expect(page.getByLabel('Buscar jefe de guardia')).toBeVisible();

  // Cama repetida: avisa, no impide guardar.
  for (const i of [0, 1]) {
    await resto(page).nth(i).getByRole('button').first().click();
    await resto(page).nth(i).getByRole('group', { name: 'Pieza' }).getByRole('button', { name: '1' }).click();
    await resto(page).nth(i).getByRole('group', { name: 'Cama' }).getByRole('button', { name: '2' }).click();
  }
  await expect(page.getByText('Hay camas repetidas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar guardia' })).toBeEnabled();
  expect(errores).toEqual([]);
});

test('Guardia: lo que no se guardó se recupera; si la guardia cambió entre medio, avisa y deja elegir', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna');
  const obs = page.getByLabel('Observaciones generales de la guardia');
  const original = await obs.inputValue();
  await obs.fill('A medias');
  await page.evaluate(() => window.history.back());
  await page.getByRole('alertdialog').getByRole('button', { name: 'Salir', exact: true }).click();
  await page.getByRole('region', { name: 'Sin terminar' }).getByRole('link', { name: /Guardia diurna/ }).click();
  await expect(page.getByText('Recuperamos lo que habías llenado')).toBeVisible();
  await expect(obs).toHaveValue('A medias');

  // Otra persona la modificó después.
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('pz-borrador-guardia:'))!;
    const m = JSON.parse(localStorage.getItem(k)!); for (const b of Object.values(m) as { version: unknown }[]) b.version = 'otra';
    localStorage.setItem(k, JSON.stringify(m));
  });
  await page.reload();
  // El modo de prueba recuerda la sesión o pide ingresar: en ambos casos el borrador sigue.
  await page.getByLabel('Clave de voluntario').or(page.getByText('Esta guardia cambió después de lo que llenaste')).first().waitFor();
  if (await page.getByLabel('Clave de voluntario').isVisible()) { await ingresar(page); await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna'); }
  await expect(page.getByText('Esta guardia cambió después de lo que llenaste')).toBeVisible();
  await expect(obs).toHaveValue(original);
  await page.getByRole('button', { name: 'Usar lo mío' }).click();
  await expect(obs).toHaveValue('A medias');
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(obs).toHaveValue(original);
  await ir(page, '');
  await expect(page.getByRole('heading', { name: /Hola/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Sin terminar' })).toHaveCount(0);
});

test('Emergencia: avisa duración y parte parecido sin bloquear; agrega a los de guardia de una vez', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'emergencia?s=cuando');
  await page.getByRole('button', { name: 'Hoy' }).click();
  await page.getByLabel('Hora de inicio').fill('1530');
  await page.getByLabel('Hora de término').fill('1540');
  await expect(page.getByText('Duró 10 min.')).toBeVisible();
  await page.getByLabel('Hora de término').fill('1510');
  await expect(page.locator('[data-aviso]').filter({ hasText: /Duró 23 h 40 min/ })).toBeVisible();
  await expect(page.locator('[data-aviso]').filter({ hasText: /Ya hay un parte de ese día/ })).toBeVisible();

  await ir(page, 'emergencia?s=asistencia');
  await page.getByRole('button', { name: /^Agregar a \d+ personas de guardia$/ }).click();
  await expect(page.getByText('5 al llamado · 0 en cuartel')).toBeVisible();
  await expect(page.locator('[data-de-guardia]')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /: cubrió cuartel$/ })).toHaveCount(5);

  await ir(page, 'emergencia?s=revisar');
  await expect(page.getByText('Hay 2 datos que conviene revisar')).toBeVisible();
  await page.getByRole('region', { name: 'Datos por revisar' }).getByRole('button', { name: /Duró/ }).click();
  await expect(page.getByLabel('Hora de término')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Cerrar sesión con algo sin terminar: pregunta, guarda solo para esa persona o borra', async ({ page }) => {
  await ingresar(page);
  // Sin nada pendiente, la pregunta es la de siempre.
  await cerrarSesion(page);
  await expect(page.getByRole('alertdialog', { name: '¿Cerrar sesión?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  const llenar = async () => { await ir(page, 'guardia?fecha=2026-11-27&tipo=Diurna'); await page.getByLabel('Observaciones generales de la guardia').fill('Pendiente'); };
  const borradores = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pz-borrador-guardia:')));
  await llenar();
  await cerrarSesion(page);
  const pregunta = page.getByRole('alertdialog', { name: 'Tienes algo sin terminar' });
  await expect(pregunta).toContainText('la guardia diurna del 27-11-2026');
  await pregunta.getByRole('button', { name: 'Guardar aquí y cerrar' }).click();
  await expect(page.getByLabel('Clave de voluntario')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0); // no vuelve a preguntar
  expect(await borradores()).toHaveLength(1);

  // Otra persona en el mismo equipo no lo ve.
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('pz-borrador-guardia:'))!; localStorage.setItem('pz-borrador-guardia:999', localStorage.getItem(k)!); localStorage.removeItem(k); });
  await ingresar(page);
  await expect(page.getByRole('region', { name: 'Sin terminar' })).toHaveCount(0);

  await llenar();
  await cerrarSesion(page);
  await pregunta.getByRole('button', { name: 'Borrar y cerrar' }).click();
  await expect(page.getByLabel('Clave de voluntario')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await borradores()).toEqual(['pz-borrador-guardia:999']);
});
