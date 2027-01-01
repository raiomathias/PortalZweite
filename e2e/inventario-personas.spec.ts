import { expect, test, type Page } from '@playwright/test';
import { elegir, ingresar, ir, vigilarConsola } from './ayuda';

/** El primer material pasa a ser una «Hacha de prueba» operativa. */
async function conHacha(page: Page, carga: boolean) {
  await page.route('**/rpc/obtener_datos_iniciales', async (r) => {
    try {
      const x = await r.fetch(), d = await x.json();
      Object.assign(d.inventario[0], { nombre: 'Hacha de prueba', estado_operativo: 'Operativo', requiere_carga: carga });
      await r.fulfill({ status: 200, json: d });
    } catch { /* La página cambió mientras respondía: se vuelve a pedir. */ }
  });
}

test('Inventario: tres pestañas, y las direcciones de antes siguen sirviendo', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'inventario');
  const nav = page.getByRole('navigation', { name: 'Secciones del inventario' });
  await expect(nav.getByRole('link')).toHaveText(['Material', 'Cargas', 'Historial']);
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  await expect(page).toHaveURL(/inventario\/lista$/);
  await nav.getByRole('link', { name: 'Historial' }).click();
  await expect(page.getByText(/registros? (más recientes|\b)|^\d+ registros?$/).first()).toBeVisible();
  // La pestaña Material vuelve a la vista que se estaba usando.
  await nav.getByRole('link', { name: 'Material' }).click();
  await expect(page).toHaveURL(/inventario\/lista$/);
  await expect(nav.getByRole('link', { name: 'Material' })).toHaveAttribute('aria-current', 'page');
  for (const [de, a] of [['bitacora', /inventario\/historial$/], ['usuarios', /admin\/personal$/], ['auditoria', /admin\/auditoria\?de=inventario$/]] as const) {
    await ir(page, 'inventario/' + de);
    await expect(page).toHaveURL(a);
  }
  await expect(page.getByRole('button', { name: 'Inventario', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/^\d+ cambios$/)).toBeVisible();
  expect(errores).toEqual([]);
});

