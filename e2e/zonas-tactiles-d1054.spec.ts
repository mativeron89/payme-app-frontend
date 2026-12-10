import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirMesaConLink, ingresar, irEnLaApp } from './_app';

// El servidor móvil de CI entrega una hoja de Vite por import. Al desactivar
// sólo ésta, el mismo componente, idioma, tipografía y viewport dan la base.
async function sistema(page: Page, activo: boolean) {
  await page.evaluate(activo => {
    const estilo = document.querySelector<HTMLStyleElement>('style[data-vite-dev-id$="/ux-ui-sistema.css"]');
    if (!estilo?.sheet) throw new Error('Falta la hoja de C334A');
    estilo.sheet.disabled = !activo;
  }, activo);
}

async function medirCaja(el: Locator) {
  await expect(el).toBeVisible();
  return el.evaluate(e => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
}

async function registrar(nombre: string, datos: unknown) {
  await test.info().attach(nombre, { body: JSON.stringify(datos), contentType: 'application/json' });
}

async function zona(el: Locator, arriba: number, abajo: number, costados = 0) {
  await el.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await sistema(el.page(), false);
  const antes = await medirCaja(el);
  await sistema(el.page(), true);
  const despues = await medirCaja(el);
  expect(despues).toEqual(antes);

  const medida = await el.evaluate((e, { arriba, abajo, costados }) => {
    const r = e.getBoundingClientRect();
    const centroX = Math.round(r.x + r.width / 2);
    const centroY = Math.round(r.y + r.height / 2);
    const recibe = (x: number, y: number) => e.contains(document.elementFromPoint(x, y));
    function recorrer(desde: number, hasta: number, contiene: (p: number) => boolean) {
      const puntos: number[] = [];
      for (let p = Math.floor(desde) - 2; p <= Math.ceil(hasta) + 2; p++) {
        if (contiene(p)) puntos.push(p);
      }
      return { total: puntos.length, primero: puntos.at(0), ultimo: puntos.at(-1) };
    }
    const filas = recorrer(r.top - arriba, r.bottom + abajo, y => recibe(centroX, y));
    const ancho = (y: number) => recorrer(r.left - costados, r.right + costados, x => recibe(x, y));
    const css = getComputedStyle(e);
    // El bloque de posicionamiento del ::after es el interior del borde.
    const anchoFranja = r.width + 2 * costados - (costados ? 0 :
      parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth));
    return {
      filas, columnas: ancho(centroY), anchoFranja, idioma: e.matches('.lang-btn'),
      franjas: [ancho(Math.ceil(r.top) - 1), ...(abajo ? [ancho(Math.ceil(r.bottom))] : [])],
    };
  }, { arriba, abajo, costados });
  await registrar(await el.getAttribute('class') ?? 'control', { antes, despues, ...medida });
  expect(medida.filas.total, 'filas táctiles efectivas').toBeGreaterThanOrEqual(44);
  expect(medida.columnas.total, 'columnas táctiles efectivas').toBeGreaterThanOrEqual(
    medida.idioma ? Math.floor(antes.width) : 44,
  );
  // El último píxel visible de la pestaña puede quedar debajo de la tarjeta.
  // El comienzo de la extensión sí debe coincidir con el borde previsto.
  expect(Math.abs(medida.filas.primero! - (antes.y - arriba))).toBeLessThan(1);
  expect(medida.filas.ultimo!).toBeLessThan(Math.ceil(antes.y + antes.height + abajo) + 1);
  for (const franja of medida.franjas) {
    expect(franja.total, 'ancho efectivo de la franja').toBeGreaterThanOrEqual(Math.floor(medida.anchoFranja));
    expect(franja.total).toBeLessThanOrEqual(Math.ceil(medida.anchoFranja) + 1);
    expect(franja.ultimo! - franja.primero! + 1, 'franja continua').toBe(franja.total);
  }
}

async function posicionBuscador(fila: Locator) {
  const lupa = await medirCaja(fila.locator('svg'));
  const texto = await fila.locator('input').evaluate(e => {
    const r = e.getBoundingClientRect();
    const css = getComputedStyle(e);
    return {
      x: r.x + parseFloat(css.borderLeftWidth) + parseFloat(css.paddingLeft),
      centroY: r.y + r.height / 2,
    };
  });
  return { lupa, texto };
}

