import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';

const CAPTURE_DIR = process.env.RUNNER_TEMP || '/private/tmp';
const CONFIG_CAPTURE = resolve(CAPTURE_DIR, 'payme-app-fe-configuracion-390x844.png');
const NOTIFICATIONS_CAPTURE = resolve(CAPTURE_DIR, 'payme-app-fe-notificaciones-390x844.png');

test.use({ viewport: { width: 390, height: 844 } });

async function applyPrivateVariant(
  page: import('@playwright/test').Page,
  variant: 'off' | 'absent' | 'malformed' | 'superseded_notice' | 'unknown_notice' | 'aviso_250' | 'aviso_251' | 'aviso_252' | 'aviso_253',
): Promise<void> {
  await page.evaluate(async (selected) => {
    const apiPath = '/src/api/index.ts';
    const featurePath = '/src/api/privateFeatures.ts';
    const [{ api }, feature] = await Promise.all([
      import(/* @vite-ignore */ apiPath),
      import(/* @vite-ignore */ featurePath),
    ]) as [
      { api: { getConfig(): Promise<Record<string, unknown>> } },
      { applyPrivateFeatureConfig(config: unknown): void },
    ];
    if (selected === 'absent') {
      feature.applyPrivateFeatureConfig({ features: {} });
      return;
    }
    if (selected === 'malformed') {
      feature.applyPrivateFeatureConfig({
        features: { profile_identity: 'on', settlement_shortfall_detail: [] },
      });
      return;
    }
    const config = await api.getConfig();
    const features = config.features as Record<string, Record<string, unknown>>;
    if (selected === 'off') {
      feature.applyPrivateFeatureConfig({
        ...config,
        features: {
          ...features,
          profile_identity: {
            ...features.profile_identity,
            enabled: false,
            notice_version: null,
            activation_blocker: 'disabled_for_browser_negative',
          },
          settlement_shortfall_detail: {
            ...features.settlement_shortfall_detail,
            enabled: false,
            notice_version: null,
            activation_blocker: 'disabled_for_browser_negative',
          },
        },
      });
      return;
    }
    const noticeVersion = selected === 'superseded_notice'
      ? '2.2.0'
      : selected === 'aviso_250' ? '2.5.0' : selected === 'aviso_251' ? '2.5.1'
        : selected === 'aviso_252' ? '2.5.2'
        : selected === 'aviso_253' ? '2.5.3' : '9.9.9';
    feature.applyPrivateFeatureConfig({
      ...config,
      features: {
        ...features,
        profile_identity: { ...features.profile_identity, notice_version: noticeVersion },
        settlement_shortfall_detail: {
          ...features.settlement_shortfall_detail,
          notice_version: noticeVersion,
        },
      },
    });
  }, variant);
}

/**
 * AF-LAPIZ-UNICO · decisión 110: un solo lápiz, «Editar perfil», para foto,
 * nombre y @. Con la identidad de perfil apagada el lápiz SIGUE (el @ se puede
 * cambiar igual); lo que se apaga está adentro: la foto y el nombre. Abre el
 * formulario, afirma y cancela.
 */
