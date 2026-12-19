import { expect, test, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';
import { sacarFoto } from './_camara';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';

const viaje = '/viaje/d1000000-0000-4000-8000-000000000001';
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function ir(page: Page, ruta: string) {
  await page.evaluate(u => {
    history.pushState(null, '', u);
    dispatchEvent(new PopStateEvent('popstate'));
  }, ruta);
}

async function iniciar(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    localStorage.setItem('payme.app.mock.viajes.fecha.v1', '2026-10-09T14:20');
  });
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
}

async function pais(page: Page, nombre: string) {
  await page.getByRole('button', { name: /¿A dónde van/ }).click();
  await boton(page, nombre).click();
}

async function elegir(page: Page, codigo: string) {
  await page.getByRole('dialog').getByRole('searchbox').fill(codigo);
  await page.locator('.vjm-opciones button').filter({ hasText: codigo }).first().click();
}

test('Crear viaje · Francia pone euros y Japón conserva la moneda manual', async ({ page }) => {
  await iniciar(page);
  await ir(page, '/viaje-nuevo');
  await page.getByLabel('Nombre del viaje').fill('Costa Azul');
  await pais(page, 'Francia');
  const moneda = page.getByRole('button', { name: /Moneda del viaje/ });
  await expect(moneda).toContainText('EUR');
  await moneda.click();
  await elegir(page, 'USD');
  await pais(page, 'Japón');
  await expect(moneda).toContainText('USD');
  await page.getByPlaceholder('Busca en Amigos o escribe @usuario').fill('sof');
  await boton(page, 'Agregar').first().click();
  await boton(page, 'Crear viaje').click();
  await expect(page).toHaveURL(/\/viaje\/[^/]+$/);
  const destino = await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { destino_pais, moneda } = await api.getViaje(location.pathname.split('/').pop()!);
    return { destino_pais, moneda };
  });
  expect(destino).toEqual({ destino_pais: 'JP', moneda: 'USD' });
  await boton(page, 'Agregar gasto').click();
  await expect(page.locator('#moneda-gasto')).toContainText('USD');
});

