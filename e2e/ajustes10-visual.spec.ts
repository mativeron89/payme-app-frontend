import { expect, test } from '@playwright/test';
import { ingresar } from './_app';

test.use({ viewport: { width: 375, height: 667 } });

async function capturar(page: import('@playwright/test').Page, name: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test('AF-AJUSTES10 · Asociadas queda mínima y Mesas centra la marca sin perder campana', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('tab', { name: 'Asociadas' }).click();
  await expect(page.getByText('Todavía no está disponible', { exact: true })).toBeVisible();
  await expect(page.getByText(/cómo se autoriza un pago/)).toHaveCount(0);
  // C318 · D1034 · en el Inicio la banda saluda (sin logo ni nombre) y no pisa la campana.
  const saludo = page.locator('.hdr-saludo');
  await expect(saludo).toBeVisible();
  const [saludoBox, bellInicioBox] = await Promise.all([
    saludo.boundingBox(),
    page.getByRole('button', { name: 'Avisos' }).boundingBox(),
  ]);
  expect((saludoBox?.x ?? 0) + (saludoBox?.width ?? 0)).toBeLessThanOrEqual(bellInicioBox?.x ?? 0);
  await capturar(page, 'u03-u07-header-asociadas');

  await page.goto('/#/mesas');
  const header = page.getByRole('banner');
  const marca = header.locator('.hdr-inicio-marca .hdr-mark');
  const campana = header.getByRole('button', { name: 'Avisos', exact: true });
  await expect(header.locator('.hdr-saludo')).toBeVisible();
  await expect(marca).toBeVisible();
  await expect(campana).toBeVisible();
  await expect(header.getByRole('button', { name: 'Volver', exact: true })).toHaveCount(0);
  await expect(header.locator('.hdr-user')).toHaveCount(0);
  const [banda, logo, bellBox] = await Promise.all([
    header.boundingBox(), marca.boundingBox(), campana.boundingBox(),
  ]);
  expect(Math.abs(logo!.x + logo!.width / 2 - banda!.x - banda!.width / 2)).toBeLessThanOrEqual(2);
  expect(bellBox?.width).toBeGreaterThanOrEqual(44);
  expect(bellBox?.height).toBeGreaterThanOrEqual(44);
  await capturar(page, 'u03-u07-header-mesas');
});

// D479/D482 · Claude Design 0.261 reemplazó las pestañas pegadas al panel por un control segmentado: la elegida en
// navy con texto blanco, y el contenido en sus propias tarjetas.
test('AF-AJUSTES10 · D482 · las pestañas de Qué comes son un control segmentado', async ({ page }) => {
  await ingresar(page);
  await page.goto('/#/platos');
  const tab = page.getByRole('tab', { name: 'Platos' });
  const panel = page.getByRole('tabpanel');
  await expect(tab).toHaveAttribute('aria-controls', 'que-comes-panel');
  await expect(panel).toHaveAttribute('aria-labelledby', 'que-comes-tab-platos');
  await expect(tab).toHaveCSS('background-color', 'rgb(16, 30, 59)');
  await expect(tab).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('tab', { name: 'Momento' })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await capturar(page, 'u10-tabs-panel');
});
