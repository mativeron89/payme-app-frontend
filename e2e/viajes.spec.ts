import { expect, test, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';
import { camarasAbiertas, sacarFoto } from './_camara';

/**
 * AF-VIAJES · D242 · los recorridos de Viajes con la capacidad ENCENDIDA (el
 * seam del mock; el dueño la publica apagada hasta el Aviso). Sin la capacidad,
 * nada cambia: `viajes-apagado.spec.ts`.
 *
 * El mock replica App Backend 2.171.0 con la semilla del prototipo de Mati:
 * «Cancún 2026» (abierto, 4 personas; Debes $542; Diego no eligió en «Mariscos
 * El Faro»), «Monterrey fin de semana» (esperando pagos; Luis marcó $750 y
 * Sofía debe $300), «Oaxaca puente» y «Valle de Bravo» (cerrados) y la
 * invitación de Sofía a «Mazatlán diciembre».
 */
const CANCUN = 'd1000000-0000-4000-8000-000000000001';
const MONTERREY = 'd1000000-0000-4000-8000-000000000002';
const OAXACA = 'd1000000-0000-4000-8000-000000000003';
const MAZATLAN = 'd1000000-0000-4000-8000-000000000005';
const MARISCOS = 'd2000000-0000-4000-8000-000000000105';

async function conViajes(page: Page, extra: Record<string, string> = {}): Promise<void> {
  await page.addInitScript((seams) => {
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    for (const [k, v] of Object.entries(seams)) localStorage.setItem(k, v);
  }, extra);
  // D276-1 · el día de la corrida no decide a dónde va «Nueva» (`_app.ts`).
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
}

/** D250 · dentro de Cancún abierto, el círculo de la cámara escanea para el viaje. */
/** D263 · «¿Quién pagó?» también tiene casillas con los nombres: la de «¿Quiénes estuvieron?», por su grupo. */
function presente(page: Page, nombre: RegExp) {
  return page.getByRole('group', { name: '¿Quiénes estuvieron?', exact: true }).getByRole('checkbox', { name: nombre });
}

function circuloDelViaje(page: Page) {
  return page.getByRole('button', { name: 'Escanear ticket para Cancún 2026', exact: true });
}

/** D279 · «Cerrar viaje» y «Salir del viaje» están en Configuración del viaje abierto. */
async function aConfiguracion(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Configuración' }).click();
  await expect(page.getByRole('heading', { name: 'Configuración', level: 1 })).toBeVisible();
}

/** Navegación de la app (sin recargar: lo escaneado vive en memoria). */
async function ir(page: Page, ruta: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState(null, '', u);
    dispatchEvent(new PopStateEvent('popstate'));
  }, ruta);
}

