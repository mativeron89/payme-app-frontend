import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';

const banda = (page: Page) => page.locator('header.hdr').first();
const saludo = (page: Page) => banda(page).locator('.hdr-saludo');

async function capturar(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/${nombre}.png`, animations: 'disabled' });
}

/** Cambia el nombre de la sesión guardada (como lo devolvió el dueño) y recarga. */
async function conNombre(page: Page, first: string, last: string, escanear = 'Escanear'): Promise<void> {
  await page.evaluate(({ f, l }) => {
    const clave = 'payme_app_session__mock';
    const s = JSON.parse(localStorage.getItem(clave)!);
    s.user = { ...s.user, first_name: f, last_name: l };
    localStorage.setItem(clave, JSON.stringify(s));
  }, { f: first, l: last });
  await page.reload();
  await expect(page.getByRole('button', { name: escanear, exact: true })).toBeVisible();
}

test.use({ viewport: { width: 320, height: 740 } });

test.describe('C318 · D1034 · el saludo del Inicio', () => {
  test('🔴 el Inicio dice «Hola, {nombre de pila} 👋», con la marca decorativa y sin apellido', async ({ page }) => {
    await ingresar(page);
    await conNombre(page, 'Sofía', 'Fernández');
    await expect(saludo(page)).toHaveText('Hola, Sofía 👋');
    await expect(banda(page).locator('.hdr-inicio-marca')).toHaveAttribute('aria-hidden', 'true');
    await expect(banda(page)).not.toContainText('Fernández');
    // El lector lee el saludo; la manito es decorativa.
    await expect(saludo(page).locator('[aria-hidden="true"]')).toHaveText('👋');
    const leido = await saludo(page).evaluate((el) => {
      const copia = el.cloneNode(true) as HTMLElement;
      copia.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      return copia.textContent?.trim();
    });
    expect(leido).toBe('Hola, Sofía');
    // Lo demás del Inicio queda: la campana y las pestañas con «Unirme con código», «Unirme con QR» (D1171).
    await expect(banda(page).getByRole('button', { name: /^Avisos/ })).toBeVisible();
    await expect(banda(page).getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unirme con código', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unirme con QR', exact: true })).toBeVisible();
    // A 320 px el saludo entra en la banda sin pisar la campana.
    const cajaSaludo = (await saludo(page).boundingBox())!;
    const cajaCampana = (await banda(page).getByRole('button', { name: /^Avisos/ }).boundingBox())!;
    expect(cajaSaludo.x + cajaSaludo.width).toBeLessThanOrEqual(cajaCampana.x);
    expect(await saludo(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    await capturar(page, 'c318-03-inicio-saludo-320');
  });

  test('🔴 otra pantalla (Mesas) lleva el mismo saludo y la marca de PayMe', async ({ page }) => {
    await ingresar(page);
    await conNombre(page, 'Sofía', 'Fernández');
    await page.goto('/#/mesas');
    await expect(banda(page).locator('.hdr-mark')).toBeVisible();
    await expect(banda(page)).toContainText('PayMe');
    await expect(saludo(page)).toHaveText('Hola, Sofía 👋');
    await expect(banda(page)).not.toContainText('Fernández');
  });

  test('🔴 sin nombre cargado: «Hola 👋»', async ({ page }) => {
    await ingresar(page);
    await conNombre(page, '', '');
    await expect(saludo(page)).toHaveText('Hola 👋');
  });

  test('🔴 en inglés: «Hi, {nombre} 👋»', async ({ page }) => {
    await ingresar(page);
    await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
    await conNombre(page, 'Sofía', 'Fernández', 'Scan');
    await expect(saludo(page)).toHaveText('Hi, Sofía 👋');
  });

  test('🔴 cinco toques en el saludo abren el diagnóstico; cuatro no', async ({ page }) => {
    await ingresar(page);
    const panel = page.getByRole('dialog', { name: 'Diagnóstico de pantalla' });
    for (let i = 0; i < 4; i += 1) await saludo(page).click();
    await expect(panel).toHaveCount(0);
    await saludo(page).click();
    await expect(panel).toBeVisible();
    // El saludo no pasa a ser un botón: no entra en el orden de tabulación.
    expect(await saludo(page).evaluate((el) => el.closest('button, a, [tabindex]'))).toBeNull();
  });
});