for (const width of [320, 390]) for (const n of [1, 2, 3]) {
  test(`Viaje de Mati · ${width} · ${n} moneda(s)`, async ({ page }, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    const moneda = n === 1 ? 'MXN' : 'EUR';
    const signo = n === 1 ? '$' : '€';
    async function medir(nombre: string, selector: string) {
      const filas = page.locator(selector);
      await expect(filas.first()).toBeVisible();
      await page.getByText(/^(Guardamos los cambios|Cargaste el gasto|Compartiste el ticket con el viaje)\.$/).waitFor({ state: 'hidden' });
      await filas.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const fallos = await filas.evaluateAll(elementos => {
        const rects = elementos.map(e => e.getBoundingClientRect());
        return elementos.flatMap((e, i) => {
          const r = rects[i]!;
          const corta = e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && !e.closest('.viaje-burbuja');
          const solapa = rects.slice(0, i).some(a => Math.min(r.right, a.right) - Math.max(r.left, a.left) > 1
            && Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) > 1);
          return corta || solapa || r.x < -1 || r.right > innerWidth + 1
            ? [{ texto: e.textContent, corta, solapa, x: r.x, ancho: r.width }] : [];
        });
      });
      expect(fallos, nombre).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`ES-${width}-${n}-${nombre}.png`), animations: 'disabled' });
    }
    await iniciar(page);
    await ir(page, viaje);
    await expect(page.locator('.vjv-monto-deuda')).toContainText('−$542');
    await page.getByRole('button', { name: /Configuración/ }).click();
    await page.getByRole('button', { name: /Destino y moneda/ }).click();
    if (n > 1) await pais(page, 'Francia');
    await expect(page.getByRole('button', { name: /Moneda del viaje/ })).toContainText(moneda);
    await medir('configurar', '.vjm-opcion');
    if (n > 1) {
      await boton(page, 'Guardar').click();
      await expect(page.getByText('Guardamos los cambios.')).toBeVisible();
    }
    await ir(page, '/mas');
    await ir(page, viaje);
    async function manual(usd: boolean) {
      await boton(page, 'Agregar gasto').click();
      const cambio = page.locator('#moneda-gasto');
      await expect(cambio).toContainText(moneda);
      await page.getByLabel('Descripción', { exact: true }).fill('Café del Sol');
      const campo = page.getByLabel('Monto', { exact: true });
      await campo.fill(usd ? '25' : '12,50');
      if (usd) {
        await cambio.click();
        await elegir(page, 'USD');
        await expect(campo).toHaveValue('25');
        await expect(page.getByText('Cambiaste la moneda de este gasto. El número no se convierte.')).toBeVisible();
      }
      await expect(page.locator('.vjm-resumen')).toHaveText(usd ? 'Total USD 25' : 'Total ' + signo + '12.50');
      await medir(usd ? 'manual-usd' : 'manual', '#moneda-gasto, .vjm-resumen');
      await page.getByRole('button', { name: /^(Listo|Continuar)$/ }).click();
      await expect(page.locator('.vjv-monto').first()).toBeVisible();
    }
    await manual(false);
    if (n > 1) await expect(page.locator('.vjv-totales')).toContainText('€12.50');
    if (n === 3) await manual(true);
    await boton(page, 'Escanear ticket para Cancún 2026').click();
    await sacarFoto(page);
    await expect(page.locator('#moneda-gasto')).toContainText(moneda);
    await page.getByRole('radio', { name: /En partes iguales/ }).click();
    await medir('escaneo', '#moneda-gasto, .vjt-monto--grande');
    await boton(page, 'Compartir con el viaje').click();
    await expect(page.locator('.vjv-monto')).toHaveCount(n);
    if (n > 1) {
      await expect(page.locator('.vjv-totales')).toContainText('€852.50');
      await expect(page.locator('.vjv-monto-deuda')).toContainText('−$542');
    }
    await medir('viaje', '.vjv-monto, .vjv-totales > div');
    await boton(page, 'Ver balance del viaje').click();
    const cafe = page.locator('.vjb-consumo').filter({ hasText: 'Café del Sol' });
    await expect(cafe).toHaveCount(n === 3 ? 2 : 1);
    await expect(cafe.filter({ hasText: signo + '12.50' })).toHaveCount(1);
    if (n === 3) await expect(cafe.filter({ hasText: /USD\s25/ })).toHaveCount(1);
    await medir('consumos', '.vjb-consumo-lugar, .vjb-consumo-monto');
    await page.getByRole('tab', { name: 'Miembros' }).click();
    await expect(page.locator('.vjb-fila').filter({ hasText: 'Tú' }).locator('.vjb-cifra')).toHaveCount(n);
    await medir('miembros', '.vjb-cifra');
    await page.getByRole('tab', { name: 'Consumos' }).click();
    await page.locator('.vjb-consumo').filter({ hasText: 'Tacos El Güero' }).first().click();
    await expect(page.locator('.vjt-total-monto').first()).toContainText(signo);
    await medir('ticket', '.vjt-total-monto');
    await boton(page, 'Corregir ticket').click();
    await expect(page.locator('#moneda-gasto')).toContainText(moneda);
    await medir('corregir', '#moneda-gasto, .vjt-total-monto');
    await ir(page, '/viaje-balance/' + viaje.split('/').pop());
    await cafe.filter({ hasText: signo + '12.50' }).click();
    await boton(page, 'Corregir gasto').click();
    await expect(page.locator('#moneda-gasto')).toContainText(moneda);
    await medir('corregir-manual', '#moneda-gasto');
    await ir(page, '/viajes/abiertos');
    await expect(page.locator('.vjl-fila').filter({ hasText: 'Cancún' }).locator('.vjl-chip')).toHaveCount(n);
    await medir('lista', '.vjl-chip');
    await ir(page, '/home');
    if (n > 1) await expect(page.locator('.viaje-burbuja-monto').first()).toHaveText('€639.37 +' + (n - 1));
    await medir('inicio', '.viaje-burbuja-monto');
    if (n > 1) {
      await ir(page, viaje);
      await page.getByRole('button', { name: /Configuración/ }).click();
      await boton(page, 'Cerrar viaje').click();
      await expect(page.getByLabel('Tipo de cambio de EUR')).toHaveValue('21.3959');
      await expect(page.getByRole('dialog').getByRole('textbox')).toHaveCount(n - 1);
      if (n === 3) await expect(page.getByLabel('Tipo de cambio de USD')).toHaveValue('17.829917');
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar viaje' })).toBeEnabled();
      await expect(boton(page, 'Reintentar')).toHaveCount(0);
      await medir('cierre', '.vjv-hoja-texto');
    }
    await ir(page, '/viaje-nuevo');
    await medir('crear', '.vjm-opcion');
    await page.getByRole('button', { name: /¿A dónde van/ }).click();
    await medir('paises', '.vjm-atajos button');
    await boton(page, 'Francia').click();
    await page.getByRole('button', { name: /Moneda del viaje/ }).click();
    await medir('monedas', '.vjm-opciones button');
  });
}

