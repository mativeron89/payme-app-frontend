import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';

async function montar(page: Page, caso: string) {
  await page.goto('/privacy');
  await page.getByRole('heading', { name: 'Aviso de privacidad' }).waitFor();
  await page.evaluate(async nombre => {
    const ruta = '/e2e/fixtures/vistasC426.ts';
    const vistas = await import(/* @vite-ignore */ ruta) as typeof import('./fixtures/vistasC426');
    vistas.montar(nombre);
  }, caso);
}

async function capturas(page: Page, info: TestInfo, caso: string) {
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: info.outputPath(caso + '-' + width + '.png'), animations: 'disabled' });
  }
}

test('C426 · saldo final de Inicio', async ({ page }, info) => {
  await montar(page, 'saldo');
  await expect(page.getByRole('button', { name: 'Puebla, debes $542' })).toContainText('−$542');
  await capturas(page, info, 'saldo');
});

test('C426 · cambiar de grupo conserva el foco y ajusta ambos conteos', async ({ page }, info) => {
  await montar(page, 'columnas');
  const detalle = page.getByRole('combobox', { name: /Detalle/ });
  for (const [valor, n] of [['notas', 2], ['no_usar', 1]] as const) {
    await detalle.focus();
    await detalle.selectOption(valor);
    await expect(page.getByRole('heading', { name: 'Se usa · ' + n, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No se usa · ' + (2 - n), exact: true })).toBeVisible();
    await expect(detalle).toBeFocused();
    if (n === 2) await capturas(page, info, 'columnas');
  }
});

for (const caso of ['arroba', 'legal', 'correo']) {
  test('C426 · contraste de ' + caso, async ({ page }, info) => {
    await montar(page, caso);
    const boton = page.getByRole('button', { name: caso === 'correo' ? 'Siempre por correo' : 'Cerrar sesión' });
    await expect(boton).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const medicion = await boton.evaluate(el => {
        function luz(rgb: string) {
          const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map(n => n / 255)
            .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        }
        let base: Element = el;
        while (getComputedStyle(base).backgroundColor === 'rgba(0, 0, 0, 0)') base = base.parentElement!;
        const fondo = getComputedStyle(base).backgroundColor;
        const tinta = getComputedStyle(el).color;
        const a = luz(fondo), b = luz(tinta);
        return { fondo, tinta, contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
      console.log('C426', caso, colorScheme, JSON.stringify(medicion));
      expect(medicion.contraste).toBeGreaterThanOrEqual(4.5);
      if (colorScheme === 'light') await capturas(page, info, caso);
    }
  });
}

async function demorar(page: Page, metodo: 'crearViaje' | 'crearNotaDeViaje') {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await page.evaluate(async nombre => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    api[nombre] = async () => {
      await new Promise<void>(r => document.addEventListener('fallar', () => r(), { once: true }));
      throw new Error('sin respuesta');
    };
  }, metodo);
}
const fallar = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('fallar')); });

test('C426 · miembros pendientes y editables tras el error', async ({ page }) => {
  await demorar(page, 'crearViaje');
  await irEnLaApp(page, '/viaje-nuevo');
  await page.getByLabel('Nombre del viaje').fill('Puebla');
  const buscar = page.getByPlaceholder('Nombre o @usuario');
  await buscar.fill('sof');
  const agregar = page.getByRole('button', { name: 'Agregar', exact: true }).first();
  await agregar.click();
  await buscar.fill('');
  const quitar = page.getByRole('button', { name: 'Quitar', exact: true });
  await expect(quitar).toBeEnabled();
  await page.getByRole('button', { name: 'Crear viaje', exact: true }).click();
  await expect(quitar).toBeDisabled();
  await buscar.fill('@mari');
  await expect(agregar).toBeDisabled();
  await fallar(page);
  await expect(agregar).toBeEnabled();
  await buscar.fill('');
  await expect(quitar).toBeEnabled();
});

for (const lista of [false, true]) {
  test('C426 · conservar el borrador al fallar, lista ' + lista, async ({ page }) => {
    await demorar(page, 'crearNotaDeViaje');
    await irEnLaApp(page, '/viaje-notas/d1000000-0000-4000-8000-000000000001');
    await page.getByRole('button', { name: lista ? 'Armar lista' : 'Escribir nota' }).click();
    const hoja = page.getByRole('dialog');
    const campos = hoja.getByRole('textbox');
    await campos.first().fill('Museo');
    if (lista) {
      await campos.last().fill('Boletos');
      await campos.last().press('Enter');
      await campos.last().fill('Mapa');
    }
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    const valores = lista ? ['Museo', 'Boletos', 'Mapa'] : ['Museo'];
    for (const i of valores.keys()) await expect(campos.nth(i)).not.toBeEditable();
    if (lista) {
      await expect(hoja.getByRole('button', { name: /Quitar/ })).toBeDisabled();
      await expect(hoja.getByRole('button', { name: 'Agregar' })).toBeDisabled();
    }
    await fallar(page);
    for (const [i, valor] of valores.entries()) {
      await expect(campos.nth(i)).toBeEditable();
      await expect(campos.nth(i)).toHaveValue(valor);
    }
  });
}

for (const nombre of ['Sugerencias para dividir', 'Análisis interno de PayMe']) {
  test('C426 · releer tras un corte sin repetir el cambio de ' + nombre, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.sugerencias.v1', 'encendido'));
    await ingresar(page);
    await irEnLaApp(page, '/mas');
    if (nombre.startsWith('Análisis')) await page.getByRole('button', { name: 'Mis permisos' }).click();
    const control = page.getByRole('switch', { name: nombre, exact: true });
    await expect(control).toBeEnabled();
    await expect(control).not.toBeChecked();
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      let cambios = 0, lecturas = 0;
      api.grantConsentimiento = api.revokeConsentimiento = async () => {
        document.body.dataset.cambios = String(++cambios);
        throw new Error('sin respuesta');
      };
      api.getConsentimiento = async f => {
        if (cambios === 0) return { purpose_key: f, granted: false, state: 'never' };
        document.body.dataset.consultas = String(++lecturas);
        if (lecturas === 3) throw new Error('sin respuesta');
        return { purpose_key: f, granted: lecturas === 1, state: lecturas === 1 ? 'granted' : 'revoked' };
      };
    });
    for (const i of [1, 2, 3]) {
      await control.click();
      await expect(page.locator('body')).toHaveAttribute('data-consultas', String(i));
      await expect(page.locator('body')).toHaveAttribute('data-cambios', String(i));
      if (i < 3) await expect(control).toBeChecked({ checked: i === 1 });
    }
    await expect(control).toHaveCount(0);
    await expect(page.getByText('Por ahora no está disponible. Prueba de nuevo más tarde.')).toBeVisible();
  });
}
