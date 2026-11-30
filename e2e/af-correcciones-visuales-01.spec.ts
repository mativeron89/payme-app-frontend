import { expect, test, type Page } from '@playwright/test';
import { ingresar, CORTE } from './_app';
import { sacarFoto } from './_camara';
import { abrirTusConsumos } from './_mesa';

/**
 * CORTE DEL VIERNES (APP-FE-FRIDAY-NO-PAY-GUARD-04) · los recorridos que
 * necesitan el checkout o el alta de tarjeta DUERMEN mientras el gate esté
 * activo, y leen el MISMO gate que la app: el `CORTE` de `_app.ts` sale del
 * decoder de produccion sobre la fuente que el mock sirve, asi que cuando el
 * dueno habilite los pagos vuelven solos, sin editar este archivo. Nunca un skip con `true`
 * fijo: eso es evidencia que no vuelve. `src/corteGuard.test.ts` censa cada
 * uno de estos skips y pone la suite roja ante uno nuevo o permanente.
 */
const MOTIVO = 'CORTE DEL VIERNES: el checkout del participante y el alta de tarjeta están cerrados en producción pública sin pagos; este recorrido vuelve solo cuando el dueño publique los pagos habilitados en money_rail.';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

async function acreditarPestanaMontada(page: Page, nombre: string) {
  const tab = page.getByRole('tab', { name: nombre, exact: true });
  const card = page.locator('.mounted-card');
  const [tabBox, cardBox] = await Promise.all([tab.boundingBox(), card.boundingBox()]);
  expect(Math.abs((tabBox?.y ?? 0) + (tabBox?.height ?? 0) - (cardBox?.y ?? 0))).toBeLessThanOrEqual(1);
}

test('Inicio y Amigos fusionan la pestaña activa con su tarjeta sin franja navy', async ({ page }) => {
  await ingresar(page);
  await expect(page.locator('.hdr-tabbed > .hdr-row').first()).toHaveCSS('height', '34px');
  await acreditarPestanaMontada(page, 'Cuenta');

  await page.goto('/#/amigos');
  await expect(page.locator('.hdr-tabbed > .hdr-row').first()).toHaveCSS('height', '34px');
  await acreditarPestanaMontada(page, 'Amigos');
  await page.getByRole('tab', { name: /^Solicitudes/ }).click();
  await expect(page.locator('.mounted-card')).toHaveCSS('border-top-left-radius', '22px');
  await expect(page.locator('.mounted-card')).toHaveCSS('border-top-right-radius', '0px');
});

test('Inicio y Social alinean su chrome sin mover pestañas ni burbujas', async ({ page }) => {
  await ingresar(page);
  // C318 · D1034 · en el Inicio la identidad de la banda es el saludo; en Avisos y Amigos, el logo.
  const centroDe = async (selector: string) => {
    const box = await page.locator(selector).first().boundingBox();
    expect(box).not.toBeNull();
    return box!.y + box!.height / 2;
  };
  const centroMarca = () => centroDe('.hdr-mark');

  await expect(page.locator('.hdr-inicio-marca .hdr-mark')).toBeVisible();
  const centroHome = await centroDe('.hdr-saludo');
  await page.goto('/#/avisos');
  const centroComun = await centroMarca();
  await page.goto('/#/amigos');
  const centroSocial = await centroMarca();

  expect(Math.abs(centroHome - centroComun)).toBeLessThanOrEqual(1);
  expect(Math.abs(centroSocial - centroComun)).toBeLessThanOrEqual(1);
  await acreditarPestanaMontada(page, 'Amigos');
});

