import { expect, test, type Page } from '@playwright/test';
import { abrirMesesDelHistorial } from './_historial';
import { ingresar } from './_app';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';
import { sacarFoto } from './_camara';

/**
 * AF-NOMBRE-COMPACTO · el paquete de pedidos chicos de Mati del 26/09
 * (decisiones 96 a 100), en una sola orden.
 */

async function capturar(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${test.info().project.name}-${nombre}.png` });
}

const LEYENDA_NOMBRE = 'Sólo identifica esta mesa; no crea ni modifica un comercio.';

/** Sin QR y sin comercio leído (`no_merchant`): es cuando el campo aparece. */
async function hastaComoDividen(page: Page): Promise<void> {
  await configurarTicketSinQr(page, { ocr: 'no_merchant' });
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);
  await expect(page.getByRole('radio', { name: /Pagar el total/ })).toBeVisible();
}

/**
 * AF-NOMBRE-EN-TICKET · pedido 127 de Mati: la tarjeta compacta de D96 salió de
 * «¿Cómo dividen?» y el nombre se edita desde la hoja del ticket, con un lápiz.
 * Antes este describe fijaba la tarjeta: una fila de menos de 80 px, alineada
 * con las opciones, sin la leyenda, con su error de validación y ausente con el
 * comercio leído. Lo que D96 protegía (sin la leyenda, el error de validación y
 * la misma condición de aparición) se sigue midiendo, ahora en la hoja. El
 * recorrido completo del lápiz está en `nombre-en-ticket.spec.ts`.
 */
test.describe('D96 → pedido 127 · el nombre del restaurante se edita en el ticket', () => {
  const lapiz = (page: Page) => page.getByRole('dialog', { name: /Ticket ·/ })
    .getByRole('button', { name: 'Editar el nombre del restaurante' });

  test('sin comercio leído: no hay campo en la pantalla; en la hoja, el lápiz y sin la leyenda', async ({ page }) => {
    await hastaComoDividen(page);
    await expect(page.locator('.restaurant-label-card')).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver el ticket' }).click();
    await expect(lapiz(page)).toBeVisible();
    await expect(page.getByText(LEYENDA_NOMBRE, { exact: true })).toHaveCount(0);
    await capturar(page, 'd96-nombre-en-ticket');
  });

  test('el error de validación se sigue mostrando, ahora en la hoja', async ({ page }) => {
    await hastaComoDividen(page);
    await page.getByRole('button', { name: 'Ver el ticket' }).click();
    await lapiz(page).click();
    await page.getByLabel('Nombre del restaurante (opcional)').fill('x'.repeat(201));
    await expect(page.getByText('Usa un nombre de hasta 200 caracteres.', { exact: true })).toBeVisible();
  });

  test('con el comercio leído por el OCR, ni campo ni lápiz', async ({ page }) => {
    await configurarTicketSinQr(page);
    await ingresar(page);
    await page.getByRole('button', { name: 'Escanear', exact: true }).click();
    await sacarFoto(page);
    await expect(page.getByRole('radio', { name: /Pagar el total/ })).toBeVisible();
    await expect(page.getByLabel('Nombre del restaurante (opcional)')).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver el ticket' }).click();
    await expect(page.locator('.ticket-sheet .tk-fold-name')).toBeVisible();
    await expect(lapiz(page)).toHaveCount(0);
  });
});

// D97 · el aviso de Google «otra cuenta»: lo fija `google-aviso-otra-cuenta.spec.ts`.

test.describe('D1167 · Pago y navegación a Mesas y Más', () => {
  test('con los pagos apagados (como en producción): dos accesos iguales y panel del alto de Estadísticas', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
    await ingresar(page);
    await page.getByRole('tab', { name: 'Pago', exact: true }).click();
    const codigo = page.getByRole('button', { name: 'Unirme con código', exact: true });
    const qr = page.getByRole('button', { name: 'Unirme con QR', exact: true });
    await expect(codigo).toBeVisible();
    await expect(qr).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver tarjetas', exact: true })).toHaveCount(0);
    await expect(page.locator('.launch-pair.home-tab-panel > button.launch')).toHaveCount(2);
    const [a, b] = await Promise.all([codigo.boundingBox(), qr.boundingBox()]);
    expect(Math.abs(a!.width - b!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(a!.height - b!.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(a!.y - b!.y), 'lado a lado').toBeLessThanOrEqual(1);
    const panel = await page.locator('.home-tab-panel').boundingBox();
    await capturar(page, 'd99-pago');
    await page.getByRole('tab', { name: 'Estadísticas', exact: true }).click();
    const stats = await page.getByRole('button', { name: 'Ver mis estadísticas', exact: true }).boundingBox();
    expect(Math.abs(stats!.height - panel!.height), 'misma composición que Estadísticas').toBeLessThanOrEqual(1);
  });

  test('con las tarjetas habilitadas, sólo se ofrecen las dos formas de unirse', async ({ page }) => {
    await ingresar(page);
    await page.getByRole('tab', { name: 'Pago', exact: true }).click();
    for (const acceso of ['Ver tarjetas', 'Ver pagos', 'Ver perfil']) {
      await expect(page.getByRole('button', { name: acceso, exact: true })).toHaveCount(0);
    }
    await expect(page.locator('.home-tab-panel').getByRole('button')).toHaveCount(2);
  });

  test('La barra lleva a Mesas', async ({ page }) => {
    await ingresar(page);
    await page.getByRole('tab', { name: 'Pago', exact: true }).click();
    await page.getByRole('button', { name: 'Mesas', exact: true }).click();
    await expect(page).toHaveURL(/:\d+\/mesas$/);
    await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
  });

  test('Más lleva a Configuración', async ({ page }) => {
    await ingresar(page);
    await page.getByRole('tab', { name: 'Pago', exact: true }).click();
    await page.getByRole('button', { name: 'Más', exact: true }).click();
    await expect(page).toHaveURL(/:\d+\/mas$/);
    await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  });
});

// D481 · desde la 0.262.0 lo elegido de una mesa de Mesas se ve en su pantalla del ticket (3b), no en la fila
// desplegada: la regla D100 (plato, «½» y monto en una línea; el «½» en su columna, sólo si alguna línea lo tiene) se
// cumple ahí.
test.describe('D100 · Historial: plato, «½» y monto en una sola línea', () => {
  test('el «½» comparte la línea del nombre y del monto, en columna', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.mis_mesas.v1', 'sin_cobro'));
    await ingresar(page);
    await page.goto('/mesas');
    await abrirMesesDelHistorial(page);
    const mesa = page.locator('.tu-mesa').filter({ hasText: 'Tacos El Güero' });
    // AF-BORRAR-MESAS · la tarjeta tiene además «Eliminar»: el botón de la tarjeta.
    await mesa.locator('button.fila-ticket').click();
    const detalle = page.getByRole('region', { name: 'Lo que elegiste' });
    await expect(detalle).toContainText('Quesadilla');
    const filas = await detalle.locator('.eleccion-fila').evaluateAll((rs) => rs.map((r) => {
      const caja = (sel: string) => {
        const e = r.querySelector(sel);
        if (!e || getComputedStyle(e).display === 'none') return null;
        const b = e.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, left: b.left, centro: (b.top + b.bottom) / 2 };
      };
      return {
        texto: r.textContent,
        frac: caja('.eleccion-fila-frac'),
        nombre: caja('.eleccion-fila-nombre'),
        monto: caja('.eleccion-fila-monto'),
      };
    }));
    const quesadilla = filas.find((f) => f.texto?.includes('Quesadilla'))!;
    expect(quesadilla.frac, JSON.stringify(quesadilla)).not.toBeNull();
    // Misma línea: los centros verticales coinciden.
    expect(Math.abs(quesadilla.frac!.centro - quesadilla.nombre!.centro), JSON.stringify(quesadilla)).toBeLessThanOrEqual(2);
    expect(Math.abs(quesadilla.nombre!.centro - quesadilla.monto!.centro), JSON.stringify(quesadilla)).toBeLessThanOrEqual(2);
    // En columna: todos los nombres empiezan en el mismo x (con porción o sin ella).
    const lefts = new Set(filas.map((f) => Math.round(f.nombre!.left)));
    expect(lefts.size, JSON.stringify(filas)).toBe(1);
    await capturar(page, 'd100-historial');
  });

  test('sin ninguna porción en la mesa, la columna no ocupa lugar', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.mis_mesas.v1', 'muchas'));
    await ingresar(page);
    await page.goto('/mesas');
    const mesa = page.locator('.tu-mesa').filter({ hasText: 'Mesa de prueba 1' }).first();
    // AF-BORRAR-MESAS · la tarjeta tiene además «Eliminar»: el botón de la tarjeta.
    await mesa.locator('button.fila-ticket').click();
    const fila = page.getByRole('region', { name: 'Lo que elegiste' }).locator('.eleccion-fila').first();
    await expect(fila).toBeVisible();
    const m = await fila.evaluate((r) => {
      const c = r.querySelector('.eleccion-fila-casilla')!.getBoundingClientRect();
      const n = r.querySelector('.eleccion-fila-nombre')!.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(r).columnGap);
      return { desdeLaCasilla: n.left - c.right - gap };
    });
    expect(Math.abs(m.desdeLaCasilla), JSON.stringify(m)).toBeLessThanOrEqual(1);
  });
});
