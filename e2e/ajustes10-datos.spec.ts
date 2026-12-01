import { expect, test } from '@playwright/test';
import { abrirMesesDelHistorial } from './_historial';
import { ingresar } from './_app';

async function capturar(page: import('@playwright/test').Page, name: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test('U04 · el recibo opaco se rotula como registro sin prometer estado pendiente', async ({ page }) => {
  await ingresar(page);
  await page.goto('/#/amigos');
  await page.getByRole('button', { name: 'Nuevo amigo', exact: true }).click();
  await page.getByPlaceholder('Email', { exact: true }).fill('recibo-opaco@example.com');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Si tiene PayMe, le va a llegar tu solicitud', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: /Solicitudes/ }).click();
  await expect(page.getByText('Envío registrado', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('· pendiente', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Solicitud enviada', { exact: true })).toHaveCount(0);
});

test('U08 · Historial abre únicamente el detalle propio canónico cuando vino en /mine', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.mis_mesas.v1', 'sin_cobro'));
  await ingresar(page);
  await page.goto('/#/mesas');
  await abrirMesesDelHistorial(page);
  const mesa = page.locator('.tu-mesa').filter({ hasText: 'Tacos El Güero' });
  // AF-BORRAR-MESAS · la tarjeta tiene además «Eliminar»: el botón de la tarjeta. D481 · abre la pantalla del ticket.
  await mesa.locator('button.fila-ticket').click();
  const propio = page.getByRole('region', { name: 'Lo que elegiste' });
  // D240 punto 16 · la cantidad va antes del nombre.
  await expect(propio.getByText('2 × Tacos al pastor', { exact: true })).toBeVisible();
  await expect(propio).toContainText('$200');
  await expect(propio).toContainText('Agua de jamaica');
});

test('U09 · una mesa abre el detalle digital completo y devuelve el foco al cerrar', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
    // Las mesas sin cobro del mock, como U08: «Tacos El Güero» tiene sus consumos.
    localStorage.setItem('payme.app.mock.mis_mesas.v1', 'sin_cobro');
  });
  await ingresar(page);
  // D479/D482 · «Tus restaurantes» despliega el ticket dentro de la visita («Ver todo el ticket»); el detalle
  // digital vive en Mesas → la pantalla del ticket → «Ver detalle digital» (D481).
  await page.goto('/#/mesas');
  await abrirMesesDelHistorial(page);
  await page.locator('.tu-mesa').filter({ hasText: 'Tacos El Güero' }).locator('button.fila-ticket').click();
  const trigger = page.getByRole('button', { name: 'Ver detalle digital', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Detalle digital del ticket' });
  // D481 · 1h · el subtítulo nuevo del detalle digital (paquete de Claude Design).
  await expect(dialog).toContainText('Detalle registrado en PayMe. No es factura ni comprobante de pago.');
  await expect(dialog.locator('.ticket-digital-items li')).not.toHaveCount(0);
  await expect(dialog).toContainText('Total del ticket');
  await capturar(page, 'u09-ticket-digital');
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(trigger).toBeFocused();
});