test('1a · D266 · Inicio: «Viajes» reemplaza a «Asociadas»; «Crear viaje» y «Cerrados», con los cerrados debajo', async ({ page }) => {
  await conViajes(page);
  await expect(page.getByRole('tab', { name: 'Asociadas', exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  const inicio = page.url();
  // D274 · «Cerrados», sin la cantidad.
  const cerrados = page.getByRole('button', { name: 'Cerrados', exact: true });
  // Sin «Abiertos» ni un segundo «Crear viaje»: los abiertos están en la pantalla principal (D265).
  // D302 · con «Próximos» entre los dos.
  await expect(page.locator('button.vj-lanzador')).toHaveText(['Crear viaje', 'Próximos', 'Cerrados']);
  await expect(page.getByRole('button', { name: /Abiertos/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Crear viaje/ })).toHaveCount(1);
  // Al entrar, la lista de cerrados oculta; «Cerrados» la muestra.
  await expect(cerrados).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.vj-inicio-fila')).toHaveCount(0);
  await cerrados.click();
  await expect(cerrados).toHaveAttribute('aria-pressed', 'true');
  // D255-6 · cada fila, sólo la inicial y el nombre.
  await expect(page.locator('.vj-inicio-fila')).toHaveText(['OOaxaca puente', 'VValle de Bravo']);
  expect(page.url()).toBe(inicio);
  // Y la oculta.
  await cerrados.click();
  await expect(page.locator('.vj-inicio-fila')).toHaveCount(0);
  // En otra pestaña la lista no está; al volver a Viajes, de nuevo oculta.
  await cerrados.click();
  await page.getByRole('tab', { name: 'Pago', exact: true }).click();
  await expect(page.getByText('Oaxaca puente', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  await expect(cerrados).toHaveAttribute('aria-pressed', 'false');
  await cerrados.click();
  // Tocar un viaje lo abre.
  await page.getByText('Oaxaca puente', { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-cerrado/${OAXACA}$`));
});

test('D245 · la pantalla del viaje: el monto en rojo con «−», «Miembros» se abre y los dos botones', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await expect(page.getByRole('heading', { name: 'Cancún 2026', level: 1 })).toBeVisible();
  await expect(page.locator('.vjv-monto-deuda')).toHaveText(/^\u2212\$542/);
  await expect(page.getByText('Tu balance', { exact: true })).toHaveCount(0);
  await expect(page.getByText('¿Qué significa mi balance?', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Es lo que pagaste menos lo que te corresponde/)).toHaveCount(0);
  await expect(page.getByText(/Al cerrar el viaje se proponen transferencias/)).toHaveCount(0);
  const agregar = page.getByRole('button', { name: 'Agregar gasto', exact: true });
  await expect(agregar).toHaveCSS('background-color', 'rgb(16, 30, 59)');
  await expect(agregar).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.getByText('Mariscos El Faro', { exact: true })).toHaveCount(0);
  const miembros = page.getByRole('button', { name: /^Miembros/ });
  await expect(miembros).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Sofía Ramírez', { exact: true })).toHaveCount(0);
  await miembros.click();
  await expect(miembros).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Sofía Ramírez', { exact: true })).toBeVisible();
  // D245 · con su foto quien la tiene (Luis y Sofía en el mock).
  await expect(page.locator('.vjv-miembros-lista .vj-avatar-foto')).toHaveCount(2);
  await page.getByRole('button', { name: 'Agregar gasto', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-gasto/${CANCUN}$`));
  await expect(page.getByRole('heading', { name: 'Agregar gasto', level: 1 })).toBeVisible();
  await expect(page.getByText('¿Entre quiénes?', { exact: true })).toBeVisible();
});

test('1d/1e · crear e invitar desde Amigos y por @usuario', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/viaje-nuevo');
  await page.getByLabel('Nombre del viaje').fill('Puebla 2026');
  const buscar = page.getByPlaceholder('Busca en Amigos o escribe @usuario');
  await buscar.fill('sof');
  await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
  await buscar.fill('@mari');
  await expect(page.getByText('Otros usuarios de PayMe', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
  await page.getByRole('button', { name: 'Crear viaje', exact: true }).click();
  await expect(page).toHaveURL(/\/viaje\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Puebla 2026' })).toBeVisible();
});

test('1d · el 429 del dueño se dice, sin crear nada', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.viajes.limite.v1': '429' });
  await ir(page, '/viaje-nuevo');
  await page.getByLabel('Nombre del viaje').fill('Puebla 2026');
  await page.getByPlaceholder('Busca en Amigos o escribe @usuario').fill('sof');
  await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
  await page.getByRole('button', { name: 'Crear viaje', exact: true }).click();
  await expect(page.getByText('Muchas invitaciones seguidas. Prueba en unos minutos.')).toBeVisible();
  await expect(page).toHaveURL(/\/viaje-nuevo$/);
});

test('1f · aceptar la invitación desde Avisos suma al viaje', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/avisos');
  await expect(page.getByText('Sofía Ramírez te invitó al viaje Mazatlán diciembre.', { exact: false })).toBeVisible();
  // La única invitación pendiente de la bandeja (las solicitudes de amistad viven en Amigos).
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click();
  await expect(page.getByText(/· Aceptaste$/)).toBeVisible();
  await ir(page, `/viaje/${MAZATLAN}`);
  await expect(page.getByRole('heading', { name: 'Mazatlán diciembre' })).toBeVisible();
});

test('1f · rechazar la invitación no suma: el viaje da el 404 de siempre', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/avisos');
  await expect(page.getByText('Sofía Ramírez te invitó al viaje Mazatlán diciembre.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Rechazar', exact: true }).click();
  await expect(page.getByText(/· Rechazaste$/)).toBeVisible();
  await ir(page, `/viaje/${MAZATLAN}`);
  await expect(page.getByText('Este viaje ya no está disponible.')).toBeVisible();
});

test('1g/1h · escanear dentro del viaje, en partes iguales y sin Diego', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.viajes.fecha.v1': '2026-10-09T14:20' });
  await ir(page, `/viaje/${CANCUN}`);
  await expect(page.locator('.vjv-monto-deuda')).toHaveText(/^\u2212\$542/);
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket-nuevo/${CANCUN}$`));
  await expect(page.getByRole('heading', { name: 'Ticket nuevo' })).toBeVisible();
  // D255-6 · D263 · «¿Quién pagó?», con «Tú» marcado por defecto y sólo «Tú».
  const quienPago = page.getByRole('group', { name: '¿Quién pagó?', exact: true });
  await expect(quienPago.getByRole('checkbox', { name: 'Tú', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(quienPago.locator('[role="checkbox"][aria-checked="true"]')).toHaveCount(1);
  await page.getByRole('radio', { name: /En partes iguales/ }).click();
  await expect(page.getByText('Se divide entre los marcados. Desmarca a quien no estuvo.')).toBeVisible();
  await presente(page, /Diego Torres/).click();
  await expect(presente(page, /Diego Torres/)).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Compartir con el viaje', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  // Pagué $840 y me tocan $280 (entre los tres que estuvieron): −$542 + $560 = $18 a favor, en verde.
  await expect(page.locator('.vjv-monto-a-favor')).toHaveText(/^\$18/);
  await page.getByRole('button', { name: 'Ver balance del viaje', exact: true }).click();
  // En Consumos, el más nuevo arriba, con su total (respuesta A).
  const primero = page.locator('.vjb-consumo').first();
  await expect(primero).toContainText('Tacos El Güero');
  await expect(primero.locator('.vjb-consumo-monto')).toHaveText('$840');
  // Y lo pagué yo: «Pagó» suma los $840 a los $960 de Bar La Ola.
  await page.getByRole('tab', { name: 'Miembros', exact: true }).click();
  await expect(page.locator('.vjb-fila').filter({ hasText: 'Tú' }).locator('.vjb-cifra')).toHaveText('$1,800');
});

test('🔴 D250 · en el viaje no está «Escanear ticket»: el círculo escanea para el viaje y el escaneo lo dice', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await expect(page.getByRole('button', { name: 'Agregar gasto', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escanear ticket', exact: true })).toHaveCount(0);
  const circulo = circuloDelViaje(page);
  await expect(circulo).toHaveText('Escanear');
  // El título no espera la red: con el dueño lento, el nombre que dejó el viaje ya está.
  await page.evaluate(() => localStorage.setItem('payme.app.mock.latencia.v1', '5000'));
  await circulo.click();
  await expect(page).toHaveURL(new RegExp(`/scan/${CANCUN}$`));
  await expect(page.getByRole('heading', { name: 'Ticket para Cancún 2026', level: 1 })).toBeVisible({ timeout: 1500 });
});

test('D250 · desde un ticket del viaje abierto, el círculo también escanea para el viaje', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje-balance/${CANCUN}`);
  await page.locator('.vjb-consumo').filter({ hasText: 'Bar La Ola' }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket/${CANCUN}\\.`));
  await circuloDelViaje(page).click();
  await expect(page).toHaveURL(new RegExp(`/scan/${CANCUN}$`));
});

test('D250 · desde Balance, el círculo también escanea para el viaje', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje-balance/${CANCUN}`);
  await expect(page.getByRole('tab', { name: 'Consumos', exact: true })).toBeVisible();
  await circuloDelViaje(page).click();
  await expect(page).toHaveURL(new RegExp(`/scan/${CANCUN}$`));
});

test('D250 · desde Inicio y con el viaje esperando pagos, el círculo de siempre', async ({ page }) => {
  await conViajes(page);
  const nueva = page.getByRole('button', { name: 'Escanear', exact: true });
  await nueva.click();
  await expect(page).toHaveURL(/\/scan$/);
  await expect(page.getByRole('heading', { name: 'Escanea el ticket', level: 1 })).toBeVisible();
  await ir(page, `/viaje/${MONTERREY}`);
  await expect(page.getByText('Monterrey fin de semana', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Escanear ticket para/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await expect(page).toHaveURL(/\/scan$/);
});

test('D250 · el escaneo de un viaje recargado pide el nombre para su título', async ({ page }) => {
  await conViajes(page);
  await page.goto(`/scan/${CANCUN}`);
  await expect(page.getByRole('heading', { name: 'Ticket para Cancún 2026', level: 1 })).toBeVisible();
});

test('la cámara del viaje no ofrece «Cargarlo a mano» (el ticket exige el recibo)', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.n179.ocr.v1': 'no_items' });
  await ir(page, `/viaje/${CANCUN}`);
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  await expect(page.getByText('No pudimos leer el ticket', { exact: true })).toBeVisible();
  await expect(page.getByText('Prueba sacar la foto de nuevo con más luz.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cargarlo a mano', exact: true })).toHaveCount(0);
  // «Volver» de la cámara del viaje vuelve al viaje.
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
});

test('1k · el mismo ticket escaneado otra vez no se carga dos veces', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.viajes.huella.v1': 'h1' });
  await ir(page, `/viaje/${CANCUN}`);
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  await page.getByRole('radio', { name: /Pagar el total/ }).click();
  await page.getByRole('button', { name: 'Compartir con el viaje', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  await expect(page.getByText('Este ticket ya está en el viaje', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Elegir lo que consumí', exact: true })).toBeVisible();
});

test('1i · elegir lo que consumí cambia el balance; nunca se ve qué eligió otro', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje-ticket/${CANCUN}.${MARISCOS}`);
  await expect(page.getByText('Diego · falta elegir', { exact: true })).toBeVisible();
  await expect(page.getByText('¿Qué consumiste?', { exact: true })).toBeVisible();
  await page.getByText('Tacos de pescado (3)', { exact: true }).click();
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  // $542 + $285 de los tacos, en rojo con el «−».
  await expect(page.locator('.vjv-monto-deuda')).toHaveText(/^\u2212\$827/);
});

test('D244 · carga manual: «Listo» pide una descripción y un monto mayor que cero', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje-gasto/${CANCUN}`);
  const listo = page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true });
  const descripcion = page.getByLabel('Descripción', { exact: true });
  const monto = page.getByLabel('Monto', { exact: true });
  await expect(listo).toBeDisabled();
  await descripcion.fill('Gasolina');
  await expect(listo).toBeDisabled();
  await monto.fill('0');
  await expect(listo).toBeDisabled();
  for (const invalido of ['−5.00', '1a2']) {
    await monto.fill(invalido);
    await expect(monto).toHaveValue('0');
    await expect(listo).toBeDisabled();
  }
  await monto.fill('1,250.50');
  await expect(listo).toBeEnabled();
  await expect(page.getByText('Total $1,250.50', { exact: true })).toBeVisible();
  await descripcion.fill('   ');
  await expect(listo).toBeDisabled();
});

test('D244 · carga manual de punta a punta: «Listo» guarda, vuelve al viaje y el gasto aparece primero', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await page.getByRole('button', { name: 'Agregar gasto', exact: true }).click();
  await page.getByLabel('Descripción', { exact: true }).fill('Gasolina');
  await page.getByLabel('Monto', { exact: true }).fill('900');
  // Diego no va: entre tres, $300 cada uno.
  await presente(page, /Diego Torres/).click();
  await expect(presente(page, /Diego Torres/)).toHaveAttribute('aria-checked', 'false');
  // Un doble toque es un solo gasto (la llave de idempotencia y el botón apagado mientras guarda).
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).dblclick();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  await expect(page.getByText('Cargaste el gasto.', { exact: true })).toBeVisible();
  // −$542 + $900 − $300 = $58 a favor.
  await expect(page.locator('.vjv-monto-a-favor')).toHaveText(/^\$58/);
  await page.getByRole('button', { name: 'Ver balance del viaje', exact: true }).click();
  const primero = page.locator('.vjb-consumo').first();
  await expect(primero).toContainText('Gasolina');
  await expect(primero.locator('.vjb-consumo-monto')).toHaveText('$900');
  await expect(page.locator('.vjb-consumo').filter({ hasText: 'Gasolina' })).toHaveCount(1);
  await page.getByRole('tab', { name: 'Miembros', exact: true }).click();
  await expect(page.locator('.vjb-fila').filter({ hasText: 'Tú' }).locator('.vjb-cifra')).toHaveText('$1,860');
  // Se abre como un ticket «En partes iguales», con Diego desmarcado.
  await page.getByRole('tab', { name: 'Consumos', exact: true }).click();
  await primero.click();
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket/${CANCUN}\\.`));
  await expect(page.getByRole('checkbox', { name: /Diego Torres/ })).toHaveAttribute('aria-checked', 'false');
});

test('D244 · si alguien de los elegidos salió del viaje: se avisa, se vuelve a pedir el viaje y no se borra lo escrito', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.viajes.gasto.v1': 'alguien_salio' });
  await ir(page, `/viaje-gasto/${CANCUN}`);
  await expect(presente(page, /Diego Torres/)).toBeVisible();
  await page.getByLabel('Descripción', { exact: true }).fill('Gasolina');
  await page.getByLabel('Monto', { exact: true }).fill('900');
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page.getByText('Alguien ya no está en el viaje. Revisa entre quiénes.', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/viaje-gasto/${CANCUN}$`));
  // Diego ya no está en la lista; lo escrito sigue.
  await expect(presente(page, /Diego Torres/)).toHaveCount(0);
  await expect(page.getByLabel('Descripción', { exact: true })).toHaveValue('Gasolina');
  await expect(page.getByLabel('Monto', { exact: true })).toHaveValue('900');
  // Y ahora sí se carga, entre los tres que quedan.
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  await expect(page.getByText('Cargaste el gasto.', { exact: true })).toBeVisible();
});

