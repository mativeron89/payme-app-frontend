import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

const cuerpo = (kind: string) => readFileSync(new URL(`../test-fixtures/legal-d457/${kind}.txt`, import.meta.url), 'utf8').trim();
const legal = (kind: string) => {
  const body = cuerpo(kind);
  return { kind, version: '3.1.0', hash: createHash('sha256').update(body).digest('hex'), effective_from: '2026-10-23T00:00:00.000Z', body };
};

for (const [path, kind] of [['/privacy', 'aviso_privacidad'], ['/terminos', 'terminos_uso']] as const) {
  test(`D456 · ${path} conserva todos los bytes visibles y enlaces del texto público`, async ({ page }) => {
    const documento = legal(kind);
    const pedidos: Array<{ auth: string | undefined; method: string }> = [];
    await page.route(`**/api/legal/${kind}`, async (route) => {
      pedidos.push({ auth: route.request().headers()['authorization'], method: route.request().method() });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legal_text: documento }) });
    });
    if (path === '/terminos') {
      await page.route('**/api/legal/aviso_privacidad', route => route.fulfill({ json: { legal_text: legal('aviso_privacidad') } }));
    }
    await page.goto(path);
    if (path === '/terminos') {
      await expect(page.locator('.pub-cuerpo')).toHaveCount(2);
      expect(await page.locator('.pub-cuerpo').last().textContent()).toBe(cuerpo('aviso_privacidad'));
    }
    const texto = page.locator('.pub-cuerpo').first();
    await expect(texto).toBeVisible();
    expect(await texto.textContent()).toBe(documento.body);
    const links = await texto.getByRole('link').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((href) => ['mailto:soporte@paymemx.com', 'https://app.paymemx.com/privacy', 'https://app.paymemx.com/terminos'].includes(href ?? ''))).toBe(true);
    expect(pedidos).toEqual([{ auth: undefined, method: 'GET' }]);
  });
}

test('D456 · alta enlaza el documento conjunto con una casilla vacía', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.legal_3_0_0.v1', 'on');
    localStorage.setItem('payme.app.mock.public_signup.v1', 'true');
  });
  await page.goto('/');
  await page.evaluate(async (documentos) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, (...args: unknown[]) => Promise<unknown>> };
    api.getPrivacyNotice = async () => ({ legal_text: documentos.aviso_privacidad });
    api.getLegalText = async (kind) => ({ legal_text: documentos[kind as keyof typeof documentos] });
  }, { aviso_privacidad: legal('aviso_privacidad'), aviso_privacidad_simplificado: legal('aviso_privacidad_simplificado'), terminos_uso: legal('terminos_uso') });
  await page.getByRole('button', { name: 'Crea tu cuenta', exact: true }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByRole('checkbox')).toHaveAccessibleName(cuerpo('alta').split('☐ ')[1]!);
  await expect(page.getByRole('link', { name: 'términos y condiciones' })).toHaveAttribute('href', '/terminos');
  await expect(page.locator('details.legal-notice, p.ingreso-legal')).toHaveCount(0);
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('El aviso ausente bloquea el conjunto hasta reintentar', async ({ page }) => {
  let intentos = 0;
  await page.route('**/api/legal/terminos_uso', r => r.fulfill({ json: { legal_text: legal('terminos_uso') } }));
  await page.route('**/api/legal/aviso_privacidad', r => ++intentos === 1
    ? r.fulfill({ status: 503 }) : r.fulfill({ json: { legal_text: legal('aviso_privacidad') } }));
  await page.goto('/terminos#en');
  await expect(page.getByRole('heading', { name: 'Terms and conditions' })).toBeVisible();
  await expect(page.getByText(/No pudimos leer el aviso/)).toBeVisible();
  await expect(page.locator('.pub-cuerpo')).toHaveCount(0);
  expect(intentos).toBe(1);
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.locator('.pub-cuerpo')).toHaveCount(2);
  expect(intentos).toBe(2);
});
