import { expect, test, type Locator, type Page } from '@playwright/test';
import { hastaCompartir, pedidosDePropina, selectorDePropina } from './fixtures/mi-parte-d344';
import { abrirConfiguracionDeLaMesa, abrirTusConsumos } from './_mesa';

/**
 * C318 · D1018 (recomendaciones 2, 8, 14, 16 y 18) · D1015 · D360-3 · la
 * propina de la MESA en la hoja del engranaje, con los pagos apagados (mock).
 *
 * - Las pastillas muestran lo que guardó el dueño: «Sin fijar» (ninguna), 0 %,
 *   10 % o un monto propio. También cuando el valor cambia con la hoja abierta
 *   (la relectura de cada 10 s o al volver a la app).
 * - El 10 % inicial NO lo pone el front: es del backend (owner-first).
 * - El 0 % es de primera clase: mismo tamaño y no frena nada.
 * - 16 px, 44 px y 180 ms de cambio, sin transición con movimiento reducido.
 * - Ningún importe debajo de las pastillas (D360-3) ni de otra persona.
 *
 * Capturas a 320 px sólo con `PAYME_E2E_CAPTURAS`.
 */

async function capturar(page: Page, nombre: string, mostrar?: Locator): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  if (mostrar) await mostrar.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${dir}/${nombre}.png`, animations: 'disabled' });
}

type Valor = null | { tip_bps: number } | { tip_cents: number };

/** Cambia la propina guardada en el «servidor» del mock, sin recargar. */
async function guardarEnElServidor(page: Page, code: string, valor: Valor): Promise<void> {
  await page.evaluate(async ({ c, v }) => {
    const ruta = '/src/api/mock/store.ts';
    const module = await import(/* @vite-ignore */ ruta);
    const mesa = module.state.mesas.find((m: { code: string }) => m.code === c);
    if (!mesa) throw new Error(`no está la mesa ${c}`);
    mesa.tip_setting = v;
    module.persist();
  }, { c: code, v: valor });
}

/** La relectura de la mesa que hace la app al volver a primer plano. */
async function releerLaMesa(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

/** Cuenta las lecturas de la mesa (`api.getMesa`) para saber que una relectura ya volvió. */
async function contarLecturas(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
    const w = window as unknown as { __lecturas: number };
    w.__lecturas = 0;
    const original = api.getMesa as (...a: unknown[]) => Promise<unknown>;
    api.getMesa = async (...a: unknown[]) => {
      const r = await original(...a);
      w.__lecturas += 1;
      return r;
    };
  });
}
const lecturas = (page: Page) => page.evaluate(() => (window as unknown as { __lecturas: number }).__lecturas);

/** Dispara una relectura y espera a que vuelva (y a que React dibuje lo leído). */
async function releerYEsperar(page: Page): Promise<void> {
  const antes = await lecturas(page);
  await releerLaMesa(page);
  await expect.poll(() => lecturas(page)).toBeGreaterThan(antes);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function hastaLaHoja(page: Page): Promise<string> {
  const code = await hastaCompartir(page, { ocr: 'descuento', modo: 'consumo' });
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
  return code;
}

const pastilla = (page: Page, nombre: string) => selectorDePropina(page).getByRole('button', { name: nombre, exact: true });
const NOMBRES = ['0%', '5%', '10%', '15%', '20%', 'Monto en pesos'];

async function marcadas(page: Page): Promise<string[]> {
  const fuera: string[] = [];
  for (const n of NOMBRES) if ((await pastilla(page, n).getAttribute('aria-pressed')) === 'true') fuera.push(n);
  return fuera;
}

test.use({ viewport: { width: 320, height: 740 } });

test.describe('C318 · la propina de la mesa en la hoja del engranaje', () => {
  test('🔴 las pastillas reflejan lo que guardó el servidor: Sin fijar, 0 %, 10 % y monto propio', async ({ page }) => {
    const code = await hastaLaHoja(page);
    const casos: Array<[Valor, string[], string | null]> = [
      [null, [], null],
      [{ tip_bps: 0 }, ['0%'], null],
      [{ tip_bps: 1000 }, ['10%'], null],
      [{ tip_cents: 15050 }, ['Monto en pesos'], '150.50'],
    ];
    for (const [valor, esperadas, campo] of casos) {
      await guardarEnElServidor(page, code, valor);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
      await abrirConfiguracionDeLaMesa(page);
      await expect(selectorDePropina(page)).toBeVisible();
      expect(await marcadas(page), JSON.stringify(valor)).toEqual(esperadas);
      if (campo === null) await expect(selectorDePropina(page).getByRole('textbox')).toHaveCount(0);
      else await expect(selectorDePropina(page).getByRole('textbox')).toHaveValue(campo);
      await page.keyboard.press('Escape');
    }
    // Ninguno de estos pasos le mandó una propina al servidor: sólo se leyó.
    expect(await pedidosDePropina(page)).toBe(0);
  });

  test('🔴 si el valor del servidor cambia con la hoja abierta, las pastillas y el campo lo siguen', async ({ page }) => {
    const code = await hastaLaHoja(page);
    await abrirConfiguracionDeLaMesa(page);
    expect(await marcadas(page)).toEqual([]);

    await guardarEnElServidor(page, code, { tip_cents: 15050 });
    await releerLaMesa(page);
    await expect(pastilla(page, 'Monto en pesos')).toHaveAttribute('aria-pressed', 'true');
    // Marcado «Monto en pesos» tiene que mostrar el monto, no un campo cerrado.
    await expect(selectorDePropina(page).getByRole('textbox')).toHaveValue('150.50');

    await guardarEnElServidor(page, code, { tip_bps: 1000 });
    await releerLaMesa(page);
    await expect(pastilla(page, '10%')).toHaveAttribute('aria-pressed', 'true');
    expect(await marcadas(page)).toEqual(['10%']);
    await expect(selectorDePropina(page).getByRole('textbox')).toHaveCount(0);

    await guardarEnElServidor(page, code, null);
    await releerLaMesa(page);
    await expect(pastilla(page, '10%')).toHaveAttribute('aria-pressed', 'false');
    expect(await marcadas(page)).toEqual([]);
    expect(await pedidosDePropina(page)).toBe(0);
  });

  test('🔴 e06:H1 · con 10 % guardado, lo que se tipea en «Monto en pesos» no se pisa al releer el mismo valor', async ({ page }) => {
    const code = await hastaLaHoja(page);
    await guardarEnElServidor(page, code, { tip_bps: 1000 });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
    await contarLecturas(page);
    await abrirConfiguracionDeLaMesa(page);
    await expect(pastilla(page, '10%')).toHaveAttribute('aria-pressed', 'true');
    await pastilla(page, 'Monto en pesos').click();
    const campo = selectorDePropina(page).getByRole('textbox');
    await campo.pressSequentially('12');
    await expect(campo).toHaveValue('12');
    // Tres relecturas con el MISMO valor guardado (otro objeto, mismo 10 %): el campo sigue abierto con lo tipeado.
    for (let i = 0; i < 3; i += 1) {
      await releerYEsperar(page);
      await expect(campo).toBeVisible();
      await expect(campo).toHaveValue('12');
    }
    await expect(pastilla(page, '10%')).toHaveAttribute('aria-pressed', 'true');
    expect(await lecturas(page)).toBeGreaterThanOrEqual(3);
    expect(await pedidosDePropina(page)).toBe(0);
  });

  test('🔴 e06:H1 · dos montos propios distintos del servidor: el campo muestra cada uno', async ({ page }) => {
    const code = await hastaLaHoja(page);
    await guardarEnElServidor(page, code, { tip_cents: 15050 });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
    await contarLecturas(page);
    await abrirConfiguracionDeLaMesa(page);
    const campo = selectorDePropina(page).getByRole('textbox');
    await expect(pastilla(page, 'Monto en pesos')).toHaveAttribute('aria-pressed', 'true');
    await expect(campo).toHaveValue('150.50');
    // Mismo tipo («Monto en pesos»), otro monto: la clave del valor cambia y el campo lo sigue.
    await guardarEnElServidor(page, code, { tip_cents: 20000 });
    await releerYEsperar(page);
    await expect(campo).toHaveValue('200.00');
    await expect(pastilla(page, 'Monto en pesos')).toHaveAttribute('aria-pressed', 'true');
    expect(await marcadas(page)).toEqual(['Monto en pesos']);
    // Y el mismo monto releído no cambia nada.
    await releerYEsperar(page);
    await expect(campo).toHaveValue('200.00');
    expect(await pedidosDePropina(page)).toBe(0);
  });

  test('🔴 elegir 0 % se guarda y no frena nada: se eligen platos y se guarda la parte', async ({ page }) => {
    await hastaLaHoja(page);
    await abrirConfiguracionDeLaMesa(page);
    await pastilla(page, '0%').click();
    await expect(pastilla(page, '0%')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => pedidosDePropina(page)).toBe(1);
    await expect(selectorDePropina(page).getByRole('status')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await abrirTusConsumos(page);
    await page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true }).click();
    await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
    await expect(page.getByText('Listo, quedó guardado', { exact: true })).toBeVisible();
  });

  test('🔴 a 320 px: 0 % del mismo tamaño, 44 px de alto, 16 px de letra y cambio de 180 ms; sin importes', async ({ page }) => {
    await hastaLaHoja(page);
    await abrirConfiguracionDeLaMesa(page);
    const cajas = [];
    for (const n of ['0%', '5%', '10%', '15%', '20%']) cajas.push((await pastilla(page, n).boundingBox())!);
    for (const caja of cajas) {
      expect(Math.abs(caja.width - cajas[0]!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(caja.height - cajas[0]!.height)).toBeLessThanOrEqual(1);
      expect(caja.height).toBeGreaterThanOrEqual(44);
    }
    const estilo = await pastilla(page, '0%').evaluate((b) => {
      const c = getComputedStyle(b);
      return { letra: parseFloat(c.fontSize), duracion: c.transitionDuration, curva: c.transitionTimingFunction };
    });
    expect(estilo.letra).toBeGreaterThanOrEqual(16);
    expect(estilo.duracion.split(',').map((d) => d.trim())).toEqual(['0.18s', '0.18s', '0.18s']);
    expect(estilo.curva).toContain('ease-in-out');
    // e06:H2 · «Monto en pesos» ocupa la fila entera (el ancho de las cinco pastillas) y su texto no desborda.
    const otro = pastilla(page, 'Monto en pesos');
    const cajaOtro = (await otro.boundingBox())!;
    const cajaGrupo = (await selectorDePropina(page).locator('.propina-mesa-opciones').boundingBox())!;
    expect(Math.abs(cajaOtro.width - cajaGrupo.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(cajaOtro.x - cajaGrupo.x)).toBeLessThanOrEqual(1);
    const desborde = await otro.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(desborde.scroll).toBeLessThanOrEqual(desborde.client);
    const tituloLetra = await selectorDePropina(page).locator('.propina-mesa-titulo')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(tituloLetra).toBeGreaterThanOrEqual(16);

    // Sin cargo por servicio en este ticket: ningún «$» en el selector, con cualquier pastilla elegida (D360-3), y
    // ningún porcentaje que no sea el rótulo de una pastilla.
    for (const n of ['10%', '0%']) {
      await pastilla(page, n).click();
      await expect(pastilla(page, n)).toHaveAttribute('aria-pressed', 'true');
      await expect(selectorDePropina(page).getByRole('status')).toHaveCount(0);
      const texto = await selectorDePropina(page).innerText();
      expect(texto).not.toContain('$');
      expect(texto.match(/\d+\s?%/g)).toEqual(['0%', '5%', '10%', '15%', '20%']);
      expect(texto).not.toContain('Nadie más');
    }
    await pastilla(page, '10%').click();
    await expect(selectorDePropina(page).getByRole('status')).toHaveCount(0);
    // Los botones de texto del selector («Quitar la propina», «Fijar»), también a 16 px.
    const quitar = selectorDePropina(page).getByRole('button', { name: 'Quitar la propina', exact: true });
    expect(await quitar.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    expect((await quitar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await capturar(page, 'c318-01-propina-de-la-mesa-320', selectorDePropina(page));
    await pastilla(page, 'Monto en pesos').click();
    const fijar = selectorDePropina(page).getByRole('button', { name: 'Fijar', exact: true });
    expect(await fijar.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  });

  test('🔴 movimiento reducido: el cambio de pastilla no se anima', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await hastaLaHoja(page);
    await abrirConfiguracionDeLaMesa(page);
    const duraciones = await pastilla(page, '10%').evaluate((b) => getComputedStyle(b).transitionDuration);
    for (const d of duraciones.split(',')) expect(d.trim()).toBe('0s');
  });
});
