import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';

/**
 * C318 · D1034 · D1035 · el encabezado del Inicio: «Hola, {nombre de pila} 👋» en lugar del logo de PayMe y del
 * nombre. Sólo el Inicio; las demás pantallas (Mesas, por ejemplo) siguen con el logo. Nombre de pila, nunca el
 * completo (R-30). Sin nombre: «Hola 👋». En inglés: «Hi, {nombre} 👋». El toque escondido del diagnóstico (5
 * toques) pasa al saludo. Mock, 320 px.
 */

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
  test('🔴 el Inicio dice «Hola, {nombre de pila} 👋», sin logo y sin el apellido', async ({ page }) => {
    await ingresar(page);
    await conNombre(page, 'Sofía', 'Fernández');
    await expect(saludo(page)).toHaveText('Hola, Sofía 👋');
    await expect(banda(page).locator('.hdr-mark')).toHaveCount(0);
    await expect(banda(page)).not.toContainText('PayMe');
    await expect(banda(page)).not.toContainText('Fernández');
    // El lector lee el saludo; la manito es decorativa.
    await expect(saludo(page).locator('[aria-hidden="true"]')).toHaveText('👋');
    const leido = await saludo(page).evaluate((el) => {
      const copia = el.cloneNode(true) as HTMLElement;
      copia.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      return copia.textContent?.trim();
    });
    expect(leido).toBe('Hola, Sofía');
    // Lo demás del Inicio queda: la campana y las pestañas con «Ver pagos», «Ver perfil» (D1035).
    await expect(banda(page).getByRole('button', { name: /^Avisos/ })).toBeVisible();
    await expect(banda(page).getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver pagos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver perfil', exact: true })).toBeVisible();
    // A 320 px el saludo entra en la banda sin pisar la campana.
    const cajaSaludo = (await saludo(page).boundingBox())!;
    const cajaCampana = (await banda(page).getByRole('button', { name: /^Avisos/ }).boundingBox())!;
    expect(cajaSaludo.x + cajaSaludo.width).toBeLessThanOrEqual(cajaCampana.x);
    expect(await saludo(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    await capturar(page, 'c318-03-inicio-saludo-320');
  });

  test('🔴 otra pantalla (Mesas) sigue con el logo de PayMe y sin saludo', async ({ page }) => {
    await ingresar(page);
    await conNombre(page, 'Sofía', 'Fernández');
    await page.goto('/#/mesas');
    await expect(banda(page).locator('.hdr-mark')).toBeVisible();
    await expect(banda(page)).toContainText('PayMe');
    await expect(banda(page).locator('.hdr-saludo')).toHaveCount(0);
    await expect(banda(page)).not.toContainText('Hola');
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