test('Bitácora: un daño pregunta si sigue operativo y cambia el estado en el mismo paso', async ({ page }) => {
  await conHacha(page, false);
  await ingresar(page);
  await ir(page, 'inventario/lista');
  await page.getByRole('searchbox').first().fill('Hacha de prueba');
  await page.getByRole('button', { name: /Hacha de prueba/ }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByRole('button', { name: 'Registrar bitácora' }).click();
  // Solo aparecen los campos de lo que se elige.
  await expect(hoja.getByLabel('Nivel de carga (%)')).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Guardar registro' }).click();
  await expect(hoja.getByText('Elige qué pasó o escribe una observación.')).toBeVisible();
  await hoja.getByRole('button', { name: 'Uso', exact: true }).click();
  await hoja.getByRole('button', { name: 'Daño', exact: true }).click();
  await hoja.getByLabel('¿Qué daño tiene?').fill('Mango trizado');
  await hoja.getByRole('button', { name: 'Guardar registro' }).click();
  await expect(hoja.getByText('Responde si sigue operativo.')).toBeVisible();
  await hoja.getByRole('button', { name: 'No', exact: true }).click();
  const registro = page.waitForRequest('**/rpc/registrar_bitacora'), estado = page.waitForRequest('**/rpc/editar_material_basico');
  await hoja.getByRole('button', { name: 'Guardar registro' }).click();
  expect((await registro).postDataJSON().p_datos).toMatchObject({ historialDanos: 'Mango trizado', ultimoUso: '2026-11-27', ultimoLavado: '', nivelCarga: '' });
  expect((await estado).postDataJSON().p_cambios).toEqual({ estadoOperativo: 'No operativo' });
  await expect(page.getByText('Registro guardado. El material quedó «No operativo».')).toBeVisible();
});

test('Bitácora: si falla el cambio de estado avisa que el registro sí quedó guardado', async ({ page }) => {
  await page.route('**/rpc/editar_material_basico', (r) => r.fulfill({ status: 400, json: { code: 'P0001', message: 'Sin permiso.' } }));
  await conHacha(page, true);
  await ingresar(page);
  await ir(page, 'inventario/lista');
  await page.getByRole('searchbox').first().fill('Hacha de prueba');
  await page.getByRole('button', { name: /Hacha de prueba/ }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByRole('button', { name: 'Registrar bitácora' }).click();
  await hoja.getByRole('button', { name: 'Daño', exact: true }).click();
  await hoja.getByLabel('¿Qué daño tiene?').fill('Batería hinchada');
  await hoja.getByRole('button', { name: 'No', exact: true }).click();
  await hoja.getByLabel('Nivel de carga (%)').fill('20');
  await hoja.getByRole('button', { name: 'Guardar registro' }).click();
  await expect(page.getByText(/El registro quedó guardado, pero no se pudo marcar/)).toBeVisible();
});

test('Agregar material: desde el compartimento, varios seguidos sin volver a elegir el lugar', async ({ page }) => {
  let n = 0; const enviados: Array<Record<string, unknown>> = [];
  await page.route('**/rpc/agregar_material', (r) => { const d = r.request().postDataJSON().p_datos; enviados.push(d); return r.fulfill({ json: { uid_inventario: 'NUEVO' + ++n, nombre: d.nombre, maquina: d.maquina, cortina: d.cortina, categoria: d.categoria, estado_operativo: d.estadoOperativo, requiere_carga: false } }); });
  await ingresar(page);
  await ir(page, 'inventario/mapa');
  await page.getByRole('button', { name: /G3/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Agregar aquí' }).click();
  await expect(page.getByLabel('Cortina')).toHaveAttribute('data-valor', 'G3');
  await elegir(page.getByLabel('Posición'), 'Inferior');
  await expect(page.getByLabel('Marca')).toHaveCount(0);
  const nombre = page.getByLabel('Nombre', { exact: true });
  for (const x of ['Cizalla', 'Combo']) {
    await nombre.fill(x);
    await page.getByRole('button', { name: 'Guardar y agregar otro' }).click();
    await expect(page.getByText(new RegExp(`^Agregado: ${x}`))).toBeVisible();
    await expect(nombre).toHaveValue(''); await expect(nombre).toBeFocused();
  }
  await nombre.fill('Chuzo');
  await page.getByRole('button', { name: 'Guardar y terminar' }).click();
  await expect(page.getByRole('dialog', { name: 'Chuzo' })).toBeVisible();
  await expect(page).toHaveURL(/inventario\/lista$/);
  expect(enviados.map((d) => [d.nombre, d.cortina, d.posicion])).toEqual([['Cizalla', 'G3', 'Inferior'], ['Combo', 'G3', 'Inferior'], ['Chuzo', 'G3', 'Inferior']]);
});

test('Personas: muestra qué puede hacer cada una y por qué', async ({ page }) => {
  const errores = vigilarConsola(page);
  await ingresar(page);
  await ir(page, 'admin/personal');
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('226');
  await page.getByRole('button', { name: 'Abrir a Felipe Andrade Gallardo' }).click();
  const hoja = page.getByRole('dialog', { name: 'Felipe Andrade Gallardo' });
  const hace = hoja.getByRole('region', { name: 'Qué puede hacer hoy' });
  await expect(hace).toContainText('Ver Estadísticas'); await expect(hace).toContainText('Acceso extra');
  await expect(hace).toContainText('Inventario:');
  // La contraseña solo se ve al pedirla; eliminar y dar de baja no están a la vista.
  await expect(hoja.getByText('••••••••')).toBeVisible();
  await expect(hoja.getByRole('button', { name: /Eliminar/ })).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Ver su actividad' }).click();
  await expect(page).toHaveURL(/admin\/personal\/226$/);
  expect(errores).toEqual([]);
});

test('Agregar persona: lo mínimo, e invitar en el mismo paso', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'admin/personal');
  await page.getByRole('button', { name: 'Agregar persona' }).click();
  const hoja = page.getByRole('dialog', { name: 'Agregar persona' });
  await expect(hoja.getByLabel('Categoría')).toHaveAttribute('data-valor', 'aspirantes');
  await elegir(hoja.getByLabel('Tipo de usuario'), 'Voluntario');
  await expect(hoja.getByLabel('Categoría')).toHaveAttribute('data-valor', 'activos');
  await expect(hoja.getByLabel('Contraseña', { exact: true })).toHaveCount(0);
  await hoja.getByLabel('Clave').fill('299');
  await hoja.getByLabel('Nombre completo').fill('Persona de Prueba');
  const alta = page.waitForRequest('**/rpc/agregar_usuario'), inv = page.waitForRequest('**/rpc/pd_admin_crear_invitaciones');
  await hoja.getByRole('button', { name: 'Guardar e invitar' }).click();
  // Nunca se envía una contraseña vacía: quedaría una cuenta abierta.
  expect((await alta).postDataJSON().p_contrasena).toMatch(/^[0-9a-f]{64}$/);
  expect((await inv).postDataJSON()).toMatchObject({ p_usuarios: ['299'], p_dias: 7 });
  const lista = page.getByRole('dialog', { name: /^Invitación de/ });
  await expect(lista.getByRole('button', { name: 'Copiar enlace' })).toBeVisible();
  await expect(lista.getByRole('button', { name: 'Ver QR' })).toBeVisible();
});

test('Dar de baja saca a la persona de la lista, y se puede reactivar', async ({ page }, info) => {
  // El mock comparte su estado: cada proyecto usa a otra persona.
  const [clave, nombre] = info.project.name === 'celular' ? ['248', 'Daniela Raddatz Guerrero'] : ['247', 'Gonzalo Ebner Montiel'];
  await ingresar(page);
  await ir(page, 'admin/personal');
  const buscar = page.getByRole('searchbox', { name: 'Buscar personal' }), fila = page.getByRole('button', { name: 'Abrir a ' + nombre });
  await buscar.fill(clave);
  await fila.click();
  await page.getByRole('button', { name: 'Retirar a esta persona' }).click();
  await page.getByRole('button', { name: 'Dar de baja' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Su historial se conserva');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Dar de baja' }).click();
  await expect(page.getByText(`${nombre} quedó de baja.`)).toBeVisible();
  await page.getByRole('button', { name: /^De baja \(/ }).click();
  await fila.click();
  await expect(page.getByText(/^De baja desde el/)).toBeVisible();
  await page.getByRole('button', { name: 'Reactivar' }).click();
  await expect(page.getByText(`${nombre} puede volver a ingresar.`)).toBeVisible();
  // Un titular de cargo no se puede dar de baja hasta cambiarlo.
  await page.route('**/rpc/pd_admin_baja', (r) => r.fulfill({ status: 400, json: { code: 'P0001', message: 'Tiene el cargo Capitán (42). Cambia primero a su titular en Personal › Cargos.' } }));
  await page.getByRole('button', { name: 'Todas', exact: true }).click();
  await fila.click();
  await page.getByRole('button', { name: 'Retirar a esta persona' }).click();
  await page.getByRole('button', { name: 'Dar de baja' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Dar de baja' }).click();
  await expect(page.getByText(/Cambia primero a su titular/)).toBeVisible();
});
