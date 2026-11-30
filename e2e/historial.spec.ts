import { expect, test, type Page } from '@playwright/test';
import { abrirMesaConLink, ingresar } from './_app';
import { enTuMesaConLaLista } from './_mesa';

/**
 * §1.10 · LA ENTRADA "MESAS" ES EL HISTORIAL DE MESAS CERRADAS.
 *
 * Lo que este spec acredita y ningún test sin navegador puede:
 *
 * 1. **La mesa viva no se repite acá.** Era un defecto EN PANTALLA, no
 *    cosmética: el organizador que pagaba su parte veía su mesa dos veces —en
 *    Inicio como abierta y acá abajo de un encabezado de mes, como si hubiera
 *    terminado—. Recién se pudo arreglar con `mesa_status` (v2.42.0).
 * 2. **El acordeón carga el detalle owner-only de MIS pagos.** G-33 cerró con
 *    `GET /account/movements/:id`; no se reconstruye desde el total ni desde
 *    la mesa compartida.
 * 3. **"Abiertas ahora" ya no existe.** Afirmar la ausencia a propósito: lo
 *    rompe alguien "completando" la pantalla de buena fe con la sección que
 *    siempre estuvo ahí.
 */

/**
 * F2-03 (R105) · **el corte se declara ANTES del tramo que lo prueba.**
 *
 * El recorrido abre una mesa con garantía —riel VIVO— y recién después afirma el
 * corte. Desde F2 las dos mitades salen de la misma capability, así que el modo
 * se declara en el medio, con recarga, en vez de recortar el recorrido.
 *
 * ⚠️ **Es lo que evita borrar aserciones.** Con `disabled` desde el arranque no
 * habría paso de garantía y las aserciones que ya existían se caerían con él. La
 * adenda autoriza declarar el modo, no achicar lo que el spec prueba.
 */
async function declararCorteYRecargar(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
  });
  await page.reload();
}

async function abrirMesesDelHistorial(page: Page) {
  // Estos casos comparan los pagos de todos los meses del seed.
  const cerrados = page.locator('.mes-sticky button[aria-expanded="false"]');
  const cantidad = await cerrados.count();
  for (let i = 0; i < cantidad; i++) await cerrados.first().click();
}

