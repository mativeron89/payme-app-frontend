import { expect, test, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';

/**
 * AF-CACHE-Y-AJUSTES-1010-20261010 · D255 · los ajustes que pidió Mati al
 * probar 0.233.0 en su iPhone (tramo 1), medidos en el navegador: lo que el
 * CSS hace, no lo que dice. A 375 de ancho, como el plan.
 *
 * 🔴 Lo que esto NO prueba: el rebote del iPhone al arrastrar (punto 5) no
 * existe en Chromium; acá se lee que el scroll no rebote (`overscroll-behavior`)
 * en toda pantalla con pestañas. Si la burbuja ya no se parte lo dice el iPhone
 * de Mati (D63).
 */
const CANCUN = 'd1000000-0000-4000-8000-000000000001';

async function conViajes(page: Page): Promise<void> {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  // D276-1 · el día de la corrida no decide a dónde va «Nueva» (`_app.ts`).
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
}

async function ir(page: Page, ruta: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState(null, '', u);
    dispatchEvent(new PopStateEvent('popstate'));
  }, ruta);
}

const caja = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

test.describe('D255 · tramo 1', () => {
  test('🔴 2 · Viajes: lo elegido llena su parte de la tarjeta, sin espacio con las otras, y en negrita', async ({ page }) => {
    await conViajes(page);
    await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
    // D266 · «Crear viaje» abre el alta y no lleva `aria-pressed`. D302 · se eligen «Próximos» (la del medio) y
    // «Cerrados» (la última).
    await expect(page.locator('button.vj-lanzador').nth(0)).not.toHaveAttribute('aria-pressed', /.*/);
    for (const i of [1, 2]) {
      await page.locator('button.vj-lanzador').nth(i).click();
      await expect(page.locator('button.vj-lanzador').nth(i)).toHaveAttribute('aria-pressed', 'true');
      const m = await page.evaluate((elegido) => {
        const tarjeta = document.querySelector('.mounted-card')!.getBoundingClientRect();
        const [a, b, c] = [...document.querySelectorAll('button.vj-lanzador')].map((x) => x.getBoundingClientRect());
        const e = document.querySelectorAll('button.vj-lanzador')[elegido]!;
        const cs = getComputedStyle(e);
        return {
          tarjeta: { izq: tarjeta.left, der: tarjeta.right, abajo: tarjeta.bottom, arriba: tarjeta.top },
          a: { izq: a!.left, der: a!.right, arriba: a!.top, abajo: a!.bottom },
          b: { izq: b!.left, der: b!.right, arriba: b!.top, abajo: b!.bottom },
          c: { izq: c!.left, der: c!.right, arriba: c!.top, abajo: c!.bottom },
          radioIzq: cs.borderBottomLeftRadius,
          radioDer: cs.borderBottomRightRadius,
          radioTarjeta: getComputedStyle(document.querySelector('.mounted-card')!).borderBottomLeftRadius,
          bordeAncho: cs.borderTopWidth,
          sombra: cs.boxShadow,
          fondo: cs.backgroundColor,
          negrita: [...document.querySelectorAll('.vj-lanzador .launch-label')].map((x) => getComputedStyle(x).fontWeight),
        };
      }, i);
      // Sin espacio entre las tres, y las de las puntas llegan a los bordes de la tarjeta.
      expect(m.a.der).toBe(m.b.izq);
      expect(m.b.der).toBe(m.c.izq);
      expect(m.a.izq).toBe(m.tarjeta.izq);
      expect(m.c.der).toBe(m.tarjeta.der);
      expect(m.a.abajo).toBe(m.tarjeta.abajo);
      expect(m.a.arriba).toBe(m.tarjeta.arriba);
      // El recuadro sigue la esquina de la tarjeta (la última, la de abajo a la derecha; la del medio no tiene esquina),
      // sin borde propio.
      expect([m.radioIzq, m.radioDer]).toEqual(i === 2 ? ['0px', m.radioTarjeta] : ['0px', '0px']);
      expect(m.bordeAncho).toBe('0px');
      expect(m.sombra).toContain('inset');
      expect(m.fondo).toBe('rgb(228, 247, 248)');
      expect(m.negrita).toEqual(['700', '700', '700']);
      // Elegir la otra la deselecciona: al volver a tocar se cierra.
      await page.locator('button.vj-lanzador').nth(i).click();
    }
  });

  test('🔴 3 · Balance: las pestañas en la cabecera, pegadas a la tarjeta; logo y «Volver» donde están en el viaje', async ({ page }) => {
    await conViajes(page);
    await ir(page, `/viaje/${CANCUN}`);
    await expect(page.getByText('Ver balance del viaje', { exact: true })).toBeVisible();
    const enElViaje = { logo: await caja(page, 'header.hdr .hdr-mark'), volver: await caja(page, 'header.hdr .hdr-back') };
    await page.getByText('Ver balance del viaje', { exact: true }).click();
    const consumos = page.locator('header.hdr').getByRole('tab', { name: 'Consumos', exact: true });
    await expect(consumos).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Balance' })).toHaveCount(0);
    await expect(page.locator('.hdr-tabbed.hdr-con-volver > .hdr-row:first-child')).toHaveCount(1);
    const tab = await consumos.boundingBox();
    const tarjeta = await caja(page, '.mounted-card');
    expect(Math.abs(tarjeta.y - (tab!.y + tab!.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(tarjeta.x - tab!.x)).toBeLessThanOrEqual(1);
    expect(await caja(page, 'header.hdr .hdr-mark')).toEqual(enElViaje.logo);
    expect(await caja(page, 'header.hdr .hdr-back')).toEqual(enElViaje.volver);
    // A medias: cada pestaña, la mitad de la fila.
    const miembros = await page.locator('header.hdr').getByRole('tab', { name: 'Miembros', exact: true }).boundingBox();
    expect(Math.abs(miembros!.width - tab!.width)).toBeLessThanOrEqual(1);
    await page.locator('header.hdr').getByRole('tab', { name: 'Miembros', exact: true }).click();
    await expect(page.locator('.mounted-card.seam-right')).toBeVisible();
  });

  test('🔴 5 · sin rebote en toda pantalla con pestañas en la cabecera; el viaje, sin pestañas, como siempre', async ({ page }) => {
    await conViajes(page);
    const rebote = () => page.evaluate(() => getComputedStyle(document.querySelector('.scroll')!).overscrollBehaviorY);
    expect(await rebote()).toBe('none');
    await page.getByRole('button', { name: /^Amigos/ }).click();
    await expect(page.getByRole('button', { name: 'Nuevo amigo' })).toBeVisible();
    expect(await rebote()).toBe('none');
    await ir(page, `/viaje-balance/${CANCUN}`);
    await expect(page.getByRole('tab', { name: 'Consumos', exact: true })).toBeVisible();
    expect(await rebote()).toBe('none');
    await ir(page, `/viaje/${CANCUN}`);
    await expect(page.getByText('Ver balance del viaje', { exact: true })).toBeVisible();
    expect(await rebote()).toBe('auto');
  });

  test('🔴 7 · el viaje: monto centrado; «Qué visitar» entre «Ver balance» y «Notas», y «Configuración» en el engranaje de la tarjeta (D297); «Cerrar viaje» rojo clarito y el pie arriba del círculo, ahora en Configuración (D279)', async ({ page }) => {
    await conViajes(page);
    // Alto, para que sobre lugar y el pie se vea abajo.
    await page.setViewportSize({ width: 375, height: 1000 });
    await ir(page, `/viaje/${CANCUN}`);
    await expect(page.getByText('Ver balance del viaje', { exact: true })).toBeVisible();
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const titulo = r('.title-card'); const monto = r('.vjv-monto'); const miembros = r('.vjv-miembros');
      return {
        arriba: monto.top - titulo.bottom,
        abajo: miembros.top - monto.bottom,
        balance: r('.vjv-ver-balance'),
        // D297 · 0.245.1: la fila «Configuración» pasó al engranaje de la tarjeta de título.
        filasDeConfiguracion: document.querySelectorAll('.vjv-configuracion').length,
        engranajes: document.querySelectorAll('.title-card .vjv-titulo-engranaje').length,
        visitar: r('.visita-fila'),
        notas: r('.visita-fila + .nts-fila'),
        hayCerrar: document.querySelectorAll('.vjv-cerrar, .vjv-salir').length,
      };
    });
    expect(Math.abs(m.arriba - m.abajo)).toBeLessThanOrEqual(2);
    expect(m.visitar.top).toBeGreaterThan(m.balance.bottom);
    expect(m.visitar.top - m.balance.bottom).toBeLessThanOrEqual(16);
    expect(m.notas.top).toBeGreaterThan(m.visitar.bottom);
    expect(m.notas.top - m.visitar.bottom).toBeLessThanOrEqual(16);
    expect([m.filasDeConfiguracion, m.engranajes]).toEqual([0, 1]);
    // D279 · en la pantalla del viaje ya no están: van en Configuración.
    expect(m.hayCerrar).toBe(0);
    await page.getByRole('button', { name: 'Configuración' }).click();
    await expect(page.getByRole('heading', { name: 'Configuración', level: 1 })).toBeVisible();
    const c = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return {
        ultimo: r('.vjcfg-viaje'),
        cerrar: r('.vjv-cerrar'),
        salir: r('.vjv-salir'),
        circulo: r('.appbar-fab'),
        fondoCerrar: getComputedStyle(document.querySelector('.vjv-cerrar')!).backgroundColor,
        colorCerrar: getComputedStyle(document.querySelector('.vjv-cerrar')!).color,
      };
    });
    for (const selector of ['.vjv-cerrar', '.vjv-salir']) {
      const boton = page.locator('.vjv-pie-abierto ' + selector);
      await expect(boton).toHaveCSS('box-shadow', /0px 3px 0px 0px/);
      expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(boton).toHaveCSS('text-decoration-line', 'none');
    }
    // El pie va abajo: lo que sobra queda entre la última tarjeta y «Cerrar viaje».
    expect(c.cerrar.top - c.ultimo.bottom).toBeGreaterThan(60);
    expect(c.salir.top).toBeGreaterThan(c.cerrar.bottom);
    // Un poco por encima de la barra: 12 sobre el círculo.
    expect(Math.round(c.circulo.top - c.salir.bottom)).toBe(12);
    expect(c.fondoCerrar).toBe('rgb(254, 242, 242)');
    expect(c.colorCerrar).toBe('rgb(180, 70, 47)');
  });

  test('🔴 8 · Configuración: agregar a un amigo lo invita en el acto; quien ya está va sin «Agregar»; «Volver» regresa al viaje', async ({ page }) => {
    await conViajes(page);
    await ir(page, `/viaje/${CANCUN}`);
    await page.getByRole('button', { name: 'Configuración' }).click();
    await expect(page.getByRole('heading', { name: 'Configuración', level: 1 })).toBeVisible();
    // Un solo título: sin el nombre del viaje debajo.
    await expect(page.locator('.title-card')).toHaveText('Configuración');
    expect(page.url()).toMatch(new RegExp(`/viaje/${CANCUN}$`));
    const buscar = page.getByLabel('Busca en Amigos o escribe @usuario', { exact: true });
    await buscar.fill('sofi');
    const sofia = page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' });
    await sofia.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByText('Le mandamos la invitación a Sofía Fernández.', { exact: true })).toBeVisible();
    // Ya invitada (con su @ en la respuesta): «Ya están en el viaje», sin botón.
    await expect(page.getByText('Ya están en el viaje', { exact: true })).toBeVisible();
    await expect(page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' }).getByRole('button')).toHaveCount(0);
    // Sin buscar: entre los invitados, que faltan aceptar.
    await buscar.fill('');
    await expect(page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' })).toContainText('Falta que acepte');
    // Al volver a entrar, igual: lo dice el viaje, no la memoria de la pantalla.
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await page.getByRole('button', { name: 'Configuración' }).click();
    await page.getByLabel('Busca en Amigos o escribe @usuario', { exact: true }).fill('sofi');
    await expect(page.getByText('Ya están en el viaje', { exact: true })).toBeVisible();
    await expect(page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' }).getByRole('button')).toHaveCount(0);
    // Tramo 2: cada fila conserva su editor y su lugar en la tarjeta.
    const filas = page.locator('button.vjcfg-fila');
    await expect(filas).toHaveCount(4);
    await expect(filas.locator('.vjcfg-fila-rotulo')).toHaveText(['Nombre y fechas', 'Destino y moneda', 'Color', 'Foto']);
    for (const b of await filas.all()) await expect(b).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await expect(page.getByText('Ver balance del viaje', { exact: true })).toBeVisible();
    expect(page.url()).toMatch(new RegExp(`/viaje/${CANCUN}$`));
  });
});
