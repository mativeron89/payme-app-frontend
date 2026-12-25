import { expect, test, type Page } from '@playwright/test';

async function alta(page: Page, idioma: string, redirect: boolean) {
  await page.addInitScript(({ idioma, redirect }) => {
    localStorage.setItem('payme.app.idioma.v1', idioma);
    localStorage.setItem('payme.app.mock.legal_3_0_0.v1', 'on');
    localStorage.setItem('payme.app.mock.public_signup.v1', 'true');
    localStorage.setItem('payme.app.mock.google_redirect.v1', String(redirect));
    localStorage.setItem('payme.app.mock.google_redirect_signup.v1', String(redirect));
  }, { idioma, redirect });
  await page.goto('/');
  await page.getByRole('button', { name: idioma === 'es' ? 'Crea tu cuenta' : 'Create your account', exact: true }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(1);
}

for (const idioma of ['es', 'en']) for (const width of [320, 390]) {
  test('C430 · teclado, enlace y ampliación ' + idioma + ' ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 740 });
    await context.route('**/api/legal/*', ruta => ruta.fulfill({ status: 503 }));
    await alta(page, idioma, true);
    const es = idioma === 'es';
    const casilla = page.getByRole('checkbox', { name: es ? 'Acepto los términos y condiciones' : 'I accept the terms and conditions', exact: true });
    const enlace = page.getByRole('link', { name: es ? 'términos y condiciones' : 'terms and conditions', exact: true });
    const boton = page.getByRole('button', { name: es ? 'Registrarme' : 'Sign up', exact: true });
    await expect(casilla).not.toBeChecked();
    await expect(boton).toBeDisabled();
    await expect(enlace).toHaveAttribute('target', '_blank');
    await expect(enlace).toHaveAttribute('rel', 'noreferrer');
    await casilla.focus();
    await page.keyboard.press('Tab');
    await expect(enlace).toBeFocused();
    const [otra] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]);
    await expect(otra).toHaveURL(es ? /\/terminos$/ : /\/terminos#en$/);
    await otra.close();
    await expect(casilla).not.toBeChecked();
    await casilla.focus();
    await page.keyboard.press('Space');
    await expect(boton).toBeEnabled();
    await casilla.uncheck();
    await expect(boton).toBeDisabled();
    for (const factor of [1, 1.5]) {
      const medidas = await page.locator('.casilla-unica').evaluate((label, escala) => {
        if (escala > 1) {
          const elementos = Array.from(document.querySelectorAll<HTMLElement>('.ingreso, .ingreso *'));
          const tamanos = elementos.map(e => parseFloat(getComputedStyle(e).fontSize));
          elementos.forEach((e, i) => { e.style.fontSize = tamanos[i]! * escala + 'px'; });
        }
        const rect = label.getBoundingClientRect();
        const cajas = Array.from(label.querySelector('a')!.getClientRects());
        return {
          alto: rect.height, enlace: Math.min(...cajas.map(r => r.height)),
          dentro: cajas.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= rect.top - 3 && r.bottom <= rect.bottom + 3),
          ancho: document.documentElement.scrollWidth,
        };
      }, factor);
      expect(medidas.alto).toBeGreaterThanOrEqual(44);
      expect(medidas.enlace).toBeGreaterThanOrEqual(44);
      expect(medidas.dentro).toBe(true);
      expect(medidas.ancho).toBe(width);
    }
  });
}

test('C430 · correo y popup no envían nada sin aceptar', async ({ page }) => {
  await alta(page, 'es', false);
  await expect(page.locator('.social-google-gated')).toHaveAttribute('inert', '');
  const casilla = page.getByRole('checkbox');
  const google = page.locator('.social-provider-google');
  await expect(google).toBeVisible();
  expect((await casilla.boundingBox())!.y).toBeLessThan((await google.boundingBox())!.y);
  const intentos = await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    let envios = 0;
    async function contar(): Promise<never> { envios++; throw Error('Sin aceptación'); }
    api.register = api.googleContinue = api.googleRegister = contar;
    document.querySelector('form.ingreso-tarjeta')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return envios;
  });
  expect(intentos).toBe(0);
  await casilla.check();
  await expect(page.locator('.social-google-gated')).toHaveCount(0);
});
