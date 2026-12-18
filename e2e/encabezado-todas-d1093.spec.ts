import { expect, test, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';
import { sacarFoto } from './_camara';

async function comprobar(page: Page, nombre: string, conVolver: boolean, captura: string) {
  const banda = page.locator('header.hdr');
  const saludo = banda.locator('.hdr-saludo');
  const volver = banda.getByRole('button', { name: 'Volver', exact: true });
  await expect(banda).toBeVisible();
  if (conVolver) await expect(saludo).toHaveCount(0);
  else await expect(saludo).toHaveText(`Hola, ${nombre} 👋`);
  await expect(banda).not.toContainText(/Segundo|Apellido/);
  await expect(volver).toHaveCount(conVolver ? 1 : 0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const logo = banda.locator('.hdr-logo');
  const campana = banda.locator('.hdr-bell');
  await expect(campana).toBeVisible();
  for (const escala of ['100%', '200%']) {
    await page.evaluate(x => {
      document.documentElement.style.fontSize = x;
      document.documentElement.style.setProperty('--fs-body', x === '200%' ? '32px' : '16px');
    }, escala);
    if (!conVolver) await expect(saludo).toHaveCSS('font-size', escala === '200%' ? '32px' : '16px');
    const [b, l, s, c] = await Promise.all([banda.boundingBox(), logo.boundingBox(), (conVolver ? volver : saludo).boundingBox(), campana.boundingBox()]);
    expect(Math.abs(l!.x + l!.width / 2 - (b!.x + b!.width / 2))).toBeLessThanOrEqual(2);
    expect(s!.x + s!.width).toBeLessThanOrEqual(l!.x);
    expect(l!.x + l!.width).toBeLessThanOrEqual(c!.x);
    if (conVolver) {
      const v = (await volver.boundingBox())!;
      expect(v.width).toBeGreaterThanOrEqual(44);
      expect(v.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(v.y + v.height / 2 - (l!.y + l!.height / 2))).toBeLessThanOrEqual(1);
      expect(await volver.evaluate(el => el === el.closest('header')!.querySelector('button, a[href], [tabindex="0"]'))).toBe(true);
      await expect(banda.locator('.hdr-row')).toHaveCount(1);
    }
    if (!conVolver && nombre !== 'Mati') {
      expect(await saludo.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
      await expect(saludo).toHaveCSS('text-overflow', 'ellipsis');
    }
  }
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
    document.documentElement.style.removeProperty('--fs-body');
  });
  if (process.env.PAYME_E2E_CAPTURAS && nombre === 'Mati' && page.viewportSize()?.width === 390) {
    if (captura === 'mesas') await expect(page.locator('.tus-mesas')).toBeVisible();
    if (captura === 'inicio') await expect(page.locator('.home-mesas .mesa-card').first()).toBeVisible();
    await page.screenshot({ path: `${process.env.PAYME_E2E_CAPTURAS}/${captura}.png`, animations: 'disabled' });
  }
}

for (const ancho of [320, 375, 390]) {
  for (const nombre of ['Mati', 'María-Alejandra-Fernanda']) {
    test(`D1166 · banda y navegación a ${ancho} px con ${nombre}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: ancho, height: 844 });
      await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
      await relojFueraDeLasFechasDeLosViajes(page);
      await ingresar(page);
      await page.evaluate(async n => {
        const key = 'payme_app_session__mock';
        const sesion = JSON.parse(localStorage.getItem(key)!);
        sesion.user.first_name = n === 'Mati' ? n : n + ' Segundo';
        sesion.user.last_name = n === 'Mati' ? '' : 'Apellido';
        localStorage.setItem(key, JSON.stringify(sesion));
        // La rehidratación de la cuenta debe devolver la misma identidad que la sesión.
        const modulo = '/src/api/mock/store.ts';
        const { state, persist } = await import(/* @vite-ignore */ modulo) as typeof import('../src/api/mock/store');
        state.user = { ...state.user, first_name: sesion.user.first_name, last_name: sesion.user.last_name };
        persist();
      }, nombre);
      await page.reload();
      await comprobar(page, nombre, false, 'inicio');
      await page.goto('/amigos');
      for (const tab of ['Amigos', 'Grupos', 'Solicitudes']) {
        const opcion = page.getByRole('tab', { name: new RegExp('^' + tab) });
        await opcion.click();
        await expect(opcion).toHaveAttribute('aria-selected', 'true');
        if (tab === 'Amigos') await expect(page.locator('.friend-row').first()).toBeVisible();
        await comprobar(page, nombre, false, tab.toLowerCase());
      }

      for (const ruta of ['mesas', 'mas']) {
        await page.goto('/' + ruta);
        await comprobar(page, nombre, false, ruta);
        await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('button', { name: 'Inicio', exact: true }).click();
        await expect(page.getByRole('tab', { name: 'Pago', exact: true })).toBeVisible();
      }

      for (const ruta of ['pagos', 'estadisticas', 'mesa/PA-2847']) {
        await page.goto('/' + ruta);
        await comprobar(page, nombre, true, ruta.split('/')[0]!);
        await page.locator('header.hdr').getByRole('button', { name: 'Volver', exact: true }).click();
        await expect(page).toHaveURL(ruta.startsWith('mesa/') ? /\/mesas$/ : /\/(home)?$/);
      }

      await page.goto('/viajes/cerrados');
      await page.getByText('Oaxaca puente', { exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Oaxaca puente' })).toBeVisible();
      await comprobar(page, nombre, true, 'viaje');
      await page.getByRole('button', { name: 'Volver', exact: true }).click();
      await expect(page).toHaveURL(/\/viajes\/cerrados$/);

      await page.goto('/');
      await page.getByRole('button', { name: 'Escanear', exact: true }).click();
      await sacarFoto(page);
      await expect(page.getByRole('radiogroup', { name: '¿Cómo dividen?' })).toBeVisible();
      await comprobar(page, nombre, true, 'crear-mesa');
      await page.getByRole('button', { name: 'Volver', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Escanea el ticket' })).toBeVisible();
    });
  }
}
