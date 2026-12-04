import { expect, test, type Page } from '@playwright/test';
import { abrirDesdeLaTarjeta, entrar, hastaCompartir, hastaDividir, hastaElTicket, hastaLaCamara } from './_guia';

const acciones = ['copiar', 'whatsapp', 'amigo-lucia', 'amigo-diego', 'amigo-ana']
  .map((accion) => `ejemplo-${accion}`);

async function comprobarSeparacion(page: Page, paso: string, objetivos: string[]) {
  const burbuja = page.locator(`.guia-capa[data-activa] [data-paso="${paso}"]`);
  await expect(burbuja).toBeVisible();
  await expect.poll(() => burbuja.evaluate((elemento, anclas) => {
    const b = elemento.getBoundingClientRect();
    return anclas.filter((ancla) => {
      const control = Array.from(document.querySelectorAll(`[data-guia="${ancla}"]`))
        .find((e) => e.getClientRects().length > 0);
      if (!control) return true;
      const r = (control.querySelector('.appbar-fab') ?? control).getBoundingClientRect();
      return b.bottom > r.top && b.top < r.bottom && b.right > r.left && b.left < r.right;
    });
  }, objetivos), { message: `Objetivos tapados o ausentes en ${paso}` }).toEqual([]);
}

for (const [width, height] of [[320, 568], [375, 667], [390, 844]] as const) {
  test(`Compartir deja libre cada objetivo a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await entrar(page);
    await abrirDesdeLaTarjeta(page);
    await hastaLaCamara(page);
    await hastaElTicket(page);
    await hastaDividir(page);
    await hastaCompartir(page);

    for (const accion of acciones) {
      await comprobarSeparacion(page, 'invitar', ['compartir', ...acciones]);
      const boton = page.locator(`button[data-guia="${accion}"]`);
      await boton.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await boton.click();
      await comprobarSeparacion(page, 'explicacion-compartir', [accion]);
      await page.getByRole('button', { name: 'Cerrar guía' }).click();
    }
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await comprobarSeparacion(page, 'continuar', ['continuar', ...acciones]);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.locator('.qc-lista')).toBeVisible();
  });
}
