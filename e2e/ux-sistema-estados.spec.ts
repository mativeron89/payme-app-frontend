import { expect, test, type Locator, type Page } from '@playwright/test';
import { ingresar } from './_app';
import { sacarFoto } from './_camara';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';

test.use({ viewport: { width: 320, height: 740 }, colorScheme: 'light' });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function captura(page: Page, nombre: string) {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}
async function comprobarAccion(boton: Locator) {
  await boton.focus();
  await expect(boton).toBeFocused();
  expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(boton).toHaveCSS('animation-duration', '0.1s');
}

test('Mesas sin historial permite escanear con el teclado', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.mis_mesas.v1', 'vacio'));
  await ingresar(page);
  await page.goto('/privacy');
  await page.evaluate(() => {
    const estado = JSON.parse(localStorage.getItem('payme_mock_state_v1')!);
    estado.history = [];
    localStorage.setItem('payme_mock_state_v1', JSON.stringify(estado));
  });
  await page.goto('/mesas');
  const boton = page.getByRole('button', { name: /Todavía no cerraste ninguna mesa.*Escanear/ });
  await expect(boton).toBeVisible();
  await captura(page, 'mesas-vacia');
  await comprobarAccion(boton);
  await boton.press('Enter');
  await expect(page.getByRole('heading', { name: 'Escanea el ticket' })).toBeVisible();
});

test('Estadísticas vacía ofrece Inicio sin mostrar un importe cero', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.stats.v1', 'vacio');
    localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
  });
  await ingresar(page);
  await page.goto('/estadisticas');
  const resumen = page.getByRole('region', { name: 'Tu consumo registrado' });
  const boton = resumen.getByRole('button', { name: /Todavía no registramos consumos.*Ir a Inicio/ });
  await expect(boton).toBeVisible();
  await expect(resumen).not.toContainText('$0');
  await captura(page, 'estadisticas-vacia');
  await comprobarAccion(boton);
  await boton.press('Enter');
  await expect(page).toHaveURL(/\/home$/);
});

for (const error of [false, true]) {
  test(`La lectura da paso ${error ? 'al error del OCR' : 'al ticket leído'}`, async ({ page }) => {
    await configurarTicketSinQr(page, error ? { ocr: 'budget_exhausted' } : {});
    await ingresar(page);
    await page.getByRole('button', { name: 'Escanear', exact: true }).click();
    const lecturaIniciada = page.waitForEvent('console', mensaje => mensaje.text() === 'fixture: OCR pendiente');
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const original = api.scanTicket.bind(api);
      const continuar = new Promise<void>(resolve => {
        window.addEventListener('continuar-lectura', () => resolve(), { once: true });
      });
      api.scanTicket = async (...args) => {
        console.debug('fixture: OCR pendiente');
        await continuar;
        return original(...args);
      };
    });
    await sacarFoto(page);
    await lecturaIniciada;
    const esqueleto = page.getByRole('group', { name: 'Leyendo el ticket…' });
    await expect(esqueleto).toHaveAttribute('aria-busy', 'true');
    await expect(esqueleto.locator('span').first()).toHaveCSS('animation-duration', '0.1s');
    await expect(esqueleto.locator('span').first()).toHaveCSS('animation-iteration-count', '1');
    if (!error) await captura(page, 'lectura-ocr');
    await page.evaluate(() => window.dispatchEvent(new Event('continuar-lectura')));
    if (error) await expect(page.getByRole('alert')).toContainText('Se alcanzó el límite mensual de lectura');
    else await expect(page.getByRole('button', { name: 'Ver el ticket', exact: true })).toBeVisible();
    await expect(esqueleto).toHaveCount(0);
  });
}
