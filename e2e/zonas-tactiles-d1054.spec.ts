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
  await registrar(await el.getAttribute('class') ?? 'control', { antes, despues });
  expect(despues).toEqual(antes);
  expect(antes.height + arriba + abajo).toBeCloseTo(44, 0);

  const puntos = await el.evaluate((e, { arriba, abajo, costados }) => {
    const r = e.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const recibe = (px: number, py: number) => e.contains(document.elementFromPoint(px, py));
    // Centros del primer y último píxel nuevos. En un botón de 42 px,
    // bottom+1 ya es el límite exclusivo del único píxel extra inferior.
    return {
      arriba: recibe(x, r.top - 0.5),
      primero: recibe(x, r.top - arriba + 0.5),
      antes: recibe(x, r.top - arriba - 1),
      ...(abajo ? { abajo: recibe(x, r.bottom + 0.25), ultimo: recibe(x, r.bottom + abajo - 0.5) } : {}),
      despues: recibe(x, r.bottom + abajo + 1),
      izquierda: recibe(r.left - costados - 1, y),
      derecha: recibe(r.right + costados + 1, y),
      ...(costados ? { primeroX: recibe(r.left - costados + 0.5, y), ultimoX: recibe(r.right + costados - 0.5, y) } : {}),
    };
  }, { arriba, abajo, costados });
  expect(puntos).toEqual({
    arriba: true, primero: true, antes: false, despues: false, izquierda: false, derecha: false,
    ...(abajo ? { abajo: true, ultimo: true } : {}),
    ...(costados ? { primeroX: true, ultimoX: true } : {}),
  });
}

async function buscador(page: Page, alto = 46) {
  const fila = page.locator('.social-search:visible').first();
  const campo = fila.locator('input');
  await fila.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await sistema(page, false);
  const antes = await medirCaja(fila);
  await sistema(page, true);
  const despues = await medirCaja(fila);
  await registrar('buscador', { antes, despues });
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

// Chromium puede rasterizar el recorte de un padre y el radio de un hijo con
// distinta cobertura en el mismo píxel de borde. Cada píxel distinto debe
// estar a un píxel del contorno interior de una esquina; el resto es exacto.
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
    let distintos = 0, fueraDelBorde = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      if (a.data[i] === b.data[i] && a.data[i + 1] === b.data[i + 1] && a.data[i + 2] === b.data[i + 2] && a.data[i + 3] === b.data[i + 3]) continue;
      distintos++;
      const x = i / 4 % a.width + 0.5 - (rect.left - Math.floor(rect.left));
      const y = Math.floor(i / 4 / a.width) + 0.5 - (rect.top - Math.floor(rect.top));
      const dx = radio - Math.min(x, rect.width - x);
      const dy = radio - Math.min(y, rect.height - y);
      if (dx < 0 || dy < 0 || Math.abs(Math.hypot(dx, dy) - (radio - 1)) > 1) fueraDelBorde++;
    }
    return { distintos, fueraDelBorde };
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
      const pestañas = page.getByRole('tab');
      for (const tab of await pestañas.all()) await zona(tab, 4, 0);
      const otra = pestañas.nth(1);
      const r = await medirCaja(otra);
      await page.mouse.click(r.x + r.width / 2, r.y - 2);
      await expect(otra).toHaveAttribute('aria-selected', 'true');
      const primera = pestañas.first();
      const p = await medirCaja(primera);
      await page.mouse.click(p.x + p.width / 2, p.y + 20);
      await expect(primera).toHaveAttribute('aria-selected', 'true');
    });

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
      await buscador(page, 69);
      await irEnLaApp(page, '/home');
      await page.evaluate(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
      await page.reload();
      await abrirMesaConLink(page, { sinGarantia: true });
      await buscador(page);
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