test('el badge de Solicitudes no desplaza la etiqueta y queda anclado arriba-derecha', async ({ page }) => {
  await ingresar(page);
  await page.goto('/#/amigos');
  const tabConBadge = page.getByRole('tab', { name: /^Solicitudes/ });
  const badge = tabConBadge.locator('.btab-badge');
  const [antes, badgeBox] = await Promise.all([tabConBadge.boundingBox(), badge.boundingBox()]);
  expect(antes).not.toBeNull();
  expect(badgeBox).not.toBeNull();
  expect(badgeBox!.y).toBeLessThan(antes!.y + antes!.height / 2);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(antes!.x + antes!.width);

  await tabConBadge.click();
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click();
  const tabSinBadge = page.getByRole('tab', { name: 'Solicitudes', exact: true });
  await expect(tabSinBadge.locator('.btab-badge')).toHaveCount(0);
  const despues = await tabSinBadge.boundingBox();
  expect(despues).not.toBeNull();
  expect(Math.abs(despues!.x - antes!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(despues!.width - antes!.width)).toBeLessThanOrEqual(1);
});

test('Inicio alinea las tres pestañas con los extremos y el centro de la tarjeta', async ({ page }) => {
  await ingresar(page);
  const card = page.locator('.mounted-card');
  const cuenta = page.getByRole('tab', { name: 'Cuenta', exact: true });
  const estadisticas = page.getByRole('tab', { name: 'Estadísticas', exact: true });
  const asociadas = page.getByRole('tab', { name: 'Asociadas', exact: true });

  const cardBox = await card.boundingBox();
  expect(cardBox).not.toBeNull();

  await cuenta.click();
  const cuentaBox = await cuenta.boundingBox();
  expect(Math.abs((cuentaBox?.x ?? 0) - cardBox!.x)).toBeLessThanOrEqual(1);
  await expect(card).toHaveCSS('border-top-left-radius', '0px');
  await expect(card).toHaveCSS('border-top-right-radius', '22px');

  await estadisticas.click();
  const estadisticasBox = await estadisticas.boundingBox();
  expect(Math.abs(
    (estadisticasBox!.x + estadisticasBox!.width / 2)
      - (cardBox!.x + cardBox!.width / 2),
  )).toBeLessThanOrEqual(1);
  await expect(card).toHaveCSS('border-top-left-radius', '22px');
  await expect(card).toHaveCSS('border-top-right-radius', '22px');

  await asociadas.click();
  const asociadasBox = await asociadas.boundingBox();
  expect(Math.abs(
    (asociadasBox!.x + asociadasBox!.width)
      - (cardBox!.x + cardBox!.width),
  )).toBeLessThanOrEqual(1);
  await expect(card).toHaveCSS('border-top-left-radius', '22px');
  await expect(card).toHaveCSS('border-top-right-radius', '0px');
  await acreditarPestanaMontada(page, 'Asociadas');
});

/**
 * D177 · la tarjeta de título y el marco decorativo de «Escanea el ticket» se
 * fueron con la cámara en vivo. D212 · el marco tampoco está: en el medio va el
 * hueco de la foto. Lo que sigue valiendo es que nada se pise: la cabecera
 * arriba, la foto en el medio y los controles abajo.
 */
test('Escaneo (cámara): la cabecera, la foto y los controles no se pisan', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sacar foto', exact: true })).toBeEnabled();
  const [arriba, foto, controles] = await Promise.all([
    page.locator('.camara-arriba').boundingBox(),
    page.locator('.camara-foto').boundingBox(),
    page.locator('.camara-controles').boundingBox(),
  ]);
  expect(foto!.height).toBeGreaterThan(100);
  expect(foto!.y).toBeGreaterThanOrEqual(arriba!.y + arriba!.height);
  expect(foto!.y + foto!.height).toBeLessThanOrEqual(controles!.y);
});

/**
 * D285 + D289 (0.242.0): la tarjeta del ticket iba tal cual la especificación —la fila del título de 48 y debajo el
 * total y «Ver el ticket»—. D366 (canvas 2c del paquete de Claude Design): se parte en dos. La de título lleva sólo la
 * fila (83 de alto mínimo); a 10, otra tarjeta lleva el total a la izquierda y «Ver el ticket» a la derecha, en una
 * sola fila.
 */
test('División muestra el acceso al ticket compacto, sin subtítulo, al lado del total en su propia tarjeta (D366)', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);

  const card = page.locator('.ticket-title-card');
  const totalCard = page.locator('.ticket-total-card');
  const trigger = page.getByRole('button', { name: 'Ver el ticket', exact: true });
  await expect(totalCard.locator('.ticket-title-amount')).toHaveText('$840');
  await expect(trigger.locator('.tk-fold-sub')).toHaveCount(0);
  // H01 (dictamen A01 de Codex) · el total se mide por el rectángulo de su TEXTO (Range), no por su caja: la caja se
  // podía encoger y el texto quedar debajo del botón.
  const totalBox = await textoDelTotal(page);
  const [cardBox, filaBox, totalCardBox, triggerBox] = await Promise.all([
    card.boundingBox(), card.locator('.title-card-fila').boundingBox(),
    totalCard.boundingBox(), trigger.boundingBox(),
  ]);
  await expect(card).not.toContainText('La Parolaccia');
  await expect(card.locator('.ticket-title-amount, .ticket-title-fold')).toHaveCount(0);
  // La de título: el borde (1 + 1), el padding (16 + 16) y la fila de 48 = 82, con el mínimo de 83.
  expect(filaBox!.height).toBe(48);
  expect(cardBox!.height).toBeCloseTo(83, 0);
  // La del total, a 10: el total y el botón en la misma fila (el botón, a la derecha del total).
  expect(totalCardBox!.y - (cardBox!.y + cardBox!.height)).toBeCloseTo(10, 0);
  expect(triggerBox!.x).toBeGreaterThan(totalBox!.x + totalBox!.width);
  expect(Math.abs((triggerBox!.y + triggerBox!.height / 2) - (totalBox!.y + totalBox!.height / 2))).toBeLessThanOrEqual(2);
  // Compacto, a la medida de su contenido: con las medidas del canvas 2c (cuadro de 36, 10 de separación y el
  // texto 16/700 en la fuente display) mide unos 183 a 390 (medido en la corrida completa del 2026-10-18).
  expect(triggerBox?.width).toBeLessThan(200);
  // A la derecha: donde termina el contenido (padding 16 + borde 1).
  expect((totalCardBox!.x + totalCardBox!.width) - (triggerBox!.x + triggerBox!.width)).toBeCloseTo(17, 0);
});