async function buscador(page: Page, alto = 46) {
  const fila = page.locator('.social-search:visible').first();
  const campo = fila.locator('input');
  await fila.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await sistema(page, false);
  const antes = await medirCaja(fila);
  const contenidoBase = await posicionBuscador(fila);
  await sistema(page, true);
  const despues = await medirCaja(fila);
  const contenido = await posicionBuscador(fila);
  await registrar('buscador', { antes, despues, contenidoBase, contenido });
  expect(contenido.lupa, 'posición de la lupa').toEqual(contenidoBase.lupa);
  expect(contenido.texto, 'posición del texto').toEqual(contenidoBase.texto);
  await expect(fila.locator('svg')).toHaveCSS('pointer-events', 'none');
  await campo.evaluate(e => e.blur());
  const { lupa } = contenido;
  await page.mouse.click(Math.round(lupa.x + lupa.width / 2), Math.round(lupa.y + lupa.height / 2));
  await expect(campo).toBeFocused();
  expect(despues).toEqual(antes);
  expect(despues.height).toBe(alto);
  // Las esquinas del panel son redondas. Tocamos los rellenos visibles de los
  // laterales a media altura y el relleno superior sobre el eje del campo.
  const puntos = [[6, alto / 2], [despues.width / 2, 3], [despues.width - 6, alto / 2]] as const;
  for (const [x, y] of puntos) {
    await campo.evaluate(e => e.blur());
    await fila.click({ position: { x, y } });
    await expect(campo).toBeFocused();
  }
}

// Al llegar los contactos, la hoja crece y la lupa cambia de posición.
async function buscadorDeInvitaciones(page: Page, alto = 46) {
  await expect(page.locator('.inv-panel .inv-row').first()).toBeVisible();
  await buscador(page, alto);
}

