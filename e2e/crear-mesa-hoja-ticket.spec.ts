import { expect, test, type Locator, type Page } from '@playwright/test';
import { omitirGuiaEnFixture } from './_app';
import { camaraSimulada, sacarFoto } from './_camara';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';

// Sólo contra la fachada del servidor de desarrollo en modo mock.
async function entrar(page: Page, en = false) {
  await omitirGuiaEnFixture(page);
  await camaraSimulada(page);
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('luna@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('demo'.repeat(3));
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
  if (en) {
    await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
    await page.reload();
    await expect(page.getByRole('button', { name: 'Scan', exact: true })).toBeVisible();
  }
}

// El mock exige una imagen que se pueda decodificar y supere el piso de tamaño.
async function ticketSintetico(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'black';
    ctx.font = '32px monospace';
    for (let i = 1; i <= 20; i++) ctx.fillText('Plato ' + i + '                 10.00', 40, 50 * i);
    ctx.fillText('Total                   200.00', 40, 1120);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  return { name: 'ticket.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

async function medir(page: Page, aviso: Locator, nombre: string) {
  await expect(aviso).toBeVisible();
  await aviso.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const dentro = await aviso.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= -1 && r.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1
      && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  expect(dentro).toBe(true);
  await page.screenshot({ path: test.info().outputPath(nombre + '.png'), animations: 'disabled' });
}

async function arrastrar(page: Page, zona: Locator) {
  const caja = (await zona.boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + 16;
  const sesion = await page.context().newCDPSession(page);
  try {
    await sesion.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) {
      await sesion.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 18 }] });
    }
    await sesion.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await sesion.detach();
  }
}

for (const forzada of [false, true]) {
  test('Ticket de 20 filas, total ' + (forzada ? 'distinto' : 'correcto'), async ({ page }) => {
    await configurarTicketSinQr(page);
    await entrar(page);
    await page.evaluate(async distinta => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const scan = api.scanTicket.bind(api);
      api.scanTicket = async (...args) => {
        const r = await scan(...args);
        return { ...r, total_cents: 20000, total_detected_cents: distinta ? 20500 : 20000,
          items: Array.from({ length: 20 }, (_, i) => ({
            ...r.items[0]!, name: 'Plato ' + (i + 1), quantity: 1, price_cents: 1000,
          })) };
      };
    }, forzada);
    await page.getByRole('button', { name: 'Escanear', exact: true }).click();
    await sacarFoto(page, await ticketSintetico(page));
    const abrir = page.getByRole('button', { name: 'Ver el ticket' });
    if (!forzada) await abrir.click();
    const hoja = page.getByRole('dialog', { name: /Ticket · 20 consumos/ });
    const lista = hoja.locator('.ticket-sheet-scroll');
    await expect(lista).toBeVisible();
    await lista.evaluate(el => { el.scrollTop = 300; });
    await arrastrar(page, lista);
    await expect.poll(() => lista.evaluate(el => el.scrollTop)).toBeLessThan(300);
    await hoja.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
    await expect(hoja).toBeVisible();
    await arrastrar(page, hoja.locator('.ticket-sheet-head'));
    if (forzada) {
      await expect(hoja.locator('.ticket-recovery')).toBeVisible();
      await expect(hoja).toHaveCSS('transform', 'none');
    } else {
      await expect(hoja).toHaveCount(0);
      await abrir.click();
      await arrastrar(page, hoja.locator('.ticket-sheet-head'));
      await expect(hoja).toHaveCount(0);
    }
  });
}

type VentanaQR = typeof window & {
  pruebaQR: {
    pedidos: string[];
    altas: string[];
    recuperar: () => void;
    responder: () => void;
  };
};

