import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirMesaConLink, ingresar, irEnLaApp } from './_app';
import { abrirTusConsumos } from './_mesa';

const hoja = (page: Page) => page.locator('.sheet-overlay > .sheet');
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function quieta(panel: Locator) {
  await expect(panel).toBeVisible();
  await panel.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
}

async function avisos(page: Page) {
  await ingresar(page);
  await irEnLaApp(page, '/avisos');
  await boton(page, 'Borrar todas').click();
  await quieta(hoja(page));
}

async function arrastrar(page: Page, zona: Locator, dy: number, lento = false) {
  const r = (await zona.boundingBox())!;
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 4 });
  if (lento) await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 100)));
  await page.mouse.up();
}

async function comprobarManija(page: Page, nombre: string) {
  const panel = hoja(page);
  await quieta(panel);
  const asa = panel.locator(':scope > .sheet-manija:first-child');
  await expect(panel).toHaveCSS('animation-name', 'hoja-sube');
  await expect(panel).toHaveCSS('animation-duration', '0.25s');
  expect(await panel.evaluate(el => parseFloat(getComputedStyle(el).paddingBottom))).toBeGreaterThanOrEqual(24);
  await expect(asa).toBeInViewport({ ratio: 1 });
  await expect(panel.locator('.sheet-manija')).toHaveCount(1);
  const m = await asa.evaluate(el => {
    const barra = getComputedStyle(el, '::before');
    const r = el.getBoundingClientRect();
    const padre = el.parentElement!.getBoundingClientRect();
    return [barra.width, barra.height, barra.backgroundColor, r.height,
      r.left + r.width / 2 - padre.left - padre.width / 2, getComputedStyle(el).placeItems];
  });
  expect(m).toEqual(['36px', '4px', 'rgb(125, 140, 161)', 28, 0, 'center']);
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${nombre}-${page.viewportSize()!.width}.png` });
}

for (const width of [375, 390]) {
  test.describe(`hojas a ${width}`, () => {
    test.use({ viewport: { width, height: width === 375 ? 812 : 844 } });
    test('manijas en la configuración, el cierre y la decisión', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
      await ingresar(page, { sinInvitaciones: true });
      const mesa = await abrirMesaConLink(page, { sinGarantia: true, modo: 'consumo' });
      await irEnLaApp(page, `/mesa/${mesa.code}`);
      await boton(page, 'Configuración de la mesa').click();
      await comprobarManija(page, 'configuracion-mesa');
      await hoja(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
      await boton(page, 'Cerrar mesa').click();
      await comprobarManija(page, 'antes-de-cerrar');
      await page.keyboard.press('Escape');
      await page.goto('/#/mesa/PA-2847');
      await abrirTusConsumos(page);
      await page.locator('.qc-renglon').first().locator('.qc-libre').click();
      await page.locator('.appbar-block').getByRole('button', { name: 'Inicio', exact: true }).click();
      await expect(hoja(page)).toHaveAccessibleName('Tienes cambios sin guardar');
      await comprobarManija(page, 'decision');
    });
    test('manijas en avisos e información del amigo', async ({ page }) => {
      await avisos(page);
      await comprobarManija(page, 'borrar-avisos');
      await page.keyboard.press('Escape');
      await irEnLaApp(page, '/amigos');
      const info = boton(page, 'Información de Juan López');
      await info.focus();
      await info.press('Enter');
      await comprobarManija(page, 'informacion-amigo');
    });
    test('manija en el selector de viajes', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
      await page.clock.setFixedTime(new Date('2026-10-13T18:00:00Z'));
      await ingresar(page);
      await expect(page.locator('button.viaje-burbuja').first()).toBeVisible();
      await page.goto('/privacy');
      await page.evaluate(() => {
        const clave = 'payme.app.mock.viajes.estado.v1';
        const datos = JSON.parse(localStorage.getItem(clave)!);
        const viaje = datos.viajes.find((v: { nombre: string }) => v.nombre === 'Cancún 2026');
        datos.viajes.push({ ...viaje, id: 'd1000000-0000-4000-8000-000000000099', nombre: 'Tulum' });
        localStorage.setItem(clave, JSON.stringify(datos));
      });
      await page.clock.setFixedTime(new Date('2026-10-10T18:00:00Z'));
      await page.goto('/home');
      await boton(page, 'Escanear ticket para un viaje').click();
      await expect(hoja(page)).toHaveAccessibleName('¿Para qué viaje?');
      await comprobarManija(page, 'para-que-viaje');
    });
  });
}

test('manija y cabecera bajan animadas y devuelven el mismo foco y estado que Volver', async ({ page }) => {
  await avisos(page);
  const panel = hoja(page);
  const estado = () => page.evaluate(() => ({
    url: location.href, foco: document.activeElement?.textContent, inerte: document.querySelector<HTMLElement>('.app')!.inert,
    avisos: document.querySelector('.screen .scroll')?.textContent, toast: document.querySelector('.toast')?.textContent,
  }));
  await boton(page, 'Volver').and(panel.locator('button')).click();
  const disparador = boton(page, 'Borrar todas');
  await expect(disparador).toBeFocused();
  const referencia = await estado();
  for (const zona of ['[data-manija]', '.sheet-title']) {
    await disparador.click();
    await quieta(panel);
    await expect(panel.getByRole('button', { name: 'Volver' })).toBeFocused();
    await expect(page.locator('.app')).toHaveJSProperty('inert', true);
    const alto = (await panel.boundingBox())!.height;
    await panel.evaluate(el => el.addEventListener('transitionstart', e => {
      if (e.target === el && (e as TransitionEvent).propertyName === 'transform') {
        const y = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
        document.body.dataset.bajada = String(y > 0 && y < el.clientHeight);
      }
    }, { once: true }));
    await arrastrar(page, panel.locator(zona), alto * 0.39, true);
    await expect(disparador).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-bajada', 'true');
    await expect(panel).toHaveCount(0);
    expect(await estado()).toEqual(referencia);
    await page.locator('body').evaluate(el => delete el.dataset.bajada);
  }
});

test('un arrastre corto y lento vuelve, uno rápido cierra', async ({ page }) => {
  await avisos(page);
  const panel = hoja(page);
  const asa = panel.locator('[data-manija]');
  await arrastrar(page, asa, 32, true);
  await expect.poll(() => panel.evaluate(el => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)).toBe(0);
  await expect(boton(page, 'Volver').and(panel.locator('button'))).toBeFocused();
  // Un solo salto entrega una muestra rápida real, incluso con Chromium a 60 Hz.
  const r = (await asa.boundingBox())!;
  await page.mouse.move(r.x + 40, r.y + 14);
  await page.mouse.down();
  await page.mouse.move(r.x + 40, r.y + 63);
  await page.mouse.up();
  await expect(panel).toHaveCount(0);
});

test('el cuerpo conserva el scroll y no toma el arrastre', async ({ page }) => {
  await avisos(page);
  await page.setViewportSize({ width: 390, height: 300 });
  const panel = hoja(page);
  const cuerpo = panel.locator('li').first();
  await arrastrar(page, cuerpo, (await panel.boundingBox())!.height * 0.4);
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el => el.style.transform)).toBe('');
  await cuerpo.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
});

test('mientras Social espera, el gesto devuelve la hoja a su lugar', async ({ page }) => {
  await ingresar(page);
  await irEnLaApp(page, '/amigos');
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    api.removeFriend = () => new Promise(() => {});
  });
  await boton(page, 'Eliminar Juan López').focus();
  await boton(page, 'Eliminar Juan López').press('Enter');
  const panel = hoja(page);
  await boton(page, 'Quitar').click();
  await expect(boton(page, 'Cancelar')).toBeDisabled();
  await quieta(panel);
  await arrastrar(page, panel.locator('[data-manija]'), (await panel.boundingBox())!.height * 0.4);
  await expect.poll(() => panel.evaluate(el => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)).toBe(0);
  await expect(boton(page, 'Cancelar')).toBeDisabled();
  await expect(page.locator('.app')).toHaveJSProperty('inert', true);
});

test('movimiento reducido usa 100 ms lineales en entrada, retorno y salida', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await avisos(page);
  const panel = hoja(page);
  await expect(panel).toHaveCSS('animation-name', 'aparecer-suave');
  await expect(panel).toHaveCSS('animation-duration', '0.1s');
  await expect(panel).toHaveCSS('animation-timing-function', 'linear');
  await arrastrar(page, panel.locator('[data-manija]'), 18, true);
  await expect(panel).toHaveCSS('transition-duration', '0.1s');
  await expect(panel).toHaveCSS('transition-timing-function', 'linear');
  await quieta(panel);
  await panel.evaluate(el => el.addEventListener('transitionstart', () => {
    document.body.dataset.tiempoSalida = getComputedStyle(el).transitionDuration + ' ' + getComputedStyle(el).transitionTimingFunction;
  }, { once: true }));
  await arrastrar(page, panel.locator('[data-manija]'), (await panel.boundingBox())!.height * 0.5);
  await expect(panel).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-tiempo-salida', '0.1s linear');
});

test('cruz, velo, cancelación y Escape desmontan antes del próximo cuadro', async ({ page }) => {
  await avisos(page);
  for (const via of ['.sheet-close', '.sheet-overlay', '.btn-ghost', 'Escape']) {
    if (via !== '.sheet-close') await boton(page, 'Borrar todas').click();
    const panel = hoja(page);
    await quieta(panel);
    const sigue = await panel.evaluate(async (el, selector) => {
      if (selector === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else (selector === '.sheet-overlay' ? el.parentElement! : el.querySelector<HTMLElement>(selector)!).click();
      return new Promise<boolean>(resolve => requestAnimationFrame(() => resolve(el.isConnected)));
    }, via);
    expect(sigue, via).toBe(false);
  }
});

test('si la mesa está cerrando, deslizar equivale a su cruz y no repite la confirmación', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
  await ingresar(page);
  const mesa = await abrirMesaConLink(page, { sinGarantia: true, modo: 'consumo' });
  await irEnLaApp(page, `/mesa/${mesa.code}`);
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    api.closeMesa = () => {
      document.body.dataset.pedidos = String(Number(document.body.dataset.pedidos ?? 0) + 1);
      return new Promise(() => {});
    };
  });
  await boton(page, 'Cerrar mesa').click();
  await boton(page, 'Sí, cerrar la mesa').click();
  await expect(boton(page, 'Cerrando…')).toBeDisabled();
  const panel = hoja(page);
  await quieta(panel);
  await arrastrar(page, panel.locator('[data-manija]'), (await panel.boundingBox())!.height * 0.35);
  await expect(panel).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-pedidos', '1');
  await expect(page).toHaveURL(new RegExp(mesa.code + '$'));
});