// Chromium puede rasterizar el recorte de un padre y el radio de un hijo con
// distinta cobertura en el contorno interior. En los cuadrados de las esquinas
// también puede variar hasta 2/255 por canal al repintar.
async function compararPildora(grupo: Locator, antes: Buffer, despues: Buffer) {
  const diferencia = await grupo.evaluate(async (el, png) => {
    async function leer(b64: string) {
      const imagen = new Image();
      imagen.src = 'data:image/png;base64,' + b64;
      await imagen.decode();
      const canvas = document.createElement('canvas');
      canvas.width = imagen.width;
      canvas.height = imagen.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(imagen, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
    const [a, b] = await Promise.all(png.map(leer));
    if (!a || !b || a.width !== b.width || a.height !== b.height) throw new Error('Cambió la caja de ES/EN');
    const rect = el.getBoundingClientRect();
    const radio = parseFloat(getComputedStyle(el).borderTopLeftRadius);
    const ladoEsquina = radio + 1;
    const fraccionX = rect.left - Math.floor(rect.left);
    const fraccionY = rect.top - Math.floor(rect.top);
    let distintos = 0;
    let fueraDelBorde = 0;
    let deltaMaximo = 0;
    let aceptadosPorContorno = 0;
    let absorbidosEnEsquina = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      const delta = Math.max(
        Math.abs(a.data[i] - b.data[i]),
        Math.abs(a.data[i + 1] - b.data[i + 1]),
        Math.abs(a.data[i + 2] - b.data[i + 2]),
        Math.abs(a.data[i + 3] - b.data[i + 3]),
      );
      if (delta === 0) continue;
      distintos++;
      deltaMaximo = Math.max(deltaMaximo, delta);
      const x = i / 4 % a.width + 0.5;
      const y = Math.floor(i / 4 / a.width) + 0.5;
      const xLocal = x - fraccionX;
      const yLocal = y - fraccionY;
      const dx = radio - Math.min(xLocal, rect.width - xLocal);
      const dy = radio - Math.min(yLocal, rect.height - yLocal);
      const enContorno = dx >= 0 && dy >= 0 && Math.abs(Math.hypot(dx, dy) - (radio - 1)) <= 1;
      const enEsquina = Math.min(x, a.width - x) < ladoEsquina
        && Math.min(y, a.height - y) < ladoEsquina;
      if (enContorno) aceptadosPorContorno++;
      else if (enEsquina && delta <= 2) absorbidosEnEsquina++;
      else fueraDelBorde++;
    }
    return { distintos, fueraDelBorde, deltaMaximo, aceptadosPorContorno, absorbidosEnEsquina };
  }, [antes.toString('base64'), despues.toString('base64')]);
  await registrar('diferencia-ES-EN', diferencia);
  expect(diferencia.fueraDelBorde).toBe(0);
}

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test.describe(width + ' px', () => {
    test.use({ viewport: { width, height } });

    test.beforeEach(async ({ page }) => {
      await ingresar(page, { sinInvitaciones: true });
      await page.getByLabel('Actualización del Aviso de Privacidad').getByRole('button', { name: 'Entendido' }).click();
      await page.evaluate(() => document.fonts.ready);
    });

    test('las pestañas responden en la franja nueva y en el centro', async ({ page }) => {
      for (const ruta of ['/home', '/amigos']) {
        await irEnLaApp(page, ruta);
        const pestañas = page.locator('.btab');
        await expect(pestañas).toHaveCount(3);
        for (const tab of await pestañas.all()) await zona(tab, 5, 0);
        const otra = pestañas.nth(1);
        const r = await medirCaja(otra);
        await page.mouse.click(Math.round(r.x + r.width / 2), Math.ceil(r.y) - 2);
        await expect(otra).toHaveAttribute('aria-selected', 'true');
        const primera = pestañas.first();
        await primera.click();
        await expect(primera).toHaveAttribute('aria-selected', 'true');
      }
    });

    for (const idioma of ['es', 'en']) {
      test('cajas visibles de Inicio y Amigos en ' + idioma, async ({ page }) => {
        await page.evaluate(valor => localStorage.setItem('payme.app.idioma.v1', valor), idioma);
        await page.reload();
        await page.locator('#splash').waitFor({ state: 'detached' });
        for (const ruta of ['/home', '/amigos']) {
          await irEnLaApp(page, ruta);
          const grupo = page.locator('.btabs');
          await expect(grupo.locator('.btab')).toHaveCount(3);
          await page.evaluate(() => document.fonts.ready);
          const cajas = () => grupo.locator('.btab').evaluateAll(tabs =>
            tabs.map(tab => tab.getBoundingClientRect().toJSON()));
          await sistema(page, false);
          const antes = await cajas();
          const base = await grupo.screenshot({ animations: 'disabled' });
          await sistema(page, true);
          const despues = await cajas();
          const candidato = await grupo.screenshot({ animations: 'disabled' });
          const nombre = ruta.slice(1) + '-' + idioma;
          await test.info().attach(nombre + '-base', { body: base, contentType: 'image/png' });
          await test.info().attach(nombre + '-candidato', { body: candidato, contentType: 'image/png' });
          await registrar(nombre, { antes, despues });
          expect(despues).toEqual(antes);
        }
      });
    }

    test('lápiz, ES y EN mantienen la caja y las dos posiciones de la píldora', async ({ page }) => {
      await irEnLaApp(page, '/mas');
      await zona(page.locator('.profile-name-edit'), 7, 7, 7);
      const grupo = page.locator('.lang-switch');
      for (const idioma of ['ES', 'EN']) {
        const boton = grupo.getByRole('button', { name: idioma, exact: true });
        await boton.click();
        await expect(boton).toHaveAttribute('aria-pressed', 'true');
        await zona(boton, 7, 7);
        await sistema(page, false);
        const antes = await grupo.screenshot();
        await sistema(page, true);
        const despues = await grupo.screenshot();
        await test.info().attach(idioma + '-base', { body: antes, contentType: 'image/png' });
        await test.info().attach(idioma + '-candidato', { body: despues, contentType: 'image/png' });
        await compararPildora(grupo, antes, despues);
      }
    });

    test('Quién no pagó recibe ambos bordes', async ({ page }) => {
      await irEnLaApp(page, '/avisos');
      await zona(page.getByRole('button', { name: 'Quién no pagó' }), 6, 6);
    });

    test('los buscadores enfocan desde el relleno y «Invitar» llega a 44', async ({ page }) => {
      await irEnLaApp(page, '/amigos');
      await buscador(page);
      await irEnLaApp(page, '/mesa/PA-2847');
      await page.getByRole('button', { name: 'Configuración de la mesa', exact: true }).click();
      await page.getByRole('button', { name: 'Invitar amigos de PayMe' }).click();
      await buscadorDeInvitaciones(page, 69);
      await irEnLaApp(page, '/home');
      await page.evaluate(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
      await page.reload();
      await abrirMesaConLink(page, { sinGarantia: true });
      await buscadorDeInvitaciones(page);
      await zona(page.locator('.inv-row .btn-sm').first(), 1, 1);
    });
  });
}

async function tipografia(el: Locator) {
  await expect(el).toBeVisible();
  return el.evaluate(e => {
    const css = getComputedStyle(e);
    const range = document.createRange();
    range.selectNodeContents(e);
    return {
      fuente: css.fontFamily, numeros: css.fontVariantNumeric, corte: css.getPropertyValue('text-wrap'),
      alto: e.getBoundingClientRect().height,
      lineas: [...new Set([...range.getClientRects()].map(r => Math.round(r.y)))].length,
    };
  });
}

async function compararTipografia(el: Locator, modo: 'importe' | 'titulo') {
  await sistema(el.page(), false);
  const antes = await tipografia(el);
  await sistema(el.page(), true);
  const despues = await tipografia(el);
  await registrar(modo, { texto: await el.textContent(), antes, despues });
  expect(despues.fuente).toBe(antes.fuente);
  if (modo === 'importe') {
    expect(despues.numeros).toBe('tabular-nums');
  } else {
    expect(despues.corte).toBe('balance');
    expect(despues.lineas).toBeGreaterThan(0);
    if (antes.lineas === 1) expect(despues.alto).toBe(antes.alto);
  }
}

test('cifras tabulares de Tu mesa y Estadísticas con su fuente original', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-21T18:00:00Z'));
  await ingresar(page, { sinInvitaciones: true });
  await page.evaluate(async () => {
    const ruta = '/src/api/mock/store.ts';
    const { state, persist } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/store');
    const mesa = state.mesas.find(m => m.code === 'PA-2847')!;
    mesa.guarantee_method = 'none';
    mesa.guarantee_mode = false;
    persist();
  });
  await irEnLaApp(page, '/mesa/PA-2847');
  await compararTipografia(page.locator('.estado-mesa-titular'), 'importe');
  await irEnLaApp(page, '/estadisticas');
  await compararTipografia(page.locator('.est-mes > span').first(), 'importe');
});