async function prepararQR(page: Page, en: boolean, ausente: boolean) {
  const id = 'b0000000-0000-4000-8000-000000000001';
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
  await entrar(page, en);
  await page.goto('/?r=' + id);
  const escanear = page.getByRole('button', { name: en ? 'Scan' : 'Escanear', exact: true });
  await expect(escanear).toBeVisible();
  await page.evaluate(async ausente => {
    const ruta = '/src/api/index.ts', mock = '/src/api/mock/mockApi.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    const buscar = api.getRestaurant.bind(api);
    const crear = api.createMesa.bind(api);
    let disponible = false;
    let responder!: () => void;
    const espera = new Promise<void>(resolve => { responder = resolve; });
    const pedidos: string[] = [];
    const altas: string[] = [];
    (window as VentanaQR).pruebaQR = { pedidos, altas, recuperar: () => { disponible = true; }, responder };
    api.getRestaurant = async id => {
      pedidos.push(id);
      if (ausente) throw new MockApiError(404, 'restaurant_not_found');
      if (!disponible) throw new TypeError('red');
      await espera;
      return buscar(id);
    };
    api.createMesa = async (pedido, intento) => {
      altas.push(pedido.restaurant_id);
      return crear(pedido, intento);
    };
  }, ausente);
  await escanear.click();
  const mensaje = ausente
    ? en ? "We couldn't find that restaurant." : 'No encontramos ese restaurante.'
    : en ? "We couldn't connect. Try again." : 'No pudimos conectar. Prueba de nuevo.';
  await expect(page.locator('.note-orange[role="alert"]')).toHaveText(mensaje);
  await sacarFoto(page, await ticketSintetico(page), { usar: false });
  await page.getByRole('button', { name: en ? 'Use photo' : 'Usar foto', exact: true }).click();
  await page.getByRole('radio', { name: en ? /Split evenly/ : /En partes iguales/ }).click();
  const mas = page.getByRole('button', { name: en ? 'One more diner' : 'Un comensal más' });
  await mas.click();
  await mas.click();
  const alerta = page.locator('.ticket-flow-scroll .form-error[role="alert"]');
  await expect(alerta).toHaveText(mensaje);
  const continuar = page.getByRole('button', { name: en ? 'Continue' : 'Continuar', exact: true });
  const llamadas = () => page.evaluate(() => {
    const { pedidos, altas } = (window as VentanaQR).pruebaQR;
    return { pedidos, altas };
  });
  // StrictMode puede repetir el efecto al montar. Medimos el incremento desde el error.
  const inicial = await llamadas();
  expect(inicial.pedidos.length).toBeGreaterThan(0);
  expect(new Set(inicial.pedidos)).toEqual(new Set([id]));
  expect(inicial.altas).toEqual([]);
  return { id, alerta, mensaje, continuar, llamadas, inicial };
}