test('D244 · si la respuesta se pierde, reintentar es el mismo gasto (la misma llave), nunca otro', async ({ page }) => {
  await conViajes(page, { 'payme.app.mock.viajes.gasto.v1': 'respuesta_perdida' });
  await ir(page, `/viaje-gasto/${CANCUN}`);
  await page.getByLabel('Descripción', { exact: true }).fill('Gasolina');
  await page.getByLabel('Monto', { exact: true }).fill('900');
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page.getByText('No pudimos guardarlo. Prueba de nuevo.', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/viaje-gasto/${CANCUN}$`));
  await page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${CANCUN}$`));
  await page.getByRole('button', { name: 'Ver balance del viaje', exact: true }).click();
  await expect(page.locator('.vjb-consumo').first()).toContainText('Gasolina');
  await expect(page.locator('.vjb-consumo').filter({ hasText: 'Gasolina' })).toHaveCount(1);
});

test('D245 · Balance: «Consumos» (el más nuevo arriba, abre el ticket) y «Miembros»', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje-balance/${CANCUN}`);
  // D255-3 · sin la burbuja «Balance»: las pestañas en la cabecera.
  await expect(page.getByRole('heading', { name: 'Balance' })).toHaveCount(0);
  await expect(page.locator('header.hdr').getByRole('tab', { name: 'Consumos', exact: true })).toHaveAttribute('aria-selected', 'true');
  const consumos = page.locator('.vjb-consumo');
  await expect(consumos).toHaveCount(5);
  await expect(consumos.first()).toContainText('Mariscos El Faro');
  await expect(consumos.first()).toContainText('Falta que elija 1');
  await expect(consumos.last()).toContainText('Fonda Doña Mary');
  await page.getByRole('tab', { name: 'Miembros', exact: true }).click();
  await expect(page.locator('.vjb-miembros .vjb-fila')).toHaveCount(4);
  // Lo que pagó cada uno, del dueño (`pagado_cents`): $960, $4,040, $1,280 y $380.
  await expect(page.locator('.vjb-miembros .vjb-cifra')).toHaveText(['$960', '$4,040', '$1,280', '$380']);
  // Luis y Sofía tienen foto en el mock; Diego y yo, iniciales.
  const fotos = page.locator('.vjb-miembros .vj-avatar-foto');
  await expect(fotos).toHaveCount(2);
  for (const src of await fotos.evaluateAll((xs) => xs.map((x) => (x as HTMLImageElement).src))) expect(src).toMatch(/^blob:/);
  await expect(page.locator('.vjb-miembros .vjb-fila').filter({ hasText: 'Diego Torres' }).locator('.vj-avatar')).toHaveText('DT');
  await page.getByRole('tab', { name: 'Consumos', exact: true }).click();
  await consumos.first().click();
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket/${CANCUN}\\.${MARISCOS}$`));
});

