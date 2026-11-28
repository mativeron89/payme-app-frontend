import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { omitirGuiaEnFixture } from './_app';

test.use({ viewport: { width: 320, height: 740 }, deviceScaleFactor: 1 });
const cuenta = 'comensal@example.invalid';
const destino = 'nuevo@example.invalid';
const clave = ['cuenta', 'ficticia'].join('-');
const aceptado = 'Si el correo es válido, te mandamos un link para confirmarlo.';
const accion = (page: Page) => page.getByRole('button', { name: 'Cambiar correo', exact: true });

async function foto(page: Page, nombre: string) {
  const carpeta = process.env.AF_CAPTURES_DIR;
  if (!carpeta) return;
  await mkdir(carpeta, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const foco = page.getByRole('form', { name: 'Cambiar correo' });
  if (await foco.count()) await foco.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.screenshot({ path: join(carpeta, nombre + '.png'), animations: 'disabled' });
}

async function configurar(page: Page, modo = 'encendido', proveedor = '', falloConfig = false) {
  await page.addInitScript(modo => {
    localStorage.setItem('payme.app.mock.email_change.v1', modo);
    localStorage.setItem('payme.app.mock.username.v1', 'false');
  }, modo);
  await omitirGuiaEnFixture(page);
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(cuenta);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
  await page.evaluate(async ({ proveedor, falloConfig }) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    if (proveedor === 'google' || proveedor === 'facebook') api.getLinkedProviders = async () => [proveedor];
    if (falloConfig) api.getConfig = async () => { throw new Error('config_fixture'); };
    window.location.hash = '#/mas';
  }, { proveedor, falloConfig });
  await expect(page.getByText(cuenta, { exact: true }).first()).toBeVisible();
}

async function formulario(page: Page, nuevo = destino) {
  await accion(page).click();
  const campo = page.getByLabel('Correo nuevo', { exact: true });
  await expect(campo).toBeFocused();
  await campo.fill(nuevo);
  await page.getByLabel('Contraseña actual', { exact: true }).fill(clave);
}

async function sinDatos(page: Page, datos: string[]) {
  const expuesto = await page.evaluate(datos => {
    const superficies = [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
    return datos.some(dato => superficies.some(valor => valor.includes(dato)));
  }, datos);
  expect(expuesto).toBe(false);
}

for (const [nombre, correo] of [['libre', destino], ['ocupado', 'ocupado@example.invalid']] as const) {
  test('El aviso del pedido es neutro con correo ' + nombre, async ({ page }) => {
    await configurar(page);
    await formulario(page, correo);
    if (nombre === 'libre') await foto(page, 'formulario');
    await page.getByRole('button', { name: 'Enviar link de confirmación' }).click();
    const aviso = page.getByText(aceptado, { exact: true });
    await expect(aviso).toBeFocused();
    await expect(page.getByLabel('Contraseña actual')).toHaveCount(0);
    await sinDatos(page, [correo, clave]);
    await foto(page, 'aceptado-' + nombre);
  });
}

for (const [code, status, texto] of [
  ['reauthentication_failed', 403, 'La contraseña no es correcta.'],
  ['too_many_email_change_attempts', 429, 'Demasiados intentos. Intenta más tarde.'],
  ['password_required_for_email_change', 403, 'Tu cuenta necesita una contraseña para cambiar el correo.'],
  ['email_change_external_identity', 403, 'Cambia tu correo en tu cuenta vinculada, por ejemplo, en Google.'],
] as const) {
  test('El pedido muestra la respuesta de cuenta ' + code, async ({ page }) => {
    await configurar(page);
    await formulario(page);
    await page.evaluate(async ({ code, status }) => {
      const ruta = '/src/api/index.ts';
      const errores = '/src/api/mock/mockApi.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { MockApiError } = await import(/* @vite-ignore */ errores) as typeof import('../src/api/mock/mockApi');
      api.requestEmailChange = async () => { throw new MockApiError(status, code); };
    }, { code, status });
    await page.getByRole('button', { name: 'Enviar link de confirmación' }).click();
    await expect(page.getByText(texto, { exact: true })).toBeVisible();
    await expect(page.getByText(aceptado)).toHaveCount(0);
    await sinDatos(page, [destino, clave]);
    await foto(page, code);
  });
}

for (const [caso, modo, proveedor] of [
  ['apagada', 'apagado', ''], ['ausente', 'ausente', ''], ['error', 'encendido', ''],
  ['google', 'encendido', 'google'], ['facebook', 'encendido', 'facebook'],
] as const) {
  test('El correo sigue visible sin acción de cambio · ' + caso, async ({ page }) => {
    await configurar(page, modo, proveedor, caso === 'error');
    await expect(page.getByText(proveedor === 'google' ? 'Vinculada' : 'No vinculada', { exact: true })).toBeVisible();
    await expect(accion(page)).toHaveCount(0);
    await page.getByText(cuenta, { exact: true }).first().scrollIntoViewIfNeeded();
    await foto(page, caso);
  });
}

const hash = (value: string) => '#/cuenta/correo/confirmar?' + new URLSearchParams({ token: value }).toString();
async function enlace(page: Page, valor: string) {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.email_change.v1', 'encendido'));
  await page.goto('/' + hash(valor));
  await expect(page).toHaveURL(/\/mas\/confirmar-correo$/);
  await sinDatos(page, [valor]);
}

test('El enlace confirma sin sesión y un segundo uso recibe el error de enlace usado', async ({ page }) => {
  const valor = 'c'.repeat(43);
  await enlace(page, valor);
  await expect(page.getByText('Listo, tu correo cambió.')).toBeVisible();
  await foto(page, 'confirmado');
  await page.evaluate(h => { location.hash = h; }, hash(valor));
  await expect(page.getByText('El link venció o ya se usó. Solicita el cambio de nuevo.')).toBeVisible();
  await sinDatos(page, [valor]);
  await foto(page, 'usado');
});

test('Un enlace vencido se limpia y comparte el mensaje de un enlace usado', async ({ page }) => {
  const valor = 'v'.repeat(43);
  await enlace(page, valor);
  await expect(page.getByText('El link venció o ya se usó. Solicita el cambio de nuevo.')).toBeVisible();
  await expect(page.getByText('Listo, tu correo cambió.')).toHaveCount(0);
  await foto(page, 'vencido');
});

for (const [caso, sufijo] of [
  ['sin credencial', ''],
  ['duplicado', '?token=' + 'c'.repeat(43) + '&token=' + 'c'.repeat(43)],
] as const) {
  test('Un enlace ' + caso + ' llega al aviso sin confirmar', async ({ page }) => {
    await page.goto('/#/cuenta/correo/confirmar' + sufijo);
    await expect(page).toHaveURL(/\/mas\/confirmar-correo$/);
    await expect(page.getByRole('alert')).toHaveText('El link venció o ya se usó. Solicita el cambio de nuevo.');
    await sinDatos(page, ['c'.repeat(43)]);
  });
}