for (const width of [320, 390]) for (const en of [false, true]) {
  test.describe((en ? 'EN ' : 'ES ') + width, () => {
    test.use({ viewport: { width, height: width === 320 ? 568 : 844 } });
    const red = en ? "We couldn't connect. Try again." : 'No pudimos conectar. Prueba de nuevo.';
    const retry = en ? 'Retry' : 'Reintentar';
    const google = en ? 'Continue with Google' : 'Continuar con Google';

    test('QR recuperado · dos toques hacen un pedido y después se crea una sola mesa', async ({ page }) => {
      const { id, alerta, continuar, llamadas, inicial } = await prepararQR(page, en, false);
      await page.evaluate(() => (window as VentanaQR).pruebaQR.recuperar());
      await continuar.click();
      await continuar.click();
      const pedidos = [...inicial.pedidos, id];
      expect(await llamadas()).toEqual({ pedidos, altas: [] });
      await expect(alerta).toHaveText(en
        ? 'Identifying the restaurant… try again in a moment.'
        : 'Identificando el restaurante… prueba de nuevo en un momento.');
      await medir(page, alerta, 'qr-reintento');
      await page.evaluate(() => (window as VentanaQR).pruebaQR.responder());
      await expect(alerta).toHaveCount(0);
      expect(await llamadas()).toEqual({ pedidos, altas: [] });
      await continuar.click();
      await expect(page.getByRole('heading', { name: en ? 'Share the table' : 'Compartir la mesa' })).toBeVisible();
      expect(await llamadas()).toEqual({ pedidos, altas: [id] });
    });

    test('QR ausente · Continuar conserva el 404 sin pedir de nuevo ni crear mesa', async ({ page }) => {
      const { alerta, mensaje, continuar, llamadas, inicial } = await prepararQR(page, en, true);
      await continuar.click();
      await expect(continuar).toBeEnabled();
      await expect(alerta).toBeVisible();
      await expect(alerta).toHaveText(mensaje);
      expect(await llamadas()).toEqual(inicial);
    });

    for (const metodo of ['getRestaurant', 'resolveRestaurant'] as const) {
      for (const estado of [404, 0]) {
        test(metodo + (estado ? ' 404' : ' sin red'), async ({ page }) => {
          if (metodo === 'resolveRestaurant') await configurarTicketSinQr(page);
          await entrar(page, en);
          await page.evaluate(async ({ metodo, estado }) => {
            const ruta = '/src/api/index.ts', mock = '/src/api/mock/mockApi.ts';
            const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
            const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
            api[metodo] = async () => {
              if (estado) throw new MockApiError(estado, 'restaurant_not_found');
              throw new TypeError('red');
            };
          }, { metodo, estado });
          await page.getByRole('button', { name: en ? 'Scan' : 'Escanear', exact: true }).click();
          if (metodo === 'resolveRestaurant') {
            await sacarFoto(page, await ticketSintetico(page), { usar: false });
            await page.getByRole('button', { name: en ? 'Use photo' : 'Usar foto', exact: true }).click();
          }
          const texto = en ? "We couldn't find that restaurant." : 'No encontramos ese restaurante.';
          const aviso = page.getByText(estado ? texto : red, { exact: true });
          await medir(page, aviso, metodo + '-' + estado);
          await expect(page.getByText(estado ? red : texto, { exact: true })).toHaveCount(0);
        });
      }
    }

    for (const metodo of ['getPrivacyNotice', 'getLegalText']) {
      test('Alta con un solo regreso de Google y error en ' + metodo, async ({ page }) => {
        await page.addInitScript(en => {
          localStorage.setItem('payme.app.idioma.v1', en ? 'en' : 'es');
          for (const clave of ['public_signup', 'google_sin_cuenta', 'google_redirect', 'google_redirect_signup']) {
            localStorage.setItem('payme.app.mock.' + clave + '.v1', 'true');
          }
          localStorage.setItem('payme.app.mock.legal_3_0_0.v1', 'on');
          if (location.hash.startsWith('#google_signup=')) {
            sessionStorage.removeItem('payme.app.google_alta_contexto.v1');
            sessionStorage.setItem('regresos', String(Number(sessionStorage.getItem('regresos')) + 1));
          }
        }, en);
        // En el documento de vuelta, sostener el corte hasta la acción de la persona.
        await page.route('**/src/main.tsx*', async ruta => {
          const respuesta = await ruta.fetch();
          await ruta.fulfill({ response: respuesta, body: `
            import { api as fachada } from '/src/api/index.ts';
            if (sessionStorage.getItem('regresos')) {
              const canjear = fachada.googleRedirectSignup.bind(fachada);
              window.canjes = 0;
              fachada.googleRedirectSignup = (...args) => {
                window.canjes++;
                return canjear(...args);
              };
              // Esperar el otro documento para que su carga no oculte el error.
              const aviso = '${metodo}' === 'getPrivacyNotice';
              const otro = aviso ? 'getLegalText' : 'getPrivacyNotice';
              const cargar = fachada[otro].bind(fachada);
              let listo;
              const resto = new Promise(resolve => { listo = resolve; });
              fachada[otro] = async (...args) => {
                const resultado = await cargar(...args);
                if (!aviso || args[0] === 'terminos_uso') listo();
                return resultado;
              };
              const leer = fachada.${metodo}.bind(fachada);
              fachada.${metodo} = async (...args) => {
                if (!window.conRed) { await resto; throw new TypeError('red'); }
                return leer(...args);
              };
            }
            ${await respuesta.text()}` });
        });
        await page.goto('/');
        await page.getByRole('button', { name: en ? 'Create your account' : 'Crea tu cuenta', exact: true }).click();
        const boton = page.getByRole('button', { name: google, exact: true });
        await expect(boton).toHaveAttribute('data-state', /^crear:/);
        // Al volver simulamos la pérdida del contexto. Antes de salir
        // Google está activo sin marcar la casilla de correo.
        await expect(page.getByRole('checkbox')).not.toBeChecked();
        await expect(boton).toBeEnabled();
        await boton.click();
        const form = page.locator('.ingreso-alta-vuelta');
        await medir(page, form.getByText(red, { exact: true }), metodo);
        const contenido = await page.locator('.ingreso-burbuja').evaluate(el => {
          const caja = el.getBoundingClientRect();
          return ['.ingreso-burbuja-titulo', '.ingreso-burbuja-sub'].every(selector => {
            const r = el.querySelector(selector)!.getBoundingClientRect();
            return r.top >= caja.top && r.bottom <= caja.bottom && r.left >= caja.left && r.right <= caja.right;
          });
        });
        expect(contenido).toBe(true);
        const crear = form.locator('button[type=submit]');
        const casilla = form.getByRole('checkbox');
        const canjes = () => page.evaluate(() => (window as Window & { canjes?: number }).canjes);
        await expect(casilla).toHaveCount(0);
        await expect(crear).toBeDisabled();
        await form.evaluate(el => (el as HTMLFormElement).requestSubmit());
        expect(await canjes()).toBe(0);
        await page.evaluate(() => { Object.assign(window, { conRed: true }); });
        await form.getByRole('button', { name: retry }).click();
        await expect(form.getByRole('alert')).toHaveCount(0);
        await expect(casilla).toHaveCount(1);
        await expect(casilla).toBeVisible();
        await expect(casilla).not.toBeChecked();
        await expect(crear).toBeDisabled();
        expect(await canjes()).toBe(0);
        // Sólo una aceptación explícita posterior al reintento permite el alta.
        await casilla.check();
        await expect(crear).toBeEnabled();
        await casilla.uncheck();
        await expect(crear).toBeDisabled();
        expect(await canjes()).toBe(0);
        await casilla.check();
        await expect(crear).toBeEnabled();
        await crear.click();
        await expect(page.getByRole('button', { name: en ? 'Scan' : 'Escanear', exact: true })).toBeVisible();
        await expect(form).toHaveCount(0);
        expect(await canjes()).toBe(1);
        expect(await page.evaluate(() => Object.keys(JSON.parse(
          localStorage.getItem('payme.app.mock.google_signup_pending.v1') ?? '{}',
        )))).toHaveLength(0);
        expect(await page.evaluate(() => sessionStorage.getItem('regresos'))).toBe('1');
      });
    }

    test('Vincular tras un rechazo del botón de Google', async ({ page }) => {
      const errores: Error[] = [];
      page.on('pageerror', e => errores.push(e));
      await page.addInitScript(() => {
        localStorage.setItem('payme.app.mock.google_redirect.v1', 'true');
        localStorage.setItem('payme.app.mock.google_redirect_link.v1', 'true');
      });
      // El botón local entrega el mismo rechazo de ready que un script que no cargó.
      await page.route('**/src/api/googleIdentity.ts', async ruta => {
        await ruta.fulfill({ contentType: 'text/javascript', body: `
          export * from '/src/api/googleIdentity.ts?local';
          import { renderGoogleIdentityButton as montar } from '/src/api/googleIdentity.ts?local';
          let fallo = true;
          export function renderGoogleIdentityButton(opciones) {
            if (fallo && opciones.container.closest('.cuentas-conectadas')) {
              fallo = false;
              return { ready: Promise.reject(new Error('red')), dispose() {} };
            }
            return montar(opciones);
          }` });
      });
      await entrar(page, en);
      await page.goto('/#/mas');
      const panel = page.locator('.cuentas-conectadas');
      await panel.getByRole('button', { name: en ? 'Link Google' : 'Vincular Google', exact: true }).click();
      const alerta = panel.getByRole('alert');
      await expect(alerta).toBeVisible();
      // Que la barra inferior fija no tape el aviso ni sus acciones en la captura.
      await alerta.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await medir(page, alerta, 'vincular');
      expect(await alerta.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [r.left + 4, r.right - 4].every(x =>
          el.contains(document.elementFromPoint(x, r.top + r.height / 2)));
      })).toBe(true);
      await expect(panel.getByRole('alert')).toContainText(red);
      await panel.getByRole('button', { name: retry }).click();
      const continuar = panel.getByRole('button', { name: google, exact: true });
      await expect(continuar).toHaveAttribute('data-ux-mode', 'redirect');
      await continuar.click();
      await panel.locator('input[type=password]').fill('demo'.repeat(3));
      await panel.getByRole('button', { name: en ? 'Link' : 'Vincular', exact: true }).click();
      await expect(panel.getByText(en ? 'Linked' : 'Vinculada', { exact: true })).toBeVisible();
      expect(errores).toEqual([]);
    });
  });
}