async function nombreYFotoEditables(page: Page, esperado: boolean): Promise<void> {
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  const form = page.getByRole('form', { name: 'Editar perfil' });
  await expect(form).toBeVisible();
  // Testigo de que el formulario terminó de dibujarse: el @ siempre está.
  await expect(form.getByLabel('Tu @usuario')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Cambiar foto de perfil' })).toHaveCount(esperado ? 1 : 0);
  await expect(form.getByLabel('Nombre', { exact: true })).toHaveCount(esperado ? 1 : 0);
  await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(form).toHaveCount(0);
}

test('Configuración edita nombre/foto y propaga el nombre a reload y otra pestaña', async ({ context, page }) => {
  await ingresar(page);
  const sibling = await context.newPage();
  await sibling.goto('/');
  // C318 · D1034 · la otra pestaña está en el Inicio, que saluda con el nombre de pila.
  await expect(sibling.locator('.hdr-saludo')).toHaveText('Hola, Mati 👋');

  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Configuración' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Renata');
  await page.getByLabel('Apellido').fill('Nueva');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();

  const guardado = page.getByText('Perfil actualizado ✓');
  await expect(guardado).toBeVisible();
  await expect(page.locator('.config-profile .h2')).toHaveText('Renata Nueva');
  // AF-USERNAME-D104 · decisión 104: debajo del nombre va el @ propio, no el código.
  await expect(page.locator('.profile-arroba')).toHaveText('@mativeron');
  await expect(page.locator('body')).not.toContainText('payme_mx_mati');
  await expect(sibling.locator('.hdr-saludo')).toHaveText('Hola, Renata 👋');
  // D1093 · Mesas también saluda con el nombre de pila actualizado en la otra pestaña.
  await sibling.goto('/#/mesas');
  const bandaMesas = sibling.getByRole('banner');
  await expect(bandaMesas.locator('.hdr-saludo')).toHaveText('Hola, Renata 👋');
  await expect(bandaMesas.locator('.hdr-saludo')).toBeVisible();
  await expect(bandaMesas.locator('.hdr-inicio-marca .hdr-mark')).toBeVisible();
  await expect(bandaMesas.getByRole('button', { name: 'Avisos', exact: true })).toBeVisible();
  await expect(bandaMesas.getByRole('button', { name: 'Volver', exact: true })).toHaveCount(0);
  await expect(bandaMesas).not.toContainText('Nueva');

  const phonePhoto = Buffer.concat([
    readFileSync(resolve('landing/img/mesa-comida.jpg')),
    Buffer.alloc(100 * 1024),
  ]);
  expect(phonePhoto.byteLength).toBeGreaterThan(256 * 1024);
  await expect(guardado).toBeHidden();
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'foto-de-telefono.jpg',
    mimeType: 'image/jpeg',
    buffer: phonePhoto,
  });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(guardado).toBeVisible();
  await expect(page.getByRole('img', { name: 'Foto de perfil' })).toBeVisible();
  // «Eliminar foto» ya no está suelto: vive en «Editar perfil».
  await expect(page.getByRole('button', { name: 'Eliminar foto' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar perfil', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Eliminar foto' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(guardado).toBeHidden();
  await page.screenshot({ path: CONFIG_CAPTURE, animations: 'disabled' });

  await page.reload();
  await expect(page.locator('.config-profile .h2')).toHaveText('Renata Nueva');
  await expect(page.getByRole('button', { name: 'Editar perfil' })).toBeVisible();
  await expect(page.locator('.profile-arroba')).toHaveText('@mativeron');
  await expect(page.locator('body')).not.toContainText('payme_mx_mati');
});

test('Notificaciones abre sólo el detalle acreditado y presenta el residual legacy literal', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Avisos' }).click();
  await expect(page.getByRole('heading', { name: 'Avisos', exact: true, level: 1 })).toBeVisible();

  const toggle = page.getByRole('button', { name: 'Quién no pagó' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.getByText('Luis Cárdenas')).toBeVisible();
  await expect(page.getByText('$130')).toBeVisible();
  await expect(page.getByText('Sin asignar')).toBeVisible();
  await expect(page.getByText('$80')).toBeVisible();

  const guarantee = page.locator('.aviso-row--guarantee');
  await expect(guarantee).not.toContainText(/propina/i);
  await expect(guarantee).not.toContainText(/[0-9a-f]{8}-[0-9a-f-]{27,}/i);
  await page.screenshot({ path: NOTIFICATIONS_CAPTURE, animations: 'disabled' });
});

test('OFF, ausente, malformado, 2.2.0 supersedido y aviso desconocido apagan ambas superficies', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await nombreYFotoEditables(page, true);

  for (const variant of ['off', 'absent', 'malformed', 'superseded_notice', 'unknown_notice'] as const) {
    await applyPrivateVariant(page, variant);
    await nombreYFotoEditables(page, false);
  }

  await page.getByRole('button', { name: 'Avisos' }).click();
  await expect(page.getByRole('heading', { name: 'Avisos', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quién no pagó' })).toHaveCount(0);
  await expect(page.getByText('Se cobró el faltante de la mesa ($210) a tu garantía.')).toBeVisible();
});

test('AF-19 · con el aviso 2.5.0 del dueño (v2.95.0) la edición de nombre y foto sigue viva', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await nombreYFotoEditables(page, true);

  // Testigo: una versión que el front NO presenta apaga la edición…
  await applyPrivateVariant(page, 'unknown_notice');
  await nombreYFotoEditables(page, false);

  // …y 2.5.0 la vuelve a encender: el verde sale de reconocer 2.5.0, no de
  // un estado que ya estaba.
  await applyPrivateVariant(page, 'aviso_250');
  await nombreYFotoEditables(page, true);
});

test('AF-24 · con el aviso 2.5.1 del dueño (v2.99.0) la edición de nombre y foto sigue viva', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await nombreYFotoEditables(page, true);
  // Testigo: una versión que el front NO presenta apaga la edición…
  await applyPrivateVariant(page, 'unknown_notice');
  await nombreYFotoEditables(page, false);
  // …y 2.5.1 la vuelve a encender.
  await applyPrivateVariant(page, 'aviso_251');
  await nombreYFotoEditables(page, true);
});

test('AF-25 · con el aviso 2.5.2 del dueño (v2.101.0) la edición de nombre y foto sigue viva', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await nombreYFotoEditables(page, true);
  // Testigo: una versión que el front NO presenta apaga la edición…
  await applyPrivateVariant(page, 'unknown_notice');
  await nombreYFotoEditables(page, false);
  // …y 2.5.2 la vuelve a encender.
  await applyPrivateVariant(page, 'aviso_252');
  await nombreYFotoEditables(page, true);
});

test('AF-32 · con el aviso 2.5.3 del dueño (v2.111.0) la edición de nombre y foto sigue viva', async ({ page }) => {
  await ingresar(page);
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  await nombreYFotoEditables(page, true);
  // Testigo: una versión que el front NO presenta apaga la edición…
  await applyPrivateVariant(page, 'unknown_notice');
  await nombreYFotoEditables(page, false);
  // …y 2.5.3 la vuelve a encender.
  await applyPrivateVariant(page, 'aviso_253');
  await nombreYFotoEditables(page, true);
});
