import { codificarQr } from '../../src/qr/codificarQr';
import { expect, test } from '@playwright/test';
import { abrirMesaConLink, ingresar } from '../_app';
import { vigilarCsp, violaciones } from './violaciones';

/**
 * n186 · la CSP de la app, OBLIGATORIA en producción desde AF-CSP-OBLIGATORIA,
 * aplicada sobre el build mock (proyecto `csp-app`, `e2e/csp/servidor.mjs`). El
 * control de abajo exige que `vercel.ts` la genere ya como obligatoria.
 *
 * En el riel mock no se carga el GIS real ni Stripe.js: el login de Google y la
 * tarjeta son del mock. Por eso hay un caso aparte que demuestra, bajo la misma
 * política obligatoria, que los orígenes reales de Google y Stripe pasan (se
 * enrutan a stubs locales) y que un origen ajeno NO pasa.
 */
test.beforeEach(async ({ page }) => {
  await vigilarCsp(page);
});

test('control: la política está aplicada como OBLIGATORIA y bloquea un script inline', async ({ page }) => {
  const r = await page.goto('/');
  expect(r?.headers()['content-security-policy'], 'el documento no trae la CSP obligatoria').toContain("default-src 'self'");
  expect(r?.headers()['x-payme-csp-origen']).toBe('Content-Security-Policy');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  const ejecuto = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.__inlineCorrio = true;';
    document.head.appendChild(s);
    await new Promise((r) => setTimeout(r, 50));
    return (window as unknown as { __inlineCorrio?: boolean }).__inlineCorrio === true;
  });
  expect(ejecuto, 'un script inline corrió: la CSP no está aplicada').toBe(false);
  expect((await violaciones(page)).map((v) => v.directiva)).toContain('script-src-elem');
});

test('ingreso con Google (mock) sin ninguna violación', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continuar con Google', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
  expect(await violaciones(page)).toEqual([]);
});

test('abrir mesa con la tarjeta de garantía (y su 3DS) sin ninguna violación', async ({ page }) => {
  await ingresar(page);
  await abrirMesaConLink(page);
  // El splash usa el `<style>` inline: si su hash no coincidiera, habría violación.
  expect(await violaciones(page)).toEqual([]);
});

