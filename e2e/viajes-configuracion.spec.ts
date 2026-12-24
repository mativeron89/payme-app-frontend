import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

const viaje = '/viaje/d1000000-0000-4000-8000-000000000001';
const engranaje = (page: Page) => page.getByRole('button', { name: 'Configuración del viaje', exact: true });
const salir = (page: Page) => page.getByRole('button', { name: 'Salir del viaje', exact: true });

test.beforeEach(async ({ page }) => {
  await page.route('**/*', r => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname)
    ? r.fallback() : r.abort());
  await page.clock.setFixedTime(new Date('2026-09-27T12:00:00-06:00'));
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.idioma.v1', 'es');
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
  });
  await ingresar(page);
});

for (const hoja of [false, true]) {
  test('C413 · atrás desde Configuración ' + (hoja ? 'con hoja' : 'sin hoja'), async ({ page }) => {
    await irEnLaApp(page, '/mas');
    await irEnLaApp(page, viaje);
    await engranaje(page).click();
    await expect(salir(page)).toBeVisible();
    if (hoja) {
      await salir(page).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(salir(page)).toBeVisible();
    }
    await page.goBack();
    await expect(engranaje(page)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(viaje);
    await page.goBack();
    await expect(page).toHaveURL(/\/mas$/);
  });
}

for (const caso of ['invitar', 'editar', 'foto']) {
  test('C413 · guardado confirmado y lectura 503 · ' + caso, async ({ page }) => {
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts', mock = '/src/api/mock/mockApi.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
      const { getViaje, invitarAlViaje, editarViaje } = api;
      let guardados = 0;
      function confirmar() { document.body.dataset.guardados = String(++guardados); }
      api.getViaje = async (...args) => {
        if (guardados) {
          document.body.dataset.lectura = '503';
          throw new MockApiError(503, 'unavailable');
        }
        return { ...await getViaje(...args), has_photo: true };
      };
      api.invitarAlViaje = async (...args) => { const r = await invitarAlViaje(...args); confirmar(); return r; };
      api.editarViaje = async (...args) => { const r = await editarViaje(...args); confirmar(); return r; };
      api.quitarFotoDeViaje = async () => { confirmar(); };
    });
    await irEnLaApp(page, viaje);
    await engranaje(page).click();
    if (caso === 'invitar') {
      const buscar = page.getByLabel('Busca en Amigos o escribe @usuario', { exact: true });
      await buscar.fill('sofi');
      const fila = page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' });
      await fila.getByRole('button', { name: 'Agregar' }).click();
      await expect(page.getByText('Le mandamos la invitación a Sofía Fernández.')).toBeVisible();
      await buscar.fill('');
      await buscar.fill('sofi');
      await expect(fila).toBeVisible();
      await expect(fila.getByRole('button', { name: 'Agregar' })).toHaveCount(0);
    } else if (caso === 'editar') {
      await page.getByRole('button', { name: /Nombre y fechas/ }).click();
      await page.getByLabel('Nombre del viaje', { exact: true }).fill('Viaje de ejemplo');
      await page.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(page.getByText('Guardamos los cambios.')).toBeVisible();
    } else {
      await page.getByRole('button', { name: 'Foto', exact: true }).click();
      await page.getByRole('button', { name: 'Eliminar foto' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Borrar', exact: true }).click();
      await expect(page.getByText('Quitamos la foto del viaje.')).toBeVisible();
    }
    await expect(page.locator('body')).toHaveAttribute('data-lectura', '503');
    await expect(page.locator('body')).toHaveAttribute('data-guardados', '1');
    await expect(page.getByText('No pudimos guardarlo. Prueba de nuevo.')).toHaveCount(0);
  });
}

for (const caso of ['crear', 'salir', 'transferencia']) {
  test('C413 · no navega después de desmontar · ' + caso, async ({ page }) => {
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { crearViaje, marcarTransferenciaDeViaje } = api;
      const demorar = () => new Promise<void>(ok => {
        document.body.dataset.esperando = 'si';
        window.addEventListener('resolver', () => ok(), { once: true });
      });
      api.crearViaje = async (...args) => { const v = await crearViaje(...args); await demorar(); return v; };
      api.salirDeViaje = demorar;
      api.marcarTransferenciaDeViaje = async (...args) => {
        const marca = await marcarTransferenciaDeViaje(...args);
        await demorar();
        return { ...marca, viaje_estado: 'cerrado', transferencias_pendientes: 0 };
      };
    });
    if (caso === 'crear') {
      await irEnLaApp(page, '/viaje-nuevo');
      await page.getByLabel('Nombre del viaje').fill('Puebla 2026');
      await page.getByPlaceholder('Busca en Amigos o escribe @usuario').fill('sof');
      await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
      await page.getByRole('button', { name: 'Crear viaje', exact: true }).click();
    } else {
      const salida = caso === 'salir';
      await irEnLaApp(page, salida ? viaje : '/viaje/d1000000-0000-4000-8000-000000000002');
      if (salida) {
        await engranaje(page).click();
        await salir(page).click();
      } else await page.getByRole('button', { name: 'Recibí', exact: true }).first().click();
      const confirmar = page.getByRole('dialog').getByRole('button', {
        name: salida ? 'Salir del viaje' : 'Sí, recibí', exact: true,
      });
      await expect(confirmar).toBeVisible();
      await page.waitForTimeout(450); // ESPERA_RECIBI_MS
      await confirmar.click();
    }
    await expect(page.locator('body')).toHaveAttribute('data-esperando', 'si');
    await irEnLaApp(page, '/mas');
    await expect(page.locator('.vjv-titulo-engranaje, #vjc-nombre, [role=dialog]')).toHaveCount(0);
    await page.evaluate(async () => {
      dispatchEvent(new Event('resolver'));
      await new Promise<void>(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
    });
    expect(new URL(page.url()).pathname).toBe('/mas');
  });
}