test('1m/1n · cerrar con alguien sin elegir y el ida y vuelta de «Ya pagué»', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await aConfiguracion(page);
  await page.getByRole('button', { name: 'Cerrar viaje', exact: true }).click();
  await expect(page.getByText(/Diego Torres todavía no eligió en Mariscos El Faro del 8 oct\. Si cierras ahora, los \$565 que faltan se le asignan a Diego\./)).toBeVisible();
  await page.waitForTimeout(360); // Protección temporal de la confirmación.
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar viaje', exact: true }).click();
  await expect(page.getByText(/Tú le transfieres \$542 a Luis Pérez/)).toBeVisible();
  await page.getByRole('button', { name: 'Ya pagué', exact: true }).click();
  await expect(page.getByText('Esperando que Luis confirme', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ya pagué', exact: true })).toBeVisible();
});

test('1o/1p · «No me llegó» y «Recibí»: con todo pagado pasa a Cerrados', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${MONTERREY}`);
  await expect(page.getByText('Luis marcó que te pagó. Revisa tu banco y confírmalo.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'No me llegó', exact: true }).click();
  await page.waitForTimeout(360);
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, no me llegó', exact: true }).click();
  await expect(page.getByText('Luis marcó que te pagó. Revisa tu banco y confírmalo.', { exact: true })).toHaveCount(0);
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: 'Recibí', exact: true }).first().click();
    // ESPERA_RECIBI_MS = 350: deja pasar la protección contra el doble toque con margen.
    await page.waitForTimeout(450);
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, recibí', exact: true }).click();
  }
  await expect(page).toHaveURL(new RegExp(`/viaje-cerrado/${MONTERREY}$`));
});

test('1q · salir: con consumos no; sin consumos sí', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await aConfiguracion(page);
  await page.getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await page.waitForTimeout(360); // Protección temporal de la confirmación.
  await page.getByRole('dialog').getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await expect(page.getByText('Todavía no puedes salir de Cancún 2026', { exact: true })).toBeVisible();
  // H02 · D242-1: marcar «Ya pagué» solo no alcanza.
  await expect(page.getByText(/Podrás salir cuando se cierre el viaje y tus transferencias estén confirmadas\.$/)).toBeVisible();
});

test('1h → 1i · «Por lo que pidió cada uno» lleva a elegir lo propio del ticket recién cargado', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  await expect(page.getByRole('radio', { name: /Por lo que pidió cada uno/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Compartir con el viaje', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket/${CANCUN}\\.[0-9a-f-]{36}$`));
  await expect(page.getByText('¿Qué consumiste?', { exact: true })).toBeVisible();
  await expect(page.getByText('Tagliatelle Bolognese', { exact: true })).toBeVisible();
});

test('1q · sin consumos se sale: la invitación aceptada y salir del viaje', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/avisos');
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click();
  await expect(page.getByText(/· Aceptaste$/)).toBeVisible();
  await ir(page, `/viaje/${MAZATLAN}`);
  await aConfiguracion(page);
  await page.getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await page.waitForTimeout(360); // Protección temporal de la confirmación.
  await page.getByRole('dialog').getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  // H02 · a Inicio, con la pestaña Viajes, y el viaje ya no está: ni su burbuja (D265) ni en la pestaña.
  await expect(page.getByRole('tab', { name: 'Viajes', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.viaje-burbuja').filter({ hasText: 'Cancún 2026' })).toBeVisible();
  await expect(page.getByText('Mazatlán diciembre', { exact: true })).toHaveCount(0);
});

test('🔴 H02 · esperando pagos: «Salir del viaje» al pie; con transferencias mías sin confirmar, la hoja dice cuántas', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${MONTERREY}`);
  await page.getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await page.waitForTimeout(360); // Protección temporal de la confirmación.
  await page.getByRole('dialog').getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await expect(page.getByText('Todavía no puedes salir de Monterrey fin de semana', { exact: true })).toBeVisible();
  await expect(page.getByText('Tienes 2 transferencias sin confirmar. Podrás salir cuando todas estén confirmadas.', { exact: true }))
    .toBeVisible();
  await page.getByRole('button', { name: 'Entendido', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${MONTERREY}$`));
});

