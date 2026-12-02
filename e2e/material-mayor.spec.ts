import { expect, test } from '@playwright/test';
import { ingresar, ir, vigilarConsola } from './ayuda';

test.describe('Material mayor, conductores y cargos', () => {
  test('el inventario abre en Carros con el estado de cada carro y su ficha', async ({ page }) => {
    const errores = vigilarConsola(page);
    await ingresar(page);
    await ir(page, 'inventario');
    await expect(page.getByRole('heading', { name: 'Material mayor' })).toBeVisible();
    await expect(page.getByText('En reparación').first()).toBeVisible();
    await page.getByRole('button', { name: 'Abrir la ficha de HX-2' }).click();
    const ficha = page.getByRole('dialog', { name: 'Carro HX-2' });
    await expect(ficha.getByText('En taller por cambio de embrague', { exact: false }).first()).toBeVisible();
    await expect(ficha.getByRole('heading', { name: /Conductores habilitados/ })).toBeVisible();
    // Del carro se salta a su material menor.
    await ficha.getByRole('button', { name: 'Lista' }).click();
    await expect(page).toHaveURL(/#\/inventario\/lista/);
    expect(errores).toEqual([]);
  });

  test('cambiar el estado pide motivo y se refleja en la ficha', async ({ page }, info) => {
    // Cada proyecto usa su propio carro: comparten el mismo backend simulado.
    const carro = info.project.name === 'celular' ? 'H-2' : 'B-2';
    await ingresar(page);
    await ir(page, 'inventario/carros');
    await page.getByRole('button', { name: `Abrir la ficha de ${carro}` }).click();
    const ficha = page.getByRole('dialog', { name: `Carro ${carro}` });
    await ficha.getByRole('button', { name: 'Cambiar estado' }).click();
    const hoja = page.getByRole('dialog', { name: `Estado de ${carro}` });
    await hoja.getByRole('radio', { name: 'Fuera de servicio' }).or(hoja.getByRole('button', { name: 'Fuera de servicio' })).first().click();
    await expect(hoja.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    await hoja.getByLabel('Motivo').fill('Revisión técnica anual');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText(`${carro} quedó fuera de servicio.`)).toBeVisible();
    await expect(ficha.getByText('Revisión técnica anual').first()).toBeVisible();
  });

  test('el parte de emergencia avisa si el carro no está en servicio', async ({ page }) => {
    await ingresar(page);
    await ir(page, 'emergencia');
    await page.getByRole('button', { name: /^Material/ }).first().click();
    await page.getByRole('button', { name: /HX-2/ }).first().click();
    await expect(page.getByText('HX-2 está en reparación', { exact: false })).toBeVisible();
  });

  test('conductores: matriz por carro y exportación a Excel', async ({ page }) => {
    await ingresar(page);
    await ir(page, 'inventario/conductores');
    await expect(page.getByRole('heading', { name: 'Conductores' })).toBeVisible();
    const descarga = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Excel' }).click();
    expect((await descarga).suggestedFilename()).toMatch(/^conductores_\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  test('cargos: crear un cargo con permisos y menús del panel', async ({ page }, info) => {
    const nombre = `Maquinista ${info.project.name}`;
    await ingresar(page);
    await ir(page, 'admin/cargos');
    await page.getByRole('button', { name: 'Nuevo cargo' }).click();
    const hoja = page.getByRole('dialog', { name: 'Nuevo cargo' });
    await hoja.getByLabel('Nombre del cargo').fill(nombre);
    await hoja.getByRole('checkbox', { name: /Administrar carros/ }).click();
    await hoja.getByRole('checkbox', { name: 'Estadísticas' }).click();
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText(`Cargo «${nombre}» creado.`)).toBeVisible();
    await expect(page.getByRole('button', { name: `Editar el cargo ${nombre}` })).toContainText('Administrar carros');
  });
});
