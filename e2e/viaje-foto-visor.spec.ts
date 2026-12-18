import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';
import type { EstadoViajesMock } from '../src/api/mock/viajes';

async function preparar(page: Page, lejano = false) {
  await page.clock.setFixedTime(new Date(lejano ? '2026-09-04T18:00:00Z' : '2026-09-27T18:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await ingresar(page);
  await expect(page.locator('.viaje-burbuja').first()).toBeVisible();
  await page.goto('/privacy');
  // Sin bytes guardados el mock dibuja la inicial del viaje en un canvas de 96 × 96.
  await page.evaluate(() => {
    const clave = 'payme.app.mock.viajes.estado.v1';
    const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(clave)!);
    for (const v of estado.viajes) {
      v.foto = { revision: crypto.randomUUID(), width: 96, height: 96, updated_at: new Date().toISOString() };
    }
    localStorage.setItem(clave, JSON.stringify(estado));
  });
  await page.goto('/home');
  await expect(page.locator('.viaje-burbuja').filter({ hasText: lejano ? 'Monterrey' : 'Cancún' }).locator('img')).toBeVisible();
}

for (const [width, height] of [[320, 568], [390, 844]]) {
  test('D1169 · foto completa, cierres y foco a ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await preparar(page);
    await page.locator('.viaje-burbuja').filter({ hasText: 'Cancún' }).locator('img').click();
    await expect(page).toHaveURL(/\/viaje\/d1000000-0000-4000-8000-000000000001$/);
    const url = page.url();
    const boton = page.getByRole('button', { name: 'Ver la foto del viaje' });
    const visor = page.getByRole('dialog', { name: 'Foto de Cancún 2026' });
    await expect(boton).toBeVisible();
    await expect(visor).toHaveCount(0);
    const cuadro = (await boton.boundingBox())!;
    expect([cuadro.width, cuadro.height]).toEqual([48, 48]);
    const src = await boton.locator('img').getAttribute('src');
    expect(src).toMatch(/^blob:/);
    for (const via of ['cruz', 'escape', 'atrás', 'gesto']) {
      await boton.click();
      await expect(visor).toBeVisible();
      const cruz = visor.getByRole('button', { name: 'Cerrar', exact: true });
      await expect(cruz).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(cruz).toBeFocused();
      await expect(page.locator('.app')).toHaveAttribute('inert', '');
      const imagen = visor.getByRole('img', { name: 'Foto del viaje Cancún 2026' });
      await expect(imagen).toHaveAttribute('src', src!);
      await expect(imagen).toHaveCSS('object-fit', 'contain');
      await expect(imagen).toHaveCSS('cursor', 'default');
      await expect(visor.getByRole('button')).toHaveCount(1);
      expect(await imagen.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(96);
      const foto = (await imagen.boundingBox())!;
      expect(foto.width).toBeGreaterThan(200);
      expect(foto.height).toBeGreaterThan(200);
      expect(foto.x).toBeGreaterThanOrEqual(0);
      expect(foto.y).toBeGreaterThanOrEqual(0);
      expect(foto.x + foto.width).toBeLessThanOrEqual(width);
      expect(foto.y + foto.height).toBeLessThanOrEqual(height);
      if (via === 'cruz') await cruz.click();
      if (via === 'escape') await page.keyboard.press('Escape');
      if (via === 'atrás') await page.goBack();
      if (via === 'gesto') {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.mouse.move(width / 2, 200);
        await page.mouse.down();
        await page.mouse.move(width / 2, 215);
        await page.mouse.up();
        await expect(visor).toBeVisible();
        await page.mouse.down();
        await page.mouse.move(width / 2, 350, { steps: 6 });
        expect((await imagen.boundingBox())!.y).toBeGreaterThan(foto.y + 96);
        await page.mouse.up();
      }
      await expect(visor).toHaveCount(0);
      await expect(boton).toBeFocused();
      await expect(page).toHaveURL(url);
    }
  });
}

test('D1169 · sin foto no se ofrece el visor', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await ingresar(page);
  await irEnLaApp(page, '/viaje/d1000000-0000-4000-8000-000000000001');
  await expect(page.locator('.title-card .vj-cuadro')).toHaveText('C');
  await expect(page.locator('.title-card button:has(.vj-cuadro)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver la foto del viaje' })).toHaveCount(0);
});

for (const [acceso, nombre, lejano] of [
  ['Cerrados', 'Oaxaca puente', false],
  ['Próximos', 'Cancún 2026', false],
  ['Próximos', 'Cancún 2026', true],
  ['Inicio', 'Monterrey fin de semana', false],
] as const) {
  test('D1169 · la imagen de ' + acceso + ' navega al viaje ' + nombre + (lejano ? ' lejano' : ''), async ({ page }) => {
    // En Próximos cubrimos la foto ya cargada en Inicio y la que se pide desde la lista.
    await preparar(page, lejano);
    if (acceso !== 'Inicio') {
      await page.getByRole('tab', { name: 'Viajes' }).click();
      await page.getByRole('button', { name: acceso, exact: true }).click();
    }
    await page.locator(acceso === 'Inicio' ? '.viaje-burbuja' : '.vj-inicio-fila').filter({ hasText: nombre }).locator('img').click();
    await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const abrir = page.getByRole('button', { name: 'Ver la foto del viaje' });
    await abrir.click();
    await expect(page.getByRole('dialog', { name: 'Foto de ' + nombre })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(abrir).toBeFocused();
    if (acceso !== 'Próximos') {
      await expect(page.locator('.vjv-salir')).toHaveCSS('text-decoration-line', 'underline');
      await expect(page.locator('.vjv-salir')).toHaveCSS('box-shadow', 'none');
    }
  });
}
