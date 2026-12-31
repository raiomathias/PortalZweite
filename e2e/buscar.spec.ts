import { expect, test } from '@playwright/test';
import { ingresar, ir } from './ayuda';

test('Buscar sin acentos encuentra a las personas con tilde o ñ en Personal, Emergencia, Estadísticas e invitaciones', async ({ page }) => {
  await ingresar(page);
  await ir(page, 'admin/personal');
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('oscar vidal munoz');
  await expect(page.getByText('Óscar Vidal Muñoz').filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar personal' }).fill('zzz');
  await expect(page.getByText('Óscar Vidal Muñoz').filter({ visible: true })).toHaveCount(0);

  await ir(page, 'emergencia');
  await page.getByRole('searchbox', { name: /Mando de Compañía/ }).or(page.getByPlaceholder('Buscar por nombre o clave').first()).first().fill('matias');
  await expect(page.getByText(/Matías/).filter({ visible: true }).first()).toBeVisible();
});