test('los orígenes reales de Google y Stripe pasan; uno ajeno no', async ({ page }) => {
  const stubJs = (marca: string) => ({ status: 200, contentType: 'text/javascript', body: `window.${marca}=true;` });
  const stubHtml = { status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' };
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill(stubJs('__gsi')));
  await page.route('https://js.stripe.com/v3/', (r) => r.fulfill(stubJs('__stripe')));
  await page.route('https://evil.example.test/x.js', (r) => r.fulfill(stubJs('__ajeno')));
  await page.route('https://js.stripe.com/v3/elements-inner-card.html', (r) => r.fulfill(stubHtml));
  await page.route('https://hooks.stripe.com/3d_secure', (r) => r.fulfill(stubHtml));
  await page.route('https://accounts.google.com/gsi/button', (r) => r.fulfill(stubHtml));
  await page.route('https://api.stripe.com/v1/ping', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();

  const r = await page.evaluate(async () => {
    const cargar = (src: string) => new Promise<boolean>((ok) => {
      const s = document.createElement('script');
      s.src = src; s.onload = () => ok(true); s.onerror = () => ok(false);
      document.head.appendChild(s);
    });
    const marco = (src: string) => { const f = document.createElement('iframe'); f.src = src; document.body.appendChild(f); };
    const gsi = await cargar('https://accounts.google.com/gsi/client');
    const stripe = await cargar('https://js.stripe.com/v3/');
    const ajeno = await cargar('https://evil.example.test/x.js');
    marco('https://js.stripe.com/v3/elements-inner-card.html');
    marco('https://hooks.stripe.com/3d_secure');
    marco('https://accounts.google.com/gsi/button');
    const api = await fetch('https://api.stripe.com/v1/ping').then((x) => x.ok).catch(() => false);
    await new Promise((res) => setTimeout(res, 300));
    return { gsi, stripe, ajeno, api };
  });
  expect(r).toEqual({ gsi: true, stripe: true, ajeno: false, api: true });
  // La ÚNICA violación es la del origen ajeno: los marcos y el fetch pasaron.
  expect(await violaciones(page)).toEqual([{ directiva: 'script-src-elem', bloqueado: 'https://evil.example.test/x.js' }]);
});

test('Cabeceras comunes y excepciones de la app', async ({ request }) => {
  for (const path of ['/', '/scan', '/viaje/ejemplo', '/terminos', '/version.json', '/privacy', '/facebook-data-deletion/ejemplo']) {
    const r = await request.get(path);
    expect(r.headers(), path).toMatchObject({
      'x-content-type-options': 'nosniff',
      'permissions-policy': 'camera=(self), geolocation=(self)',
    });
    const publica = path === '/privacy' || path.startsWith('/facebook-data-deletion/');
    expect(r.headers()['referrer-policy'], path).toBe(publica ? 'no-referrer' : undefined);
    expect(r.headers()['cache-control'], path).toBe(publica || path === '/version.json' ? 'no-store' : undefined);
  }
});

test('El lector procesa un QR de mesa en el mismo origen', async ({ page }) => {
  await ingresar(page);
  const matriz = codificarQr(new URL('/#/mesa/PA-2847', page.url()).href)!.modulos;
  const png = await page.evaluate(filas => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = (filas.length + 12) * 8;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = 'black';
    filas.forEach((fila, y) => fila.forEach((negro, x) => {
      if (negro) ctx.fillRect((x + 6) * 8, (y + 6) * 8, 8, 8);
    }));
    return lienzo.toDataURL().split(',')[1]!;
  }, matriz);
  await page.getByRole('button', { name: 'Unirme con QR', exact: true }).click();
  await page.locator('input[data-camara]').setInputFiles({
    name: 'mesa.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.locator('.mesa-selection-title')).toBeVisible();
  await expect(page).toHaveURL(/\/mesa\/PA-2847$/);
  expect(await violaciones(page)).toEqual([]);
});

test('El origen permite la cámara y la ubicación del adulto de prueba', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 19.4, longitude: -99.1 });
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await ingresar(page);
  expect(await page.evaluate(() => {
    const politica = (document as Document & { featurePolicy: { allowsFeature(nombre: string): boolean } }).featurePolicy;
    return ['camera', 'geolocation'].map(nombre => politica.allowsFeature(nombre));
  })).toEqual([true, true]);
  // Semilla privada del backend simulado del build, sin modificar la sesión.
  await page.evaluate(() => {
    const clave = 'payme_mock_state_v1';
    const datos = JSON.parse(localStorage.getItem(clave)!);
    datos.user.is_adult = true;
    localStorage.setItem(clave, JSON.stringify(datos));
  });
  await page.goto('/viaje/d1000000-0000-4000-8000-000000000001');
  await page.locator('.visita-fila').click();
  const actual = page.getByRole('radiogroup', { name: '¿Dónde?' }).getByRole('radio', { name: 'Mi ubicación' });
  await expect(actual).toBeChecked();
  await expect(page.locator('.visita .vj-pie button')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'A pie', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#visita-ciudad')).toHaveCount(0);
  await page.getByRole('button', { name: 'Armar recorrido' }).click();
  await expect(page.locator('.visita-resultado')).toBeVisible();
  // El mock sólo devuelve la ciudad cuando el pedido lleva la posición.
  await expect(page.locator('.iti-resumen strong')).toHaveText('Valladolid');
  await expect(page.locator('.visita-resultado .visita-lista').getByRole('listitem')).toHaveCount(5);
  await expect(page.locator('.visita-mapas a')).toHaveAttribute('href', /[?&]travelmode=walking(?:&|$)/);
  expect(await violaciones(page)).toEqual([]);
});

for (const bloqueado of [true, false]) {
  test('C430 · dibujo provisorio con estilo ' + (bloqueado ? 'bloqueado' : 'permitido'), async ({ page }) => {
    const css = '.doble-gis svg { width: 18px; height: 18px } .doble-gis span + span { display: none }';
    await page.route('https://accounts.google.com/gsi/style', r => r.fulfill({ contentType: 'text/css', body: css }));
    await page.goto('/');
    const contenedor = page.locator('.social-google-container');
    await expect(contenedor.locator('button')).toBeVisible();
    const antes = await contenedor.boundingBox();
    await contenedor.evaluate(async (host, { bloqueado, css }) => {
      if (bloqueado) {
        const estilo = document.createElement('style');
        estilo.textContent = css;
        document.head.append(estilo);
      } else {
        const hoja = document.createElement('link');
        hoja.rel = 'stylesheet';
        hoja.href = 'https://accounts.google.com/gsi/style';
        await new Promise<void>(resolve => { hoja.onload = () => resolve(); document.head.append(hoja); });
      }
      host.innerHTML = '<div><div class="doble-gis" role="button"><div><div><svg viewBox="0 0 24 24"></svg></div><span>Continuar con Google</span><span>Texto auxiliar</span></div></div></div>';
    }, { bloqueado, css });
    const dibujo = await contenedor.locator('svg').boundingBox();
    expect(Math.min(dibujo!.width, dibujo!.height)).toBeGreaterThan(0);
    expect(Math.max(dibujo!.width, dibujo!.height)).toBeLessThanOrEqual(20);
    await expect(contenedor.getByText('Texto auxiliar')).toBeHidden();
    await expect(contenedor.getByText('Continuar con Google')).toBeVisible();
    expect((await contenedor.boundingBox())!.height).toBe(antes!.height);
    if (bloqueado) expect((await violaciones(page)).map(v => v.directiva)).toContain('style-src-elem');
    else expect(await violaciones(page)).toEqual([]);
  });
}