test('🔴 H02 · con todo confirmado se sale de un viaje cerrado: Inicio › Viajes y ya no está en Cerrados', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${MONTERREY}`);
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: 'Recibí', exact: true }).first().click();
    // ESPERA_RECIBI_MS = 350: deja pasar la protección contra el doble toque con margen.
    await page.waitForTimeout(450);
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, recibí', exact: true }).click();
  }
  await expect(page).toHaveURL(new RegExp(`/viaje-cerrado/${MONTERREY}$`));
  await page.getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('¿Salir de Monterrey fin de semana?', { exact: true })).toBeVisible();
  await page.waitForTimeout(360); // Protección temporal de la confirmación.
  await page.getByRole('dialog').getByRole('button', { name: 'Salir del viaje', exact: true }).click();
  await expect(page.getByText('Saliste de Monterrey fin de semana.', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Viajes', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: /Cerrados/ }).click();
  await expect(page.getByText('Oaxaca puente', { exact: true })).toBeVisible();
  await expect(page.getByText('Monterrey fin de semana', { exact: true })).toHaveCount(0);
  await ir(page, `/viaje-cerrado/${MONTERREY}`);
  await expect(page.getByText('Este viaje ya no está disponible.', { exact: true })).toBeVisible();
  // El pedido de la pestaña es de una sola vez: la próxima vez, Inicio abre como siempre.
  await ir(page, '/');
  await expect(page.getByRole('tab', { name: 'Pago', exact: true })).toHaveAttribute('aria-selected', 'true');
});

test('1t · cada aviso del viaje lleva a su lugar', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/avisos');
  await page.getByText('Luis Pérez cargó un ticket nuevo en Cancún 2026', { exact: false }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-ticket/${CANCUN}\\.${MARISCOS}$`));
  await ir(page, '/avisos');
  await page.getByText('Oaxaca puente quedó cerrado.', { exact: false }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-cerrado/${OAXACA}$`));
  await ir(page, '/avisos');
  await page.getByRole('button', { name: 'Revisar', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje/${MONTERREY}$`));
});

