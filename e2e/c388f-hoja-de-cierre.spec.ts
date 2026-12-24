import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';

const id = 'd1000000-0000-4000-8000-000000000001';
const seam = 'payme.app.mock.viajes.cambio.v1';

async function iniciar(page: Page, idioma: string, monedas: string[], modo: string) {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    localStorage.setItem('payme.app.mock.latencia.v1', '0');
  });
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await page.evaluate(async ({ id, idioma, monedas, modo, seam }) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const v = await api.getViaje(id);
    for (const moneda of monedas) {
      await api.cargarGastoDeViaje(id, { descripcion: 'Metro', monto_cents: 1150, moneda,
        presentes: v.miembros.map(m => m.id), idempotency_key: 'cambio-ejemplo-' + moneda });
    }
    localStorage.setItem('payme.app.idioma.v1', idioma);
    localStorage.setItem(seam, modo);
  }, { id, idioma, monedas, modo, seam });
  await page.goto('/viaje/' + id);
  await page.getByRole('button', { name: idioma === 'es' ? 'Configuración del viaje' : 'Trip settings' }).click();
  await page.getByRole('button', { name: idioma === 'es' ? 'Cerrar viaje' : 'Close trip', exact: true }).click();
}

async function medir(page: Page, info: TestInfo, escena: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  // Mientras la hoja se desplaza, el alto transformado puede medir 43,99997 px en lugar de 44.
  await page.evaluate(async () => {
    const hoja = document.querySelector('.sheet.vjv-sheet');
    if (hoja) await Promise.all(hoja.getAnimations().map(animacion => animacion.finished));
  });
  const filas = page.locator('.vj-cambio, .vjv-hoja-botones button');
  const errores = await filas.evaluateAll(nodos => {
    const rects = nodos.map(el => el.getBoundingClientRect());
    return nodos.flatMap((el, i) => {
      const r = rects[i]!;
      const solapa = rects.slice(0, i).some(a => Math.min(r.right, a.right) - Math.max(r.left, a.left) > 1
        && Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) > 1);
      const corte = [el, ...el.querySelectorAll('input, label, p, span')].some(n => {
        const b = n.getBoundingClientRect();
        return b.left < -1 || b.right > innerWidth + 1 || n.scrollWidth > n.clientWidth + 1
          || (n.tagName === 'INPUT' && b.height < 44);
      });
      return solapa || corte ? [{ i, solapa, corte }] : [];
    });
  });
  expect(errores).toEqual([]);
  await page.screenshot({ path: info.outputPath(escena + '.png'), animations: 'disabled', caret: 'initial' });
}

for (const idioma of ['es', 'en']) for (const width of [320, 390]) {
  const es = idioma === 'es';
  const prefijo = idioma + '-' + width + '-';
  for (const caso of ['eur', 'dos', 'sin_bce']) {
    test(prefijo + caso, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await iniciar(page, idioma, caso === 'dos' ? ['USD', 'EUR'] : ['EUR'], caso === 'dos' ? '422' : caso);
      const hoja = page.getByRole('dialog');
      const cerrar = hoja.getByRole('button', { name: es ? 'Cerrar viaje' : 'Close trip', exact: true });
      const eur = hoja.getByLabel(es ? 'Tipo de cambio de EUR' : 'EUR exchange rate');
      await expect(eur).toHaveValue(caso === 'sin_bce' ? '' : '21.3959');
      if (caso === 'sin_bce') {
        await expect(hoja).toContainText(es ? 'Escríbelo tú.' : 'Enter it yourself.');
        await expect(cerrar).toBeDisabled();
        await medir(page, info, prefijo + caso);
        await eur.fill('20,5');
        await expect(cerrar).toBeEnabled();
        return;
      }
      await expect(cerrar).toBeEnabled();
      await expect(hoja).toContainText(es ? 'BCE del 18 dic 2026.' : 'ECB exchange rate of Dec 18, 2026.');
      await medir(page, info, prefijo + caso);
      if (caso === 'eur') return;
      const usd = hoja.getByLabel(es ? 'Tipo de cambio de USD' : 'USD exchange rate');
      await expect(usd).toHaveValue('17.829917');
      await expect(hoja).toContainText(es ? 'calculado con el euro.' : 'calculated via the euro.');
      await usd.fill('20,5');
      await expect(usd).toBeFocused();
      await expect(hoja).toContainText(es ? 'Manual (editado)' : 'Manual (edited)');
      await medir(page, info, prefijo + 'editado');
      // La hoja descarta el doble toque de apertura durante 350 ms.
      await page.waitForTimeout(360);
      await cerrar.click();
      await expect(hoja).toContainText(es ? 'Algo cambió en el viaje.' : 'Something changed in the trip.');
      await expect(usd).toHaveValue('20,5');
      await page.waitForTimeout(360);
      await cerrar.click();
      const tarjeta = page.locator('.vj-card.vj-cambio');
      await expect(tarjeta).toContainText('1 USD = $20.5 MXN');
      await expect(tarjeta).toContainText('1 EUR = $21.3959 MXN');
      await expect(tarjeta).toContainText('Manual');
      await tarjeta.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await medir(page, info, prefijo + 'esperando');
    });
  }
}