for (const idioma of ['es', 'en']) {
  test('títulos largos y cortos en ' + idioma, async ({ page }) => {
    await ingresar(page, { sinInvitaciones: true });
    await page.evaluate(idioma => localStorage.setItem('payme.app.idioma.v1', idioma), idioma);
    await page.reload();
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      api.getStats = async () => { throw new Error('estadisticas de prueba'); };
    });
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await irEnLaApp(page, '/mas');
      await compararTipografia(page.locator('.title-card-title'), 'titulo');
      await irEnLaApp(page, '/estadisticas');
      await compararTipografia(page.locator('.state-error-title'), 'titulo');
      await expect(page.locator('.state-error-body')).toHaveCSS('text-wrap', 'pretty');
    }
  });
}

for (const [ruta, titulo] of [
  ['/privacy', 'Aviso de privacidad'],
  ['/facebook-data-deletion/', 'Eliminación de datos'],
  ['/facebook-data-deletion/AAAAAAAAAAAAAAAAAAAA', 'Eliminación de datos'],
] as const) {
  test('la página legal ' + ruta + ' abre sin la hoja privada', async ({ page }) => {
    const pedidos: string[] = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/ux-ui-sistema.css')) pedidos.push(path);
    });
    // Las dos páginas montan el título también cuando no hay backend.
    await page.route('**/api/legal/aviso_privacidad', route => route.abort());
    await page.route('**/api/auth/facebook/data-deletion/status/**', route => route.abort());
    await page.goto(ruta);
    await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    const hojas = await page.locator('style[data-vite-dev-id$="/ux-ui-sistema.css"]').count();
    await registrar('carga pública', { ruta, pedidos, hojas });
    expect(pedidos, 'pedidos de la hoja privada').toEqual([]);
    expect(hojas, 'hojas privadas montadas').toBe(0);
  });
}