test('1r/1s · Cerrados: sólo lo propio', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/viajes/cerrados');
  await expect(page.getByText('Oaxaca puente', { exact: true })).toBeVisible();
  await page.getByText('Oaxaca puente', { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/viaje-cerrado/${OAXACA}$`));
  await expect(page.getByText('$2,230', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Lugares visitados · 5/i)).toBeVisible();
});

test('🔴 el 404 de un viaje ajeno o inexistente es uno solo (n325)', async ({ page }) => {
  await conViajes(page);
  await ir(page, '/viaje/d1000000-0000-4000-8000-000000000099');
  await expect(page.getByText('Este viaje ya no está disponible.')).toBeVisible();
});

test.describe('🔴 D274 · a 375: «Cerrados» sin la cantidad', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('la burbuja dice sólo «Cerrados»; tocarla sigue abriendo la lista', async ({ page }) => {
    // Mati, mirando Inicio › Viajes: «Quitar la cantidad de viajes cerrados, dejar únicamente Cerrados».
    await conViajes(page);
    await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
    const lanzadores = page.locator('button.vj-lanzador');
    await expect(lanzadores).toHaveText(['Crear viaje', 'Próximos', 'Cerrados']);
    await expect(lanzadores.nth(2).locator('.launch-sub')).toHaveCount(0);
    await expect(page.locator('.vj-lanzadores')).not.toContainText(/\d+ viajes?/);
    const cerrados = page.getByRole('button', { name: 'Cerrados', exact: true });
    await cerrados.click();
    await expect(page.locator('.vj-inicio-fila')).toHaveText(['OOaxaca puente', 'VValle de Bravo']);
    const dir = process.env.PAYME_E2E_CAPTURAS;
    if (dir) await page.screenshot({ path: `${dir}/d274-cerrados-sin-cantidad.png`, fullPage: true });
  });
});

for (const idioma of ['es', 'en'] as const) for (const descuento of [0, 150]) {
  test(`C191D · Cerrados conserva el rótulo de la base · ${idioma} · ${descuento}`, async ({ page }) => {
    await conViajes(page);
    await expect(page.getByRole('tab', { name: 'Viajes', exact: true })).toBeVisible();
    if (idioma === 'en') {
      await ir(page, '/mas');
      await page.getByRole('button', { name: 'EN', exact: true }).click();
    }
    const coincide = await page.evaluate(async ({ id, descuento }) => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta);
      const resumen = await api.getResumenDeViaje(id);
      const viaje = await api.getViaje(id);
      const ticketId = resumen.lugares[0]!.ticket_id;
      if (resumen.lugares[0]!.moneda !== 'MXN') throw new Error('Oaxaca · MXN');
      api.getResumenDeViaje = async () => ({ ...resumen, lugares: resumen.lugares.map((l: { ticket_id: string }) => ({ ...l,
        asignado_al_cierre_cents: l.ticket_id === ticketId ? 1350 : 0 })) });
      api.getViaje = async () => ({ ...viaje, tickets: viaje.tickets.map((ticket: { id: string }) => ({ ...ticket,
        descuentos_cents: ticket.id === ticketId ? descuento : 0 })) });
      return viaje.tickets.some((ticket: { id: string }) => ticket.id === ticketId);
    }, { id: OAXACA, descuento });
    expect(coincide).toBe(true);
    await ir(page, `/viaje-cerrado/${OAXACA}`);
    const esperado = idioma === 'es'
      ? 'Incluye $13.50 que se te asignó al cerrar.'
      : 'Includes $13.50 assigned to you at closing.';
    await expect(page.locator('.vjd-asignado')).toHaveText(esperado);
  });
}

// C409 · las respuestas y las elecciones son locales a cada página de prueba.
type ControlTicket = typeof window & {
  pedidos: { item_id: string; fraction_bps: number }[][];
  responder?: () => void;
  olvidos: number;
  mismoEscaneo?: () => boolean;
};

type PorcionPrevia = { inicial: 0 | 2500; releida: 0 | 2500; falla?: boolean };

async function dosPlatos(page: Page, previa?: PorcionPrevia) {
  await page.evaluate(async porcion => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const original = api.getTicketDeViaje;
    const control = window as ControlTicket;
    control.pedidos = [];
    api.getTicketDeViaje = async (...args) => {
      const ticket = await original(...args);
      if ((porcion?.inicial === 0 || porcion?.falla) && control.pedidos.length === 1) {
        await new Promise<void>(resolve => { control.responder = resolve; });
        if (porcion.falla) throw new Error('sin conexión');
      }
      const guardado = porcion ? (control.pedidos.length ? porcion.releida : porcion.inicial) : 0;
      const importe = guardado ? 3125 : 0;
      const items = ticket.items.slice(0, 2).map((i, n) => ({
        ...i, name: n ? 'Tacos' : 'Sopa', quantity: 1, price_cents: 12500, line_cents: 12500,
        my_bps: n ? 0 : guardado, my_amount_cents: n ? 0 : importe,
        remaining_bps: n ? 10000 : control.pedidos.length ? 0 : 10000 - guardado,
      }));
      return { ...ticket, items, lugar: localStorage.getItem('payme.app.mock.ticket_image.v1') ? 'Foto lista' : 'Prueba',
        total_cents: 25000, monto_cents: 25000, te_toca_cents: importe, te_toca_platos_cents: importe };
    };
  }, previa);
  await ir(page, `/viaje-ticket/${CANCUN}.${MARISCOS}`);
  await expect(page.locator('.vjt-lista .qc-libre')).toHaveCount(previa?.inicial ? 1 : 2);
}

const platos = (page: Page) => page.locator('.vjt-lista .qc-renglon');
const continuarTicket = (page: Page) => page.locator('[data-guia="listo-consumos"]');

async function prepararChoque(page: Page, previa?: PorcionPrevia) {
  await conViajes(page); await dosPlatos(page, previa);
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const mock = '/src/api/mock/mockApi.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    const { pedidos } = window as ControlTicket;
    api.elegirEnTicketDeViaje = async (id, ticket, pedido) => {
      pedidos.push([...pedido.items]);
      if (pedidos.length === 1) {
        throw new MockApiError(409, 'viaje_fraction_exceeds_item', { item_id: pedido.items[0]!.item_id, remaining_bps: 0 });
      }
      return api.getTicketDeViaje(id, ticket);
    };
  });
}

test('C409 choque sin otros platos · no se envía vacío por un segundo toque', async ({ page }) => {
  await prepararChoque(page);
  await platos(page).first().locator('.qc-libre').click();
  await continuarTicket(page).click();
  await expect(platos(page).first().locator('.qc-otro')).toBeVisible();
  await expect(continuarTicket(page)).toBeDisabled();
  await platos(page).last().locator('.qc-libre').click();
  await expect(continuarTicket(page)).toBeEnabled();
  expect(await page.evaluate(() => (window as ControlTicket).pedidos)).toHaveLength(1);
});

test('C409 choque parcial · de dos platos sólo sale el del conflicto, incluso tras releer', async ({ page }) => {
  await prepararChoque(page);
  await platos(page).first().locator('.qc-libre').click();
  await platos(page).last().locator('.qc-libre').click();
  await platos(page).last().getByRole('radio', { name: '½' }).click();
  await continuarTicket(page).click();
  await expect(platos(page).first().locator('.qc-otro')).toBeVisible();
  await expect(platos(page).last().locator('.qc-pildora')).toHaveText('½');
  await continuarTicket(page).click();
  await expect(page.locator('.vjt-lista')).toHaveCount(0);
  const pedidos = await page.evaluate(() => (window as ControlTicket).pedidos);
  expect(pedidos).toHaveLength(2);
  expect(pedidos[0]).toHaveLength(2);
  expect(pedidos[1]).toEqual([{ item_id: pedidos[0]![1]!.item_id, fraction_bps: 5000 }]);
});

for (const inicial of [2500, 0] as const) {
  test('C413 · el segundo pedido conserva el cuarto releído · inicio ' + inicial, async ({ page }) => {
    await prepararChoque(page, { inicial, releida: 2500 });
    const sopa = platos(page).first();
    if (inicial) {
      await expect(sopa.locator('.qc-pildora')).toHaveText('¼');
      await sopa.locator('.qc-pildora').click();
    } else await sopa.locator('.qc-libre').click();
    await sopa.getByRole('radio', { name: '½' }).click();
    await continuarTicket(page).click();
    if (!inicial) {
      // La relectura descubre una porción guardada mientras se edita otro plato.
      await expect.poll(() => page.evaluate(() => !!(window as ControlTicket).responder)).toBe(true);
      await platos(page).last().locator('.qc-libre').click();
      await expect(continuarTicket(page)).toBeDisabled();
      await page.evaluate(() => (window as ControlTicket).responder!());
    }
    await expect(sopa.locator('.qc-pildora--fija')).toHaveText('¼');
    if (inicial) await platos(page).last().locator('.qc-libre').click();
    await continuarTicket(page).click();
    await expect(page.locator('.vjt-lista')).toHaveCount(0);
    const pedidos = await page.evaluate(() => (window as ControlTicket).pedidos);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0]).toEqual([{ item_id: expect.any(String), fraction_bps: 5000 }]);
    expect(pedidos[1]).toEqual([
      { item_id: pedidos[0]![0]!.item_id, fraction_bps: 2500 },
      { item_id: expect.any(String), fraction_bps: 10000 },
    ]);
    expect(pedidos[1]![1]!.item_id).not.toBe(pedidos[0]![0]!.item_id);
  });
}

test('C413B · soltar el cuarto después del choque libera la porción', async ({ page }) => {
  await conViajes(page);
  await expect(page.getByRole('tab', { name: 'Viajes', exact: true })).toBeVisible();
  // Otra persona elige entre la primera lectura y el pedido de media porción.
  const item = await page.evaluate(async ([viaje, ticket]) => {
    const ruta = '/src/api/index.ts';
    const datos = '/src/api/mock/viajes.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { viajeDelPlan } = await import(/* @vite-ignore */ datos) as typeof import('../src/api/mock/viajes');
    const inicial = await api.getTicketDeViaje(viaje, ticket);
    const id = inicial.items.find(i => i.name === 'Margarita')!.id;
    const elegir = api.elegirEnTicketDeViaje;
    await elegir(viaje, ticket, { items: [{ item_id: id, fraction_bps: 2500 }], listo: true });
    const control = window as ControlTicket;
    control.pedidos = [];
    api.elegirEnTicketDeViaje = async (v, t, pedido) => {
      control.pedidos.push([...pedido.items]);
      if (control.pedidos.length === 1) {
        const actual = viajeDelPlan(v).tickets.find(tk => tk.id === t)!;
        const otra = actual.personas.find(p => !actual.selecciones.some(s => s.user_id === p.user_id))!;
        actual.selecciones.push({ item_id: id, user_id: otra.user_id, fraction_bps: 5000, created_at: new Date().toISOString() });
      }
      return elegir(v, t, pedido);
    };
    return id;
  }, [CANCUN, MARISCOS] as const);
  await ir(page, `/viaje-ticket/${CANCUN}.${MARISCOS}`);
  const fila = platos(page).filter({ hasText: 'Margarita' });
  await expect(fila.locator('.qc-pildora')).toHaveText('¼');
  await fila.locator('.qc-pildora').click();
  await fila.getByRole('radio', { name: '½' }).click();
  await continuarTicket(page).click();
  await expect(fila.locator('.qc-pildora--fija')).toHaveText('¼');
  await fila.getByRole('button', { name: /Soltar/ }).click();
  await expect(continuarTicket(page)).toBeEnabled();
  await continuarTicket(page).click();
  await expect(page.locator('.vjt-lista')).toHaveCount(0);
  expect(await page.evaluate(() => (window as ControlTicket).pedidos)).toEqual([
    [{ item_id: item, fraction_bps: 5000 }], [],
  ]);
  const libre = await page.evaluate(async ([viaje, ticket, id]) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const actual = await api.getTicketDeViaje(viaje, ticket);
    const plato = actual.items.find(i => i.id === id)!;
    return [plato.my_bps, plato.remaining_bps];
  }, [CANCUN, MARISCOS, item] as const);
  expect(libre).toEqual([0, 2500]);
});

test('C413B · soltar antes del choque no autoriza el vacío posterior', async ({ page }) => {
  await prepararChoque(page, { inicial: 0, releida: 0 });
  const tacos = platos(page).last();
  await tacos.locator('.qc-libre').click();
  await tacos.getByRole('button', { name: 'Soltar Tacos' }).click();
  await platos(page).first().locator('.qc-libre').click();
  await continuarTicket(page).click();
  await expect.poll(() => page.evaluate(() => !!(window as ControlTicket).responder)).toBe(true);
  await expect(continuarTicket(page)).toBeDisabled();
  await page.evaluate(() => (window as ControlTicket).responder!());
  await expect(platos(page).first().locator('.qc-otro')).toBeVisible();
  await expect(continuarTicket(page)).toBeDisabled();
  expect(await page.evaluate(() => (window as ControlTicket).pedidos)).toHaveLength(1);
});

test('C413B · la relectura rechazada libera Listo y conserva lo elegido', async ({ page }) => {
  await prepararChoque(page, { inicial: 2500, releida: 2500, falla: true });
  const sopa = platos(page).first();
  const tacos = platos(page).last();
  await sopa.locator('.qc-pildora').click();
  await sopa.getByRole('radio', { name: '½' }).click();
  await tacos.locator('.qc-libre').click();
  await continuarTicket(page).click();
  await expect.poll(() => page.evaluate(() => !!(window as ControlTicket).responder)).toBe(true);
  await expect(continuarTicket(page)).toBeDisabled();
  await page.evaluate(() => (window as ControlTicket).responder!());
  await expect(continuarTicket(page)).toBeEnabled();
  await expect(sopa.locator('.qc-pildora')).toHaveText('¼');
  await continuarTicket(page).click();
  await expect(page.locator('.vjt-lista')).toHaveCount(0);
  const pedidos = await page.evaluate(() => (window as ControlTicket).pedidos);
  expect(pedidos[1]).toEqual([
    { item_id: pedidos[0]![0]!.item_id, fraction_bps: 2500 },
    { item_id: pedidos[0]![1]!.item_id, fraction_bps: 10000 },
  ]);
});

test('C413B · el error de alta conserva el escaneo para reintentar', async ({ page }) => {
  await conViajes(page);
  await ir(page, `/viaje/${CANCUN}`);
  await circuloDelViaje(page).click();
  await sacarFoto(page);
  const compartir = page.getByRole('button', { name: 'Compartir con el viaje', exact: true });
  await expect(compartir).toBeVisible();
  await page.evaluate(async id => {
    const ruta = '/src/api/index.ts';
    const datos = '/src/screens/viajes/ticketEscaneado.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { ticketEscaneadoDe } = await import(/* @vite-ignore */ datos) as typeof import('../src/screens/viajes/ticketEscaneado');
    const previo = ticketEscaneadoDe(id);
    if (!previo) throw new Error('Falta el escaneo inicial');
    (window as ControlTicket).mismoEscaneo = () => ticketEscaneadoDe(id) === previo;
    api.cargarTicketDeViaje = async () => { throw new Error('sin conexión'); };
  }, CANCUN);
  await compartir.click();
  await expect(page.getByText('No pudimos guardarlo. Prueba de nuevo.', { exact: true })).toBeVisible();
  await expect(compartir).toBeEnabled();
  expect(await page.evaluate(() => (window as ControlTicket).mismoEscaneo!())).toBe(true);
});

test('C409 la foto negociada tarde no reemplaza la porción elegida', async ({ page }) => {
  await conViajes(page); await dosPlatos(page);
  await platos(page).last().locator('.qc-libre').click();
  await platos(page).last().getByRole('radio', { name: '½' }).click();
  const activa = await page.evaluate(async () => {
    const ruta = '/src/api/fotoDelTicket.ts';
    const foto = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/fotoDelTicket');
    localStorage.setItem(foto.CLAVE_FOTO_DEL_TICKET_MOCK, 'encendido');
    return foto.aplicarConfigFotoDelTicket({ features: { ticket_image: foto.capacidadFotoDelTicketMock() } });
  });
  expect(activa).toBe(true);
  await expect(page.getByRole('heading', { name: 'Foto lista' })).toBeVisible();
  await expect(platos(page).last().locator('.qc-pildora')).toHaveText('½');
});

for (const width of [320, 390]) {
  test(`C409 porción y casillas a ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await conViajes(page); await dosPlatos(page);
    const fila = platos(page).first();
    await fila.locator('.qc-libre').click();
    await expect(fila.locator('.qc-nombre')).toHaveText('Sopa');
    await expect(fila.locator('.qc-parte')).toHaveText('$125');
    await expect(fila.getByRole('radiogroup')).toBeVisible();
    for (const selector of ['.qc-nombre', '.qc-parte', '.qc-porciones']) {
      const dato = fila.locator(selector);
      await expect(dato).toBeInViewport({ ratio: 1 });
      await expect.poll(() => dato.evaluate(el => {
        const { left, top, width, bottom } = el.getBoundingClientRect();
        return [top + 1, bottom - 1].every(y => el.contains(document.elementFromPoint(left + width / 2, y)));
      })).toBe(true);
    }
    expect(await fila.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`porcion-${width}.png`) });
    await ir(page, `/viaje-gasto/${CANCUN}`);
    const grupo = page.getByRole('group', { name: '¿Quién pagó?', exact: true });
    await grupo.getByRole('checkbox').nth(1).click();
    await expect(grupo.locator('.vjt-casilla svg')).toHaveCount(2);
    for (const casilla of await grupo.locator('.vjt-casilla').all()) {
      await expect(casilla).toHaveCSS('border-radius', '5px');
    }
    await expect(page.locator('[role="checkbox"] .vjt-radio')).toHaveCount(0);
    await grupo.evaluate(el => el.scrollIntoView({ block: 'center' }));
    expect(await grupo.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`pagadores-${width}.png`) });
  });
}

