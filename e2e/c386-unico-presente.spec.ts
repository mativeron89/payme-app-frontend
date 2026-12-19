import { expect, test, type Page } from '@playwright/test';
import type { EstadoViajesMock } from '../src/api/mock/viajes';
import { ingresar } from './_app';

const id = 'd1000000-0000-4000-8000-000000000001';
const clave = 'payme.app.mock.viajes.estado.v1';

async function preparar(page: Page, idioma: string, salir: boolean) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.fallback() : route.abort();
  });
  await page.clock.setFixedTime(new Date('2026-09-27T12:00:00-06:00'));
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    localStorage.setItem('payme.app.mock.latencia.v1', '0');
  });
  await ingresar(page);
  await expect(page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' })).toBeVisible();
  await page.goto('/privacy');
  await page.evaluate(({ id, clave, salir, idioma }) => {
    const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(clave)!);
    const v = estado.viajes.find(x => x.id === id)!;
    const yo = v.creado_por;
    const luna = v.miembros.find(x => x.user_id !== yo && x.estado === 'activo' && !x.eliminada)!;
    luna.first_name = 'Luna';
    luna.last_name = 'Prado';
    luna.username = null;
    const t = v.tickets[0]!;
    v.tickets = [t];
    t.forma = 'consumo';
    t.selecciones = [];
    t.pagadores = undefined;
    t.pagado_por = t.cargado_por = salir ? luna.user_id : yo;
    t.personas = v.miembros.filter(m => m.estado === 'activo').map(m => ({
      user_id: m.user_id, presente: m.user_id === yo || (!salir && m.user_id === luna.user_id),
      listo_en: null, consumo_final_cents: null, asignado_cierre_cents: null,
    }));
    localStorage.setItem(clave, JSON.stringify(estado));
    localStorage.setItem('payme.app.idioma.v1', idioma);
  }, { id, clave, salir, idioma });
  await page.goto('/viaje/' + id);
}

async function intentarQuitar(page: Page, es: boolean) {
  await page.getByRole('button', { name: es ? /^Miembros/ : /^Members/ }).click();
  const fila = page.locator('li.vjv-miembro').filter({ hasText: 'Luna Prado' });
  const frente = fila.locator('.deslizable-frente');
  await frente.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const rect = (await frente.boundingBox())!;
  const x = rect.x + rect.width - 30;
  const y = rect.y + rect.height / 2;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const delta of [16, 32, 64, 96, 120]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - delta, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
  await fila.getByRole('button', { name: es ? /Quitar/ : /Remove/ }).click();
  const confirmar = page.getByRole('dialog').getByRole('button', { name: es ? 'Quitar' : 'Remove', exact: true });
  await expect(confirmar).toBeVisible();
  // La foto cambia entre el detalle y el POST. El mock resuelve el conflicto y la relectura sin simular el error.
  await page.evaluate(async ({ id, clave }) => {
    const ruta = '/src/api/mock/viajes.ts';
    const mock = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/viajes');
    const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(clave)!);
    const v = estado.viajes.find(x => x.id === id)!;
    v.tickets[0]!.personas.find(p => p.user_id === v.creado_por)!.presente = false;
    localStorage.setItem(clave, JSON.stringify(estado));
    mock.olvidarViajesMockParaTests();
  }, { id, clave });
  await confirmar.click();
  const aviso = page.getByRole('status').filter({ hasText: 'Luna Prado' });
  await expect(aviso).toHaveText(es ? 'Luna Prado es la única persona en un ticket.' : 'Luna Prado is the only person on a ticket.');
  await expect(fila).toBeVisible();
  await expect(fila.locator('.deslizable')).toHaveCount(0);
  await aviso.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)).then(() => true));
  const barra = page.locator('.appbar-block:visible');
  const a = (await aviso.boundingBox())!;
  expect(a.y + a.height).toBeLessThanOrEqual(Math.min((await barra.boundingBox())!.y, (await barra.locator('.appbar-fab').boundingBox())!.y));
  return aviso;
}

for (const idioma of ['es', 'en']) for (const width of [320, 390]) for (const accion of ['salir', 'quitar']) {
  const nombre = accion + '-' + idioma + '-' + width;
  test(nombre, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    const es = idioma === 'es';
    await preparar(page, idioma, accion === 'salir');
    const hoja = page.getByRole('dialog');
    if (accion === 'salir') {
      await page.getByRole('button', { name: es ? 'Configuración del viaje' : 'Trip settings' }).click();
      const salir = { name: es ? 'Salir del viaje' : 'Leave trip', exact: true };
      await page.getByRole('button', salir).click();
      await page.waitForTimeout(360); // La confirmación protege los primeros 350 ms.
      await hoja.getByRole('button', salir).click();
      await expect(hoja).toHaveAccessibleName(es ? 'Todavía no puedes salir de Cancún 2026' : "You can't leave Cancún 2026 yet");
      await expect(hoja.locator('.vjv-hoja-texto')).toHaveText(es
        ? 'Eres la única persona en un ticket. Pide que marquen a alguien más.'
        : "You're the only person on a ticket. Ask someone to mark another person.");
    }
    const mensaje = accion === 'salir' ? hoja.locator('.vjv-hoja-texto') : await intentarQuitar(page, es);
    await expect(mensaje).toBeInViewport({ ratio: 1 });
    expect(await mensaje.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(nombre + '.png'), animations: 'disabled' });
  });
}