test.describe('Historial (§1.10)', () => {
  for (const fixture of [
    { instant: '2026-10-04T01:00:00Z', month: 'septiembre de 2026' },
    { instant: '2026-10-04T07:00:00Z', month: 'octubre de 2026' },
  ]) {
    test('lista las cerradas del seed por mes, sin sección "Abiertas ahora" · ' + fixture.month, async ({ page }) => {
      // D169/CI215: reloj sólo de ESTE contexto, antes de crear el seed.
      // Hace3d es01OctUTC/30SepMX en el primer vector,01OctMX en el segundo.
      // Oráculos explícitos e independientes: no usan reloj/zona del runner ni
      // el formateador de producto para calcular lo que esperan de la pantalla.
      await page.clock.setFixedTime(new Date(fixture.instant));
      // D171: estos dos oráculos históricos son Manual MX explícito; un
      // navegador nuevo ahora sigue la zona del dispositivo, no México implícito.
      await page.addInitScript(() => localStorage.setItem('payme.app.region.v1',
        JSON.stringify({ country: 'MX', timeZone: 'America/Mexico_City' })));
      await ingresar(page);
      await page.goto('/#/mesas');

      await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Volver', exact: true })).toBeVisible();
      await expect(page.getByText('Atajo de demo:', { exact: true })).toHaveCount(0);

      // Se afirma el mes y la pertenencia de la mesa más nueva: las otras dos
      // también son de septiembre y no deben enmascarar un agrupado UTC erróneo.
      await expect(page.getByRole('heading', { name: fixture.month, exact: true })).toBeVisible();
      await abrirMesesDelHistorial(page);
      await expect(page.getByRole('region', { name: fixture.month, exact: true })
        .getByRole('button', { name: /\$224\.25/ })).toBeVisible();

      // Los tres montos del seed, tabulares, uno por mesa.
      await expect(page.getByText('$224.25')).toBeVisible();
      await expect(page.getByText('$418')).toBeVisible();
      await expect(page.getByText('$156.50')).toBeVisible();

      // La ausencia es el spec: la mesa abierta vive en Inicio y esta pantalla
      // no tiene sección de abiertas.
      await expect(page.getByText('Abiertas ahora')).toHaveCount(0);
    });
  }

  for (const device of [
    { zone: 'UTC', firstMonth: 'octubre de 2026' },
    { zone: 'America/Mexico_City', firstMonth: 'septiembre de 2026' },
  ]) {
    test.describe('D171 · Automático nativo en ' + device.zone, () => {
      test.use({ timezoneId: device.zone });
      for (const fixture of [
        { instant: '2026-10-04T01:00:00Z', month: device.firstMonth },
        { instant: '2026-10-04T07:00:00Z', month: 'octubre de 2026' },
      ]) {
        test('agrupa el seed en ' + fixture.month + ' para ' + fixture.instant, async ({ page }) => {
          // Seed hace3d: 01Oct01Z es octubre en UTC y septiembre en CDMX;
          // 01Oct07Z es octubre en ambas. Oráculos literales, no de producto.
          await page.clock.setFixedTime(new Date(fixture.instant));
          await ingresar(page); await page.goto('/#/mesas');
          expect(await page.evaluate(() => new Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(device.zone);
          await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
          await expect(page.getByRole('button', { name: 'Volver', exact: true })).toBeVisible();
          await expect(page.getByText('Atajo de demo:', { exact: true })).toHaveCount(0);
          await expect(page.getByRole('heading', { name: fixture.month, exact: true })).toBeVisible();
          await abrirMesesDelHistorial(page);
          await expect(page.getByRole('region', { name: fixture.month, exact: true })
            .getByRole('button', { name: /\$224\.25/ })).toBeVisible();
          await expect(page.getByText('$224.25')).toBeVisible();
          await expect(page.getByText('$418')).toBeVisible();
          await expect(page.getByText('$156.50')).toBeVisible();
          await expect(page.getByText('Abiertas ahora')).toHaveCount(0);
          // El default automático no escribe una selección ni congela la zona.
          expect(await page.evaluate(() => localStorage.getItem('payme.app.region.v1'))).toBeNull();
        });
      }
    });
  }

  test('el acordeón despliega los consumos propios reales del pago (G-33)', async ({ page }) => {
    await ingresar(page);
    await page.goto('/#/mesas');

    const fila = page.getByRole('button', { name: /\$224\.25/ });
    await expect(fila).toHaveAttribute('aria-expanded', 'false');
    await fila.click();
    await expect(fila).toHaveAttribute('aria-expanded', 'true');

    await expect(page.getByText('Tagliatelle Bolognese', { exact: true })).toBeVisible();
    await expect(page.getByText('$195', { exact: true })).toBeVisible();
    await expect(page.getByText('Propina', { exact: true })).toBeVisible();
    await expect(page.getByText('$29.25', { exact: true })).toBeVisible();
    await expect(page.getByText('No podemos confirmar que sea seguro de mostrar', { exact: false })).toHaveCount(0);

    // Cerrarlo lo repliega de verdad.
    await fila.click();
    await expect(fila).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Tagliatelle Bolognese', { exact: true })).toHaveCount(0);
  });

  test('partes iguales muestra la fracción declarada sin inventar importe por plato', async ({ page }) => {
    await ingresar(page);
    await page.goto('/#/mesas');

    const fila = page.getByRole('button', { name: /\$418/ });
    await fila.click();
    await expect(page.getByText('Omakase', { exact: true })).toBeVisible();
    await expect(page.getByText('Declaraste ⅔', { exact: true })).toBeVisible();
    const detalle = page.locator('.hist-detail').filter({ hasText: 'Omakase' });
    await expect(detalle.locator('.hist-detail-row:not(.hist-detail-tip) .hist-detail-amount')).toHaveCount(0);
    await expect(detalle.getByText('Propina', { exact: true })).toBeVisible();
    await expect(detalle.getByText('$18', { exact: true })).toBeVisible();
    await expect(detalle.getByText('$418', { exact: true })).toHaveCount(0);
  });

  /**
   * El defecto que `mesa_status` vino a matar: una mesa VIVA no puede aparecer
   * abajo de un encabezado de mes como si hubiera terminado.
   *
   * CORTE DEL VIERNES (APP-FE-FRIDAY-NO-PAY-GUARD-02) · la variante original
   * pagaba la parte propia ($241.50) para dejar la mesa `partially_paid` y
   * afirmar que ni el pago ni el código aparecían. Con el checkout cerrado no
   * hay pago que hacer: se recorre hasta la selección —que es donde el flujo
   * termina— y se afirma que la mesa viva sigue sin estar en el historial. La
   * variante con pago vuelve cuando el corte se levante.
   */
  test('la mesa viva (con consumo elegido, sin pago posible) NO aparece en el historial', async ({ page }) => {
    // Listo v2 (Decisión 7, `e0c4889`/`903b6a8`): bajo el corte la selección se
    // guarda por el contrato `payme.app.informative-selections/v2`, y el dueño
    // publica `supported` sólo para mesas en igual SIN garantía (`eligible` en
    // `contract-mirror/services/informativeSelections.js`); el mock lo refleja.
    // Una mesa garantizada vista bajo el corte queda bloqueada a propósito, así
    // que este recorrido abre la mesa como nace en producción con los pagos
    // apagados: sin garantía. El corte se declara antes del alta, sin recarga.
    await page.addInitScript(() => {
      localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
    });
    await ingresar(page);
    const mesa = await abrirMesaConLink(page, { sinGarantia: true });

    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await enTuMesaConLaLista(page);
    await expect(page.getByText('$840')).toBeVisible();

    // 🔴 **F2-03 · el modo se declara sobre la MESA YA ABIERTA, y la primera
    // versión de esto estaba mal.**
    //
    // Lo puse antes, apenas volvía `abrirMesaConLink`, y el recorrido moría con
    // timeout en el `click` de «Continuar». La causa es que ahí todavía se está
    // DENTRO del alta, que es un flujo efímero: la recarga que el seam necesita
    // lo devuelve a «Escanea el ticket» y la pantalla que este test necesita
    // deja de existir. La mesa ya creada sí sobrevive a la recarga.
    //
    // ⚠️ Lo cazó el navegador, no la suite: `typecheck` y los unitarios pasaban
    // con la versión rota adentro.
    await declararCorteYRecargar(page);
    await expect(page.getByText('$840')).toBeVisible();
    await enTuMesaConLaLista(page);

    await page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true }).click();
    // Decisión 90 · el círculo dice «Listo» con o sin pagos: lo que prueba el
    // corte es que no hay pantalla de pago, no el rótulo del círculo.
    await expect(page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pagar mi parte' })).toHaveCount(0);

    await page.goto('/#/mesas');
    await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
    // La pantalla no está vacía ni rota: el seed sigue ahí…
    await expect(page.getByText('$224.25')).toBeVisible();
    // …y MI mesa viva no está.
    await expect(page.getByText(mesa.code)).toHaveCount(0);
  });
});
