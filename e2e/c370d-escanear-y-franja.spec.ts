import { expect, test } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';
import { sacarFoto } from './_camara';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';

test('Escanear comparte el formato de Mesas inactiva', async ({ page }) => {
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  const barra = page.getByRole('navigation', { name: 'Navegación principal' });
  const mesas = barra.getByRole('button', { name: 'Mesas', exact: true });
  const escanear = barra.getByRole('button', { name: 'Escanear', exact: true });
  await expect(mesas).not.toHaveAttribute('aria-current', 'page');
  const estilo = await mesas.locator('.appbar-label').evaluate(el => {
    const css = getComputedStyle(el);
    return { color: css.color, peso: css.fontWeight, medida: css.fontSize };
  });
  const etiqueta = escanear.locator('.appbar-label');
  await expect(etiqueta).toHaveCSS('color', estilo.color);
  await expect(etiqueta).toHaveCSS('font-weight', estilo.peso);
  await expect(etiqueta).toHaveCSS('font-size', estilo.medida);
  await escanear.evaluate(el => el.setAttribute('disabled', ''));
  await expect(etiqueta).toHaveCSS('opacity', '0.7');
});

test('Continuar conserva el color y lleva el peso de las demás etiquetas', async ({ page }) => {
  await configurarTicketSinQr(page);
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);
  const etiqueta = page.locator('.appbar-center[data-guia="continuar"] .appbar-label');
  await expect(etiqueta).toHaveText('Continuar');
  await expect(etiqueta).toHaveCSS('color', 'rgb(81, 97, 122)');
  const barra = page.getByRole('navigation', { name: 'Navegación principal' });
  const mesas = barra.getByRole('button', { name: 'Mesas', exact: true }).locator('.appbar-label');
  const pesoDeMesas = await mesas.evaluate(el => getComputedStyle(el).fontWeight);
  await expect(etiqueta).toHaveCSS('font-weight', pesoDeMesas);
});

test('La franja respeta el área segura y los colores de cada superficie', async ({ page }) => {
  const sesion = await page.context().newCDPSession(page);
  await page.goto('/');
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(page.locator('#splash')).toHaveCount(0);
  const franja = page.locator('body > #franja-superior');
  await expect(franja).toHaveAttribute('aria-hidden', 'true');
  await expect(franja).toHaveCSS('position', 'fixed');
  await expect(franja).toHaveCSS('z-index', '9999');
  for (const top of [0, 47, 59]) {
    await sesion.send('Emulation.setSafeAreaInsetsOverride', { insets: { top } });
    await expect(franja).toHaveCSS('height', `${top}px`);
    expect(await franja.boundingBox()).toEqual({ x: 0, y: 0, width: page.viewportSize()!.width, height: top });
  }
  await expect(franja).toHaveCSS('pointer-events', 'none');
  await expect(franja).toHaveCSS('backdrop-filter', 'none');
  await expect(franja).toHaveCSS('opacity', '1');
  expect(await page.evaluate(() => getComputedStyle(document.body, '::before').content)).toBe('none');

  // Aislamos la transición sin cabecera y después montamos cada superficie en
  // el mismo documento. Las pruebas D935 cubren la navegación y los píxeles.
  await page.locator('#root').evaluate(root => root.replaceChildren());
  for (const [selector, color] of [
    ['', 'rgb(16, 30, 59)'], ['.hdr', 'rgb(16, 30, 59)'],
    ['.ingreso-hero', 'rgb(16, 30, 59)'], ['.login-screen', 'rgb(16, 30, 59)'],
    ['.pub-top', 'rgb(16, 30, 59)'], ['.top-bar', 'rgb(255, 255, 255)'],
    ['.ingreso-demo', 'rgb(255, 251, 235)'], ['.link-alta', 'rgb(244, 247, 250)'],
    ['.screen.camara', 'rgb(0, 0, 0)'], ['.cartel-version', 'rgb(230, 246, 250)'],
    ['.visor-ticket', 'rgb(16, 30, 59)'], ['#splash', 'rgb(16, 30, 59)'],
  ] as const) {
    await page.locator('#root').evaluate((root, selector) => {
      const pantalla = document.createElement('div');
      if (selector.startsWith('#')) pantalla.id = selector.slice(1);
      else pantalla.className = selector.slice(1).replaceAll('.', ' ');
      root.replaceChildren(pantalla);
    }, selector);
    await expect(page.locator('html'), selector || 'sin pantalla').toHaveCSS('background-color', color);
    await expect(franja, selector || 'sin pantalla').toHaveCSS('background-color', color);
  }
});

test('La app conserva los metadatos de la barra de iOS', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'black-translucent');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /\bviewport-fit=cover\b/);
});