for (const idioma of ['es', 'en']) for (const width of [320, 390]) for (const moneda of ['EUR', 'MXN']) {
  test(`C388G cerrado ${moneda} ${width} ${idioma}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.addInitScript(() => {
      localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
      localStorage.setItem('payme.app.mock.latencia.v1', '0');
    });
    await relojFueraDeLasFechasDeLosViajes(page);
    await ingresar(page);
    const estado = await page.evaluate(async ({ id, moneda, idioma }) => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const mock = '/src/api/mock/viajes.ts';
      const { olvidarViajesMockParaTests } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/viajes');
      const viaje = await api.getViaje(id);
      const clave = 'payme.app.mock.viajes.estado.v1';
      const datos: import('../src/api/mock/viajes').EstadoViajesMock = JSON.parse(localStorage.getItem(clave)!);
      const ejemplo = datos.viajes.find(v => v.id === id)!;
      ejemplo.tickets = [];
      ejemplo.moneda = moneda;
      ejemplo.fecha_desde = null;
      ejemplo.fecha_hasta = null;
      ejemplo.nombre = moneda === 'EUR' ? 'Madrid' : 'Oaxaca';
      localStorage.setItem(clave, JSON.stringify(datos));
      olvidarViajesMockParaTests();
      const presentes = viaje.miembros.map(m => m.id);
      await api.cargarGastoDeViaje(id, { descripcion: 'Metro', monto_cents: 5000, moneda, presentes,
        pagadores: presentes.map(miembro_id => ({ miembro_id })), idempotency_key: 'resumen-ejemplo-1' });
      const cerrado = await api.cerrarViaje(id, moneda === 'EUR' ? [{ moneda, tasa: '20.5' }] : undefined);
      localStorage.setItem('payme.app.idioma.v1', idioma);
      return [cerrado.estado, cerrado.transferencias.length];
    }, { id, moneda, idioma });
    expect(estado).toEqual(['cerrado', 0]);
    await page.goto('/viaje-cerrado/' + id);
    const total = moneda === 'EUR' ? '$256.25' : '$12.50';
    await expect(page.locator('.vjd-resumen dd')).toHaveText([total, total]);
    await expect(page.locator('.vjd-tipo-monto')).toHaveText(total);
    await expect(page.locator('.vjd-lugar-nombre')).toHaveText('Metro');
    await expect(page.locator('.vjd-lugar-monto')).toHaveText(moneda === 'EUR' ? '€12.50' : '$12.50');
    await expect(page.locator('.vj-cambio')).toHaveCount(moneda === 'EUR' ? 1 : 0);
    await expect(page.locator('.vjd-fila--total dt')).toHaveText(idioma === 'es' ? 'Consumiste' : 'You consumed');
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.locator('.vjd-resumen').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    // En el teléfono chico, deja la fila del lugar por encima del botón central de la barra.
    if (width === 320) await page.locator('.vj-scroll').evaluate(el => el.scrollBy({ top: 10, behavior: 'instant' }));
    await expect(page.locator('.vjd-lugar-monto')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.vjd-fila--total dd')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath(`cerrado-${moneda}-${width}-${idioma}.png`), animations: 'disabled' });
  });
}
