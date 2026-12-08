import { expect, test, type Locator, type Page } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';

const idiomas = {
  es: { unirme: 'Unirme con código', pestañas: ['Cuenta', 'Estadísticas', 'Asociadas'], espera: 'Esperando respuesta' },
  en: { unirme: 'Join with a code', pestañas: ['Account', 'Stats', 'Linked'], espera: 'Waiting for an answer' },
};

async function captura(page: Page, nombre: string) {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/c332-${nombre}.png`, animations: 'disabled' });
}

async function sinDesborde(page: Page) {
  const medidas = await page.evaluate(() => ({
    pagina: document.documentElement.scrollWidth,
    ancho: innerWidth,
    borde: document.querySelector('.unirse-burbuja.unirse')!.getBoundingClientRect().right,
    ultimaCelda: document.querySelector('.unirse-celda:last-of-type')?.getBoundingClientRect().right ?? 0,
  }));
  expect(medidas.pagina).toBeLessThanOrEqual(medidas.ancho);
  expect(medidas.ultimaCelda).toBeLessThanOrEqual(medidas.borde);
}

async function medirFormato(burbuja: Locator) {
  const m = await burbuja.evaluate(el => {
    const tarjeta = document.querySelector('.mounted-card')!;
    const caja = el.getBoundingClientRect();
    const otra = tarjeta.getBoundingClientRect();
    const invitacion = document.querySelector('section[aria-label="Te invitaron"], section[aria-label="You\'ve been invited"]');
    return {
      ancho: el.closest('.home-accesos-mesa')!.getBoundingClientRect().width, otroAncho: otra.width, x: caja.left, otraX: otra.left,
      aire: caja.top - otra.bottom, radio: getComputedStyle(el).borderRadius,
      sombra: getComputedStyle(el).boxShadow, sombraTarjeta: getComputedStyle(tarjeta).boxShadow,
      alto: el.querySelector('button')!.getBoundingClientRect().height,
      aireInvitacion: invitacion ? invitacion.getBoundingClientRect().top - caja.bottom : null,
      antesDeMesa: !!(el.compareDocumentPosition(document.querySelector('[aria-label="Tu mesa abierta"], [aria-label="Your open table"]')!) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(Math.abs(m.ancho - m.otroAncho)).toBeLessThanOrEqual(1);
  expect(Math.abs(m.x - m.otraX)).toBeLessThanOrEqual(1);
  expect(Math.abs(m.aire - 16)).toBeLessThanOrEqual(1);
  expect(m.radio).toBe('22px');
  expect(m.sombraTarjeta).toBe('rgba(16, 30, 59, 0.1) 0px 4px 16px 0px');
  expect(m.sombra).toBe(`rgb(203, 213, 225) 0px 3px 0px 0px, ${m.sombraTarjeta}`);
  expect(m.alto).toBeGreaterThanOrEqual(84);
  expect(m.antesDeMesa).toBe(true);
  expect(m.aireInvitacion).toBeGreaterThanOrEqual(16);
  test.info().annotations.push({ type: 'geometría', description: JSON.stringify(m) });
}

for (const ancho of [375, 390]) {
  for (const idioma of ['es', 'en'] as const) {
    test.describe(`C332 · ${ancho} px · ${idioma}`, () => {
      test.use({ viewport: { width: ancho, height: 844 } });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
      });
      test('burbuja en cada pestaña, formato, orden y estados sin desborde', async ({ page }) => {
        await ingresar(page);
        if (idioma === 'en') {
          await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
          await page.reload();
        }
        const textos = idiomas[idioma];
        const boton = page.getByRole('button', { name: textos.unirme, exact: true });
        for (const [i, pestaña] of textos.pestañas.entries()) {
          await page.getByRole('tab', { name: pestaña, exact: true }).click();
          await expect(boton).toBeVisible();
          await expect(boton).toHaveAttribute('aria-expanded', 'false');
          await expect(boton.locator('.launch-label')).toHaveText(textos.unirme);
          await expect(boton.locator('.launch-ico svg path')).toHaveCount(4);
          await expect(page.locator('section[aria-label="Te invitaron"], section[aria-label="You\'ve been invited"]')).toBeVisible();
          await medirFormato(page.locator('.unirse-burbuja.unirse'));
          await sinDesborde(page);
          await captura(page, `${ancho}-${idioma}-inicio-${i}-cerrada`);
          await boton.click();
          await expect(boton).toHaveAttribute('aria-expanded', 'true');
          await expect(page.locator('.unirse-cuerpo')).toBeVisible();
          await sinDesborde(page);
          await captura(page, `${ancho}-${idioma}-inicio-${i}-abierta`);
          await boton.click();
        }
        await boton.click();
        await page.locator('.unirse-input').fill('12345');
        await page.locator('.unirse-solicitar').click();
        await expect(page.locator('.unirse-espera')).toContainText(textos.espera);
        await sinDesborde(page);
      });

      test('la burbuja queda debajo de la lista desplegada de Viajes', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
        await relojFueraDeLasFechasDeLosViajes(page);
        await ingresar(page);
        if (idioma === 'en') {
          await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
          await page.reload();
        }
        await page.getByRole('tablist').getByRole('tab').last().click();
        const boton = page.getByRole('button', { name: idiomas[idioma].unirme, exact: true });
        await expect(boton).toBeVisible();
        const listas = page.locator('.vj-lanzadores button[aria-pressed]');
        await expect(listas).toHaveCount(2);
        await listas.first().click();
        await expect(page.locator('.vj-inicio-lista')).toBeVisible();
        await captura(page, `${ancho}-${idioma}-inicio-viajes-cerrada`);
        await boton.click();
        await expect(page.locator('.unirse-cuerpo')).toBeVisible();
        await captura(page, `${ancho}-${idioma}-inicio-viajes-abierta`);
        await boton.click();
        await listas.first().click();
        for (const lista of await listas.all()) {
          await lista.click();
          await expect(page.locator('.vj-inicio-lista')).toBeVisible();
          expect(await page.locator('.vj-inicio-lista').evaluate(el =>
            el.getBoundingClientRect().bottom <= document.querySelector('.unirse-burbuja.unirse')!.getBoundingClientRect().top,
          )).toBe(true);
        }
      });

      test('meses iniciales, panel controlado y estado abierto y cerrado', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
        await relojFueraDeLasFechasDeLosViajes(page);
        await ingresar(page);
        if (idioma === 'en') await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
        await page.goto('/mesas');
        const botones = page.locator('h2.mes-sticky button');
        await expect.poll(() => botones.count()).toBeGreaterThan(1);
        for (const [i, boton] of (await botones.all()).entries()) {
          await expect(boton).toHaveAttribute('aria-expanded', String(i === 0));
          const id = await boton.getAttribute('aria-controls');
          expect(id).toBeTruthy();
          const panel = page.locator(`[id="${id}"]`);
          await expect(panel).toHaveCount(1);
          if (i === 0) await expect(panel).toBeVisible();
          else await expect(panel).toBeHidden();
        }
        await captura(page, `${ancho}-${idioma}-mesas-inicial`);
        await botones.first().click();
        await expect(botones.first()).toHaveAttribute('aria-expanded', 'false');
        await captura(page, `${ancho}-${idioma}-mesas-cerrados`);
        await botones.nth(1).click();
        await expect(botones.nth(1)).toHaveAttribute('aria-expanded', 'true');
        await captura(page, `${ancho}-${idioma}-mesas-segundo-abierto`);
      });
    });
  }
}

test('el teclado llega a la burbuja y muestra el anillo al abrir con Enter y cerrar con Espacio', async ({ page }) => {
  await ingresar(page);
  const ultimo = page.locator('.mounted-card button:visible').last();
  await ultimo.focus();
  await page.keyboard.press('Tab');
  const boton = page.getByRole('button', { name: 'Unirme con código', exact: true });
  await expect(boton).toBeFocused();
  expect(await boton.evaluate(el => el.matches(':focus-visible'))).toBe(true);
  await expect(boton).toHaveCSS('outline-style', 'solid');
  await expect(boton).toHaveCSS('outline-width', '2px');
  await expect(boton).toHaveCSS('outline-offset', '-2px');
  await page.keyboard.press('Enter');
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  await expect(boton).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.unirse-cuerpo')).toBeHidden();
  await irEnLaApp(page, '/mesas');
  await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
  await expect(boton).toHaveCount(0);
});

test('meses con teclado, recuerdo al volver, reinicio al recargar y movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await irEnLaApp(page, '/mesas');
  const botones = page.locator('h2.mes-sticky button');
  const primero = botones.first();
  const segundo = botones.nth(1);
  await expect(segundo).toBeVisible();
  await primero.click();
  await expect(primero).toHaveAttribute('aria-expanded', 'false');
  await primero.press('Tab');
  await expect(segundo).toBeFocused();
  const panel = page.locator(`[id="${await segundo.getAttribute('aria-controls')}"]`);
  await expect(segundo.locator('svg')).toHaveCSS('transform', 'none');
  await segundo.press('Enter');
  await expect(panel).toBeVisible();
  await expect(segundo.locator('svg')).toHaveCSS('transform', 'matrix(-1, 0, 0, -1, 0, 0)');
  await expect(segundo.locator('svg')).toHaveCSS('transition-duration', '0s');
  await segundo.press('Space');
  await expect(panel).toBeHidden();
  await segundo.press('Space');
  await irEnLaApp(page, '/home');
  await expect(page.locator('.unirse-burbuja.unirse')).toBeVisible();
  await irEnLaApp(page, '/mesas');
  await expect(primero).toHaveAttribute('aria-expanded', 'false');
  await expect(segundo).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(primero).toHaveAttribute('aria-expanded', 'true');
  await expect(segundo).toHaveAttribute('aria-expanded', 'false');
});

test('cada mes tiene 44 filas táctiles enteras en su ancho', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await irEnLaApp(page, '/mesas');
  const botones = page.locator('h2.mes-sticky button');
  await expect.poll(() => botones.count()).toBeGreaterThan(1);
  for (const boton of await botones.all()) {
    const filas = await boton.evaluate(async el => {
      el.scrollIntoView({ block: 'center' });
      await new Promise(requestAnimationFrame);
      const r = el.getBoundingClientRect();
      const xs = [Math.ceil(r.left) + 1, Math.floor(r.left + r.width / 2), Math.floor(r.right) - 1];
      let seguidas = 0;
      let maximo = 0;
      for (let y = Math.ceil(r.top); y < r.bottom; y++) {
        const activa = xs.every(x => document.elementFromPoint(x, y)?.closest('button') === el);
        seguidas = activa ? seguidas + 1 : 0;
        maximo = Math.max(maximo, seguidas);
      }
      return { mes: el.textContent, alto: r.height, filas: maximo };
    });
    test.info().annotations.push({ type: 'zona efectiva', description: JSON.stringify(filas) });
    expect(filas.filas, filas.mes!).toBeGreaterThanOrEqual(44);
  }
});

test('vaciar la cuenta reinicia sólo al mes más reciente, en Mesas y al volver', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await irEnLaApp(page, '/mesas');
  const meses = page.locator('h2.mes-sticky button');
  await expect(meses.nth(1)).toBeVisible();
  const iniciales = Array.from({ length: await meses.count() }, (_, i) => String(i === 0));
  const estados = () => meses.evaluateAll(botones => botones.map(b => b.getAttribute('aria-expanded')));
  await expect.poll(estados).toEqual(iniciales);
  await meses.nth(1).click();
  await expect(meses.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await page.evaluate(async () => {
    const ruta = '/src/api/ultimoVisto.ts';
    const { ultimoVisto } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/ultimoVisto');
    ultimoVisto.vaciar();
  });
  await expect.poll(estados).toEqual(iniciales);
  await irEnLaApp(page, '/home');
  await expect(page.locator('.unirse-burbuja.unirse')).toBeVisible();
  await irEnLaApp(page, '/mesas');
  await expect.poll(estados).toEqual(iniciales);
});

test('Sin fecha primero queda cerrado y abre el mes fechado más reciente', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.mis_mesas.v1', 'sin_cobro'));
  await ingresar(page);
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/index');
    const original = api.getMyMesas.bind(api);
    api.getMyMesas = async (...args) => {
      const pagina = await original(...args);
      const sinFecha = pagina.mesas.find(m => m.code === 'PA-6604');
      const reciente = pagina.mesas.find(m => m.code === 'PA-7310');
      if (!sinFecha || !reciente) throw new Error('Faltan las dos mesas sintéticas');
      return { ...pagina, mesas: [{ ...sinFecha, createdAt: null }, { ...reciente, createdAt: '2032-04-16T12:00:00Z' }] };
    };
  });
  await irEnLaApp(page, '/mesas');
  const boton = page.getByRole('button', { name: 'Sin fecha', exact: true });
  const meses = page.locator('h2.mes-sticky button');
  await expect(meses.first()).toHaveText('Sin fecha');
  await expect(meses.nth(1)).toContainText(/abril.*2032/i);
  await expect(meses.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await expect(boton).toBeEnabled();
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  const panel = page.locator(`[id="${await boton.getAttribute('aria-controls')}"]`);
  await expect(panel).toBeHidden();
  await boton.click();
  await expect(panel).toBeVisible();
});

test('Pagos conserva su encabezado pegajoso y las filas visibles de la base', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await ingresar(page);
  await irEnLaApp(page, '/pagos');
  const mes = page.locator('h2.mes-sticky').first();
  await expect(mes).toBeVisible();
  await expect(mes.locator('button')).toHaveCount(0);
  const medidas = await mes.evaluate(el => {
    const cs = getComputedStyle(el);
    return { alto: el.getBoundingClientRect().height, posicion: cs.position, top: cs.top, capa: cs.zIndex,
      margen: cs.margin, relleno: cs.padding, fondo: cs.backgroundColor, color: cs.color, fuente: cs.fontFamily,
      tamano: cs.fontSize, peso: cs.fontWeight, interlineado: cs.lineHeight, espacio: cs.letterSpacing, caja: cs.textTransform };
  });
  expect(medidas).toEqual({ alto: 32.796875, posicion: 'sticky', top: '0px', capa: '2',
    margen: '16px 0px 8px', relleno: '8px 0px', fondo: 'rgb(244, 247, 250)', color: 'rgb(81, 97, 122)',
    fuente: '"Plus Jakarta Sans", "DM Sans", sans-serif', tamano: '12px', peso: '700', interlineado: '16.8px',
    espacio: '0.96px', caja: 'uppercase' });
  await expect(page.locator('.pago-row').first()).toBeVisible();
  test.info().annotations.push({ type: 'Pagos', description: JSON.stringify(medidas) });
});