/** El rectángulo del TEXTO del total (Range), no el de su caja. */
async function textoDelTotal(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const monto = document.querySelector('.ticket-total-card .ticket-title-amount')!;
    const rango = document.createRange();
    rango.selectNodeContents(monto);
    const r = rango.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  });
}

// ─── H01 · dictamen A01 de Codex (D390) sobre 0.253.0: «Ver el ticket» tapaba el total ───────────────────────────
//
// La fila del total no dejaba bajar de renglón al botón (`flex: none`, ~183 px) y el importe se podía encoger
// (`min-width: 0`) sin que su texto se acomodara: el texto quedaba DEBAJO del botón. Codex lo midió con $840 a 320 px
// y con $1,250.50 a 375 y 390. Acá, con el flujo real: el ticket del mock suma $840 y se cambia el precio de un plato
// para llegar a $1,250.50 y $12,345.67. Se mide el rectángulo del texto (Range) contra el del botón.

async function hastaComoDividen(page: Page): Promise<void> {
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);
  await expect(page.getByRole('radio', { name: /Pagar el total/ })).toBeVisible();
}

/** Cambia el precio de «Tagliatelle Bolognese» ($195) en la hoja del ticket y la cierra. */
async function precioDelTagliatelle(page: Page, precio: string): Promise<void> {
  await page.getByRole('button', { name: 'Ver el ticket', exact: true }).click();
  const hoja = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Modificar ítems' }).click();
  await page.getByRole('button', { name: 'Modificar Tagliatelle Bolognese', exact: true }).click();
  await page.getByRole('textbox', { name: 'Precio por unidad', exact: true }).fill(precio);
  await hoja.getByRole('button', { name: 'Listo', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Precio por unidad', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar hoja del ticket' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function medirElTotal(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const tarjeta = document.querySelector('.ticket-total-card')!;
    const monto = tarjeta.querySelector<HTMLElement>('.ticket-title-amount')!;
    const boton = tarjeta.querySelector('.ticket-title-fold')!.getBoundingClientRect();
    const rango = document.createRange();
    rango.selectNodeContents(monto);
    const texto = rango.getBoundingClientRect();
    const t = tarjeta.getBoundingClientRect();
    const dentro = (r: DOMRect) => r.left >= t.left - 0.5 && r.right <= t.right + 0.5;
    const ancho = Math.max(0, Math.min(texto.right, boton.right) - Math.max(texto.left, boton.left));
    const alto = Math.max(0, Math.min(texto.bottom, boton.bottom) - Math.max(texto.top, boton.top));
    return {
      interseccion: Math.round(ancho * alto * 100) / 100,
      textoDentro: dentro(texto),
      botonDentro: dentro(boton),
      desborda: monto.scrollWidth > monto.clientWidth + 0.5,
    };
  });
}

async function capturar(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  const solo = process.env.PAYME_E2E_CAPTURAS_SOLO?.split(',').map((n) => n.trim()).filter(Boolean);
  if (solo && !solo.includes(nombre)) return;
  await page.screenshot({ path: `${dir}/${nombre}.png`, animations: 'disabled' });
}

const TOTALES = [['$840', null], ['$1,250.50', '605.50'], ['$12,345.67', '11700.67']] as const;

for (const [ancho, alto] of [[320, 568], [375, 667], [390, 844]] as const) {
  test.describe(`H01 · a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: alto } });

    test(`🔴 el total se lee entero y «Ver el ticket» no lo tapa: $840, $1,250.50 y $12,345.67`, async ({ page }) => {
      await hastaComoDividen(page);
      const monto = page.locator('.ticket-total-card .ticket-title-amount');
      for (const [total, precio] of TOTALES) {
        if (precio) await precioDelTagliatelle(page, precio);
        // Control positivo: el total que se mide es el que se quiso poner.
        await expect(monto).toHaveText(total);
        // La captura va antes de las aserciones: también se toma cuando el caso falla (el «antes» del arreglo).
        if (ancho === 390 && total === '$1,250.50') await capturar(page, 'h01-390-1250');
        const m = await medirElTotal(page);
        expect(m.interseccion, `${total} a ${ancho}: el texto del total y el botón no se tocan`).toBe(0);
        expect(m.desborda, `${total} a ${ancho}: el texto no desborda su caja`).toBe(false);
        expect([m.textoDentro, m.botonDentro], `${total} a ${ancho}: los dos dentro de la tarjeta`).toEqual([true, true]);
      }
    });
  });
}

test('Configuración retira el cartel demo y conserva reinicio como fila compacta', async ({ page }) => {
  await ingresar(page);
  await page.goto('/#/mas');
  await expect(page.getByText(/^Modo demo:/)).toHaveCount(0);
  const reset = page.getByRole('button', { name: 'Reiniciar la demo', exact: true });
  await expect(reset).toBeVisible();
  await expect(reset).toHaveCSS('height', '44px');
});

test('Notificaciones conserva la invitación sólo en su tarjeta accionable', async ({ page }) => {
  await ingresar(page);
  await page.goto('/#/avisos');
  // D285-2 · la lista de la campana se llama «Avisos»: un solo título.
  await expect(page.getByRole('heading', { level: 1, name: 'Avisos', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Sumarme', exact: true })).toBeVisible();
  await expect(page.locator('.aviso-row').filter({ hasText: 'Sofía Fernández te invitó a una mesa' }))
    .toHaveCount(0);
});

async function hastaGarantia(page: Page) {
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);
  await page.getByRole('radio', { name: /Cada uno lo suyo/ }).click();
  const sumar = page.getByRole('button', { name: 'Un comensal más' });
  for (let i = 0; i < 4; i += 1) await sumar.click();
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
}

test('Garantía agrupa tarjetas, omite el rótulo redundante y usa flecha', async ({ page }) => {
  await hastaGarantia(page);
  /**
   * 🔴 **El testigo va PRIMERO, y el orden no es estilo.**
   *
   * `.gar-cards-group` sólo se renderiza con la superficie de garantía viva, o
   * sea con `money_rail` **ya aplicado** y los pagos habilitados: es un testigo
   * positivo **de la misma capability** que gatea la ausencia de abajo.
   *
   * Estaba al revés, y así la ausencia se afirmaba sobre una pantalla que podía
   * no haber recibido el config todavía: `toHaveCount(0)` se cumple de
   * inmediato, así que pasaba por llegar temprano, no por ser cierta. Es el
   * mismo falso verde que un mutante destapó en `alta-publica` durante F1.
   */
  await expect(page.locator('.gar-cards-group')).toBeVisible();
  await expect(page.getByText('¿Con qué garantizas?', { exact: true })).toHaveCount(0);
  await expect(page.locator('.gar-cards-group .gar-method-card')).toHaveCount(2);
  await expect(page.locator('.gar-cards-group .gar-other-card')).toHaveCount(1);
  const fab = page.getByRole('button', { name: 'Garantizar', exact: true });
  await expect(fab.locator('path[d="M4.5 12h15"]')).toHaveCount(1);
});

test('Compartir muestra la composición compacta y el CTA Continuar', async ({ page }) => {
  await hastaGarantia(page);
  await page.getByRole('radio', { name: /Santander.*4532/ }).click();
  await page.getByRole('button', { name: 'Garantizar', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Compartir la mesa', exact: true })).toBeVisible();
  await expect(page.locator('.share-actions')).toHaveCSS('display', 'grid');
  await expect(page.getByRole('button', { name: 'Continuar', exact: true })).toBeVisible();
});

test('Pagar separa resumen, propina, método y total sin duplicar el monto', async ({ page }) => {
  test.skip(CORTE.pagosCortados, MOTIVO);
  await hastaGarantia(page);
  await page.getByRole('radio', { name: /Santander.*4532/ }).click();
  await page.getByRole('button', { name: 'Garantizar', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await abrirTusConsumos(page);
  await page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true }).click();
  await page.getByRole('button', { name: 'Vino tinto (copa), $60', exact: true }).click();
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();

  const title = page.locator('.pay-title');
  await expect(title).toContainText('Consumos propios · $255');
  await expect(title).not.toContainText('$255$255');
  await expect(title.locator('.pay-title-amount')).toHaveCount(0);
  await expect(page.locator('.pay-total-card')).toContainText('Total a pagar');
  await page.getByRole('radio', { name: '5%', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Lupita', exact: true })).toBeVisible();
  await expect(page.locator('.pay-total-card')).toContainText('$265.50');
});