test('Escaneo sin platos · volver, cargar a mano y corregir sólo la moneda', async ({ page }) => {
  await configurarTicketSinQr(page, { ocr: 'no_items' });
  await iniciar(page);
  await ir(page, viaje);
  await boton(page, 'Escanear ticket para Cancún 2026').click();
  await sacarFoto(page);
  await expect(page.getByRole('alert').filter({ hasText: 'No pudimos leer el ticket' })).toBeVisible();
  await boton(page, 'Volver').click();
  await boton(page, 'Agregar gasto').click();
  await page.getByLabel('Descripción', { exact: true }).fill('Metro');
  await page.getByLabel('Monto', { exact: true }).fill('12,50');
  await page.getByRole('button', { name: /^(Listo|Continuar)$/ }).click();
  await boton(page, 'Ver balance del viaje').click();
  const fila = page.locator('.vjb-consumo').filter({ hasText: 'Metro' });
  await expect(fila).toContainText('$12.50');
  await fila.click();
  await boton(page, 'Corregir gasto').click();
  await page.locator('#moneda-gasto').click();
  await elegir(page, 'EUR');
  await boton(page, 'Guardar').click();
  await expect(page.locator('.vjt-total-monto').first()).toContainText('€12.50');
});

test('Francia · guardar destino y moneda, escaneo sin platos y gasto a mano', async ({ page }, info) => {
  await iniciar(page);
  await ir(page, viaje);
  await page.getByRole('button', { name: /Configuración/ }).click();
  await page.getByRole('button', { name: /Destino y moneda/ }).click();
  await pais(page, 'Francia');
  await expect(page.getByRole('button', { name: /Moneda del viaje/ })).toContainText('EUR');
  await page.screenshot({ path: info.outputPath('Francia-destino.png'), animations: 'disabled' });
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const editar = api.editarViaje;
    api.editarViaje = (id, cambios) => {
      Object.assign(window, { destinoEnviado: cambios });
      return editar(id, cambios);
    };
  });
  await boton(page, 'Guardar').click();
  await expect(page.getByText('Guardamos los cambios.')).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, 'destinoEnviado'))).toEqual({ destino_pais: 'FR', moneda: 'EUR' });
  const id = viaje.split('/').pop()!;
  await ir(page, '/home');
  await ir(page, viaje);
  await expect(boton(page, 'Agregar gasto')).toBeVisible();
  // Una respuesta con cero renglones llega a la pantalla de ticket. Es distinta del error no_items.
  await page.evaluate(async viajeId => {
    const ruta = '/src/screens/viajes/ticketEscaneado.ts';
    const { guardarTicketEscaneado } = await import(/* @vite-ignore */ ruta) as typeof import('../src/screens/viajes/ticketEscaneado');
    guardarTicketEscaneado(viajeId, { items: [], total_cents: 0, mock: true, warnings: [] });
  }, id);
  await ir(page, '/viaje-ticket-nuevo/' + id);
  await expect(page).toHaveURL(new RegExp('/viaje-gasto/' + id + '$'));
  await expect(page.locator('#moneda-gasto')).toContainText('EUR');
  await page.screenshot({ path: info.outputPath('Francia-sin-platos.png'), animations: 'disabled' });
  await page.getByLabel('Descripción', { exact: true }).fill('Metro');
  await page.getByLabel('Monto', { exact: true }).fill('12,50');
  await expect(page.locator('.vjm-resumen')).toHaveText('Total €12.50');
  await page.screenshot({ path: info.outputPath('Francia-manual.png'), animations: 'disabled' });
  await page.getByRole('button', { name: /^(Listo|Continuar)$/ }).click();
  await expect(page.locator('.vjv-totales')).toContainText('€12.50');
  await expect(page.locator('.vjv-monto-deuda')).toContainText('−$542');
  await page.screenshot({ path: info.outputPath('Francia-totales.png'), animations: 'disabled' });
});
