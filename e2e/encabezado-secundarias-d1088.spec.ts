import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';

const banda = (page: Page) => page.locator('header.hdr');
const marca = (page: Page, principal: boolean) => principal
  ? banda(page).locator('.hdr-inicio-marca .hdr-mark')
  : banda(page).getByRole('img', { name: 'PayMe', exact: true });

async function centrada(page: Page, principal: boolean) {
  await expect(marca(page, principal)).toBeVisible();
  const [b, m] = await Promise.all([banda(page).boundingBox(), marca(page, principal).boundingBox()]);
  expect(Math.abs(m!.x + m!.width / 2 - b!.x - b!.width / 2)).toBeLessThanOrEqual(2);
}

async function comprobar(page: Page, titulo: string | RegExp, captura?: string, principal = false) {
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(marca(page, principal)).toHaveText('PayMe');
  await expect(marca(page, principal)).toHaveCSS('font-size', '20px');
  await expect(marca(page, principal).locator('svg')).toHaveCount(0);
  if (!principal) await expect(banda(page).locator('.hdr-saludo')).toHaveCount(0);
  else await expect(banda(page).locator('.hdr-saludo')).toHaveText('Hola, Mati 👋');
  // Incluye nodos ocultos y atributos de accesibilidad.
  expect(await banda(page).evaluate(el => el.outerHTML)).not.toMatch(/Verón|payme_mx_mati/);
  await centrada(page, principal);
  const volver = banda(page).getByRole('button', { name: 'Volver', exact: true });
  await expect(volver).toHaveCount(principal ? 0 : 1);
  const primerControl = principal ? banda(page).getByRole('button', { name: /^Avisos/ }) : volver;
  await expect(primerControl).toBeVisible();
  if (captura && process.env.PAYME_E2E_CAPTURAS) {
    await page.screenshot({ path: `${process.env.PAYME_E2E_CAPTURAS}/${captura}.png`, animations: 'disabled' });
  }
  // Entrar por teclado desde el comienzo de la banda, sea cual sea el foco que dejó la ruta anterior.
  await banda(page).evaluate(el => { el.tabIndex = -1; el.focus(); el.removeAttribute('tabindex'); });
  await page.keyboard.press('Tab');
  await expect(primerControl).toBeFocused();
}

test('D1166 · Viajes, Estadísticas, Pagos, Más, Avisos y la mesa', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrados', exact: true }).click();
  await expect(page.getByText('Oaxaca puente', { exact: true })).toBeVisible();
  // El mock trae Oaxaca como viaje cerrado. Holbox es el nombre del ejemplo de D1088.
  await page.evaluate(() => {
    const clave = 'payme.app.mock.viajes.estado.v1';
    const estado = JSON.parse(localStorage.getItem(clave)!) as { viajes: { nombre: string }[] };
    const viaje = estado.viajes.find(v => v.nombre === 'Oaxaca puente')!;
    viaje.nombre = 'Holbox';
    localStorage.setItem(clave, JSON.stringify(estado));
  });
  await page.goto('/viajes/cerrados');
  await page.getByText('Holbox', { exact: true }).click();
  await comprobar(page, 'Holbox', 'holbox');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/viajes\/cerrados$/);

  await irEnLaApp(page, '/estadisticas');
  await expect(page.locator('.est-resumen .est-total')).toBeVisible();
  await comprobar(page, 'Mis estadísticas', 'estadisticas');
  await irEnLaApp(page, '/pagos');
  await comprobar(page, 'Mis pagos');
  await irEnLaApp(page, '/mas');
  await comprobar(page, 'Configuración', 'mas', true);
  await banda(page).getByRole('button', { name: /^Avisos/ }).click();
  await comprobar(page, 'Avisos');
  await expect(banda(page).getByRole('img', { name: 'Estás en Avisos' })).toBeVisible();
  await banda(page).getByRole('button', { name: 'Volver' }).click();
  await expect(page).toHaveURL(/\/mas$/);
  await irEnLaApp(page, '/mesa/PA-2847');
  await comprobar(page, /^(Tu mesa|¿Qué consumiste\?)$/, 'mesa');
});

for (const ancho of [320, 375, 390]) {
  test(`D1166 · centro con y sin campana a ${ancho}px y al duplicar la letra`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 844 });
    await ingresar(page);
    for (const ruta of ['/mas', '/mesa/PA-2847']) {
      await page.goto(ruta);
      const campana = banda(page).getByRole('button', { name: /^Avisos/ });
      await expect(campana).toBeVisible();
      for (const escala of ['100%', '200%']) {
        await page.evaluate(valor => {
          document.documentElement.style.fontSize = valor;
          document.documentElement.style.setProperty('--fs-body', valor === '200%' ? '32px' : '16px');
        }, escala);
        if (ruta !== '/mas') await expect(banda(page).locator('.hdr-saludo')).toHaveCount(0);
        else await expect(banda(page).locator('.hdr-saludo')).toHaveCSS('font-size', escala === '200%' ? '32px' : '16px');
        await centrada(page, ruta === '/mas');
        const sinCampana = await page.addStyleTag({ content: '.hdr-bell { display: none; }' });
        await expect(campana).toBeHidden();
        await centrada(page, ruta === '/mas');
        await sinCampana.evaluate(el => { el.parentNode?.removeChild(el); });
      }
    }
  });
}

test('D1166 · cuatro toques en el saludo de Más dejan la pantalla quieta y el quinto abre el diagnóstico', async ({ page }) => {
  await ingresar(page);
  await irEnLaApp(page, '/mas');
  const panel = page.getByRole('dialog', { name: 'Diagnóstico de pantalla' });
  for (let i = 0; i < 4; i++) await banda(page).locator('.hdr-saludo').click();
  await expect(panel).toHaveCount(0);
  await banda(page).locator('.hdr-saludo').click();
  await expect(panel).toBeVisible();
});