for (const camino of ['ticket', 'manual', 'nuevo', 'cerrado', 'nuevo con otro escaneo'] as const) {
  test(`C409 ${camino} · un éxito tras desmontar respeta la pantalla actual`, async ({ page }) => {
    await conViajes(page, { 'payme.app.mock.viajes.fecha.v1': '2026-10-09T14:20' });
    await page.evaluate(async (caso) => {
      const ruta = '/src/api/index.ts';
      const cache = '/src/api/ultimoVisto.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { alOlvidarLoDeViajes } = await import(/* @vite-ignore */ cache) as typeof import('../src/api/ultimoVisto');
      const control = window as ControlTicket;
      control.olvidos = 0;
      alOlvidarLoDeViajes(() => { control.olvidos++; });
      function demorar<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
        return async (...args: A) => {
          const respuesta = await fn(...args);
          await new Promise<void>(resolve => { control.responder = resolve; });
          return respuesta;
        };
      }
      if (caso === 'ticket') api.elegirEnTicketDeViaje = demorar(api.elegirEnTicketDeViaje);
      if (caso === 'manual') api.cargarGastoDeViaje = demorar(api.cargarGastoDeViaje);
      if (caso.startsWith('nuevo')) api.cargarTicketDeViaje = demorar(api.cargarTicketDeViaje);
      if (caso === 'cerrado') api.salirDeViaje = demorar(api.salirDeViaje);
    }, camino);
    if (camino === 'ticket') {
      await ir(page, `/viaje-ticket/${CANCUN}.${MARISCOS}`);
      await continuarTicket(page).click();
    } else if (camino === 'manual') {
      await ir(page, `/viaje-gasto/${CANCUN}`);
      await page.getByLabel('Descripción', { exact: true }).fill('Prueba');
      await page.getByLabel('Monto', { exact: true }).fill('50');
      await page.getByRole('button', { name: /^(Listo|Continuar)$/ }).click();
    } else if (camino.startsWith('nuevo')) {
      await ir(page, `/viaje/${CANCUN}`);
      await circuloDelViaje(page).click();
      await sacarFoto(page);
      await expect(page.locator('[role="checkbox"] .vjt-radio')).toHaveCount(0);
      await expect(page.locator('[role="radio"] .vjt-radio').first()).toBeVisible();
      await page.getByRole('button', { name: 'Compartir con el viaje', exact: true }).click();
    } else {
      await ir(page, `/viaje-cerrado/${OAXACA}`);
      const salir = { name: 'Salir del viaje', exact: true };
      await page.getByRole('button', salir).click();
      await page.waitForTimeout(360); // Protección temporal del segundo toque.
      await page.getByRole('dialog').getByRole('button', salir).click();
    }
    await expect.poll(() => page.evaluate(() => !!(window as ControlTicket).responder)).toBe(true);
    await ir(page, '/viajes/cerrados');
    await expect(page.getByText('Valle de Bravo', { exact: true })).toBeVisible();
    if (camino === 'nuevo con otro escaneo') {
      await page.evaluate(async id => {
        const ruta = '/src/screens/viajes/ticketEscaneado.ts';
        const memoria = await import(/* @vite-ignore */ ruta) as typeof import('../src/screens/viajes/ticketEscaneado');
        const previo = memoria.ticketEscaneadoDe(id)!;
        memoria.guardarTicketEscaneado(id, { ...previo, receipt: 'recibo-sintetico-posterior' });
      }, CANCUN);
    }
    const anterior = await page.evaluate(() => (window as ControlTicket).olvidos);
    await page.evaluate(async () => {
      (window as ControlTicket).responder!();
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await expect(page).toHaveURL(/\/viajes\/cerrados$/);
    await expect(page.getByText('Valle de Bravo', { exact: true })).toBeVisible();
    if (camino === 'nuevo con otro escaneo') {
      expect(await page.evaluate(async id => {
        const ruta = '/src/screens/viajes/ticketEscaneado.ts';
        const memoria = await import(/* @vite-ignore */ ruta) as typeof import('../src/screens/viajes/ticketEscaneado');
        return memoria.ticketEscaneadoDe(id)?.receipt === 'recibo-sintetico-posterior';
      }, CANCUN)).toBe(true);
    }
    if (camino === 'cerrado' || camino.startsWith('nuevo')) {
      expect(await page.evaluate(() => (window as ControlTicket).olvidos)).toBe(anterior + 1);
    }
    if (camino === 'nuevo') {
      await ir(page, `/viaje-ticket-nuevo/${CANCUN}`);
      await expect(page.getByText('No encontramos el ticket escaneado.')).toBeVisible();
      await expect(page.getByText('Este ticket ya está en el viaje', { exact: true })).toHaveCount(0);
      const abiertas = camarasAbiertas(page);
      await page.getByRole('button', { name: 'Escanear ticket', exact: true }).click();
      await expect.poll(() => camarasAbiertas(page)).toBe(abiertas + 1);
      await expect(page.getByRole('heading', { name: 'Ticket para Cancún 2026' })).toBeVisible();
    }
  });
}