for (const en of [false, true]) {
  const idioma = en ? 'EN' : 'ES';
  for (const diario of [true, false]) {
    test('D1273 · fotos · ' + idioma + (diario ? ' cupo diario' : ' otro 429'), async ({ page }) => {
      await configurarTicketSinQr(page);
      await entrar(page, en);
      await page.evaluate(async diario => {
        const ruta = '/src/api/index.ts', errores = '/src/api/mock/mockApi.ts';
        const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
        const { MockApiError } = await import(/* @vite-ignore */ errores) as typeof import('../src/api/mock/mockApi');
        api.scanTicket = async () => { throw new MockApiError(429, diario ? 'ocr_daily_quota_exhausted' : 'too_many_requests'); };
      }, diario);
      await page.getByRole('button', { name: en ? 'Scan' : 'Escanear', exact: true }).click();
      await sacarFoto(page, await ticketSintetico(page), { usar: false });
      await page.getByRole('button', { name: en ? 'Use photo' : 'Usar foto', exact: true }).click();
      const aviso = page.getByRole('alert');
      const reintentar = page.getByRole('button', { name: en ? 'Retry' : 'Reintentar' });
      if (!diario) {
        await expect(aviso).toBeVisible();
        await expect(aviso).not.toContainText('30');
        await expect(reintentar).toBeVisible();
        return;
      }
      await expect(aviso).toContainText(en
        ? "You've reached today's limit of 30 photos. You can add the dishes by hand."
        : 'Llegaste al límite de 30 fotos por hoy. Puedes cargar los platos a mano.');
      await expect(reintentar).toHaveCount(0);
      await expect(aviso.getByRole('button')).toHaveCount(1);
      await aviso.getByRole('button', { name: en ? 'Enter it by hand' : 'Cargarlo a mano' }).click();
      await expect(page.getByRole('heading', { name: en ? 'How are you splitting?' : '¿Cómo dividen?' })).toBeVisible();
    });
  }

  for (const cantidad of [100, 101]) {
    test('D1273 · ' + cantidad + ' platos · ' + idioma, async ({ page }) => {
      await configurarTicketSinQr(page);
      await entrar(page, en);
      await page.evaluate(async cantidad => {
        const ruta = '/src/api/index.ts', errores = '/src/api/mock/mockApi.ts';
        const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
        const { MockApiError } = await import(/* @vite-ignore */ errores) as typeof import('../src/api/mock/mockApi');
        const original = api.scanTicket.bind(api);
        api.scanTicket = async (...args) => {
          const r = await original(...args);
          return { ...r, total_cents: cantidad * 100, total_detected_cents: cantidad * 100,
            items: [50, cantidad - 50].map((quantity, i) => ({
              ...r.items[0]!, name: 'Plato ' + i, quantity, price_cents: 100,
            })) };
        };
        const pedidos: number[] = [];
        Object.assign(window, { pedidos });
        api.createMesa = async pedido => {
          pedidos.push(pedido.items.length);
          throw new MockApiError(400, 'validation_error', {
            issues: [{ path: 'items', message: 'Array must contain at most 100 element(s)' }],
          });
        };
      }, cantidad);
      await page.getByRole('button', { name: en ? 'Scan' : 'Escanear', exact: true }).click();
      await sacarFoto(page, await ticketSintetico(page), { usar: false });
      await page.getByRole('button', { name: en ? 'Use photo' : 'Usar foto', exact: true }).click();
      await page.getByRole('radio', { name: en ? /Split evenly/ : /En partes iguales/ }).click();
      const mas = page.getByRole('button', { name: en ? 'One more diner' : 'Un comensal más' });
      await mas.click();
      await mas.click();
      const continuar = page.getByRole('button', { name: en ? 'Continue' : 'Continuar', exact: true });
      const aviso = page.getByText(en ? 'A table can have up to 100 dishes. Remove some to continue.'
        : 'Una mesa admite hasta 100 platos. Quita algunos para continuar.', { exact: true });
      if (cantidad === 100) {
        await expect(aviso).toHaveCount(0);
        await continuar.click();
      } else {
        await expect(continuar).toBeDisabled();
      }
      await expect(aviso).toBeVisible();
      expect(await page.evaluate(() => (window as Window & { pedidos?: number[] }).pedidos))
        .toEqual(cantidad === 100 ? [100] : []);
    });
  }
}

test('Alta con credencial retenida sin aceptar los términos no llama a googleRegister', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.public_signup.v1', 'true');
    localStorage.setItem('payme.app.mock.google_sin_cuenta.v1', 'true');
    localStorage.setItem('payme.app.mock.google_continue.v1', 'false');
    localStorage.setItem('payme.app.mock.legal_3_0_0.v1', 'on');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Crea tu cuenta', exact: true }).click();
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const registrar = api.googleRegister.bind(api);
    const espia = Object.assign(window, { altas: 0 });
    api.googleRegister = (...args) => {
      espia.altas++;
      return registrar(...args);
    };
  });
  const casilla = page.getByRole('checkbox');
  await casilla.check();
  await page.getByRole('button', { name: 'Continuar con Google', exact: true }).click();
  const crear = page.getByRole('button', { name: 'Crear mi cuenta', exact: true });
  await expect(crear).toBeVisible();
  await casilla.uncheck();
  await expect(casilla).not.toBeChecked();
  await expect(crear).toBeDisabled();
  expect(await page.evaluate(() => (window as Window & { altas?: number }).altas)).toBe(0);
});
