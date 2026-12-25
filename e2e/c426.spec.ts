import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';

async function montar(page: Page, caso: string) {
  await page.goto('/privacy');
  await page.getByRole('heading', { name: 'Aviso de privacidad' }).waitFor();
  await page.evaluate(async nombre => {
    const ruta = '/e2e/fixtures/vistasC426.ts';
    const vistas = await import(/* @vite-ignore */ ruta) as typeof import('./fixtures/vistasC426');
    vistas.montar(nombre);
  }, caso);
}

async function capturas(page: Page, info: TestInfo, caso: string) {
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: info.outputPath(caso + '-' + width + '.png'), animations: 'disabled' });
  }
}

test('C426 · saldo final de Inicio', async ({ page }, info) => {
  await montar(page, 'saldo');
  await expect(page.getByRole('button', { name: 'Puebla, debes $542' })).toContainText('−$542');
  await capturas(page, info, 'saldo');
});

test('C426 · cambiar de grupo conserva el foco y ajusta ambos conteos', async ({ page }, info) => {
  await montar(page, 'columnas');
  const detalle = page.getByRole('combobox', { name: /Detalle/ });
  for (const [valor, n] of [['notas', 2], ['no_usar', 1]] as const) {
    await detalle.focus();
    await detalle.selectOption(valor);
    await expect(page.getByRole('heading', { name: 'Se usa · ' + n, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No se usa · ' + (2 - n), exact: true })).toBeVisible();
    await expect(detalle).toBeFocused();
    if (n === 2) await capturas(page, info, 'columnas');
  }
});

for (const caso of ['arroba', 'legal', 'correo']) {
  test('C426 · contraste de ' + caso, async ({ page }, info) => {
    await montar(page, caso);
    const boton = page.getByRole('button', { name: caso === 'correo' ? 'Siempre por correo' : 'Cerrar sesión' });
    await expect(boton).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const medicion = await boton.evaluate(el => {
        function luz(rgb: string) {
          const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map(n => n / 255)
            .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        }
        let base: Element = el;
        while (getComputedStyle(base).backgroundColor === 'rgba(0, 0, 0, 0)') base = base.parentElement!;
        const fondo = getComputedStyle(base).backgroundColor;
        const tinta = getComputedStyle(el).color;
        const a = luz(fondo), b = luz(tinta);
        return { fondo, tinta, contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
      console.log('C426', caso, colorScheme, JSON.stringify(medicion));
      expect(medicion.contraste).toBeGreaterThanOrEqual(4.5);
      if (colorScheme === 'light') await capturas(page, info, caso);
    }
  });
}

async function demorar(page: Page, metodo: 'crearViaje' | 'crearNotaDeViaje') {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  await page.evaluate(async nombre => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    api[nombre] = async () => {
      await new Promise<void>(r => document.addEventListener('fallar', () => r(), { once: true }));
      throw new Error('sin respuesta');
    };
  }, metodo);
}
const fallar = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('fallar')); });

test('C426 · miembros pendientes y editables tras el error', async ({ page }) => {
  await demorar(page, 'crearViaje');
  await irEnLaApp(page, '/viaje-nuevo');
  await page.getByLabel('Nombre del viaje').fill('Puebla');
  const buscar = page.getByPlaceholder('Nombre o @usuario');
  await buscar.fill('sof');
  const agregar = page.getByRole('button', { name: 'Agregar', exact: true }).first();
  await agregar.click();
  await buscar.fill('');
  const quitar = page.getByRole('button', { name: 'Quitar', exact: true });
  await expect(quitar).toBeEnabled();
  const crear = page.getByRole('button', { name: 'Crear viaje', exact: true });
  const nombre = page.getByLabel('Nombre del viaje');
  await page.locator('#vjc-del').fill('2027-01-05');
  await page.locator('#vjc-al').fill('2027-01-07');
  await page.locator('#vjc-hora').fill('21:15');
  const campos = page.locator('.vjc input');
  await expect(campos).toHaveCount(5);
  await crear.click();
  await expect(quitar).toBeDisabled();
  await expect(page.locator('.vjc input:enabled')).toHaveCount(0);
  await expect(nombre.fill('Otro', { timeout: 350 })).rejects.toThrow(/Timeout/);
  await expect(nombre).toHaveValue('Puebla');
  await fallar(page);
  await expect(crear).toBeFocused();
  await expect(quitar).toBeEnabled();
  await buscar.fill('@mari');
  await expect(agregar).toBeEnabled();
  await nombre.focus();
  await crear.evaluate(b => (b as HTMLButtonElement).click());
  await expect(agregar).toBeDisabled();
  await expect(buscar).toBeDisabled();
  await fallar(page);
  await expect(nombre).toBeFocused();
  await expect(agregar).toBeEnabled();
  const valores = ['Puebla', '2027-01-05', '2027-01-07', '21:15', '@mari'];
  for (const [i, valor] of valores.entries()) {
    await expect(campos.nth(i)).toBeEditable();
    await expect(campos.nth(i)).toHaveValue(valor);
  }
});

for (const lista of [false, true]) {
  test('C426 · conservar el borrador al fallar, lista ' + lista, async ({ page }) => {
    await demorar(page, 'crearNotaDeViaje');
    await irEnLaApp(page, '/viaje-notas/d1000000-0000-4000-8000-000000000001');
    await page.getByRole('button', { name: lista ? 'Armar lista' : 'Escribir nota' }).click();
    const hoja = page.getByRole('dialog');
    const campos = hoja.getByRole('textbox');
    await campos.first().fill('Museo');
    if (lista) {
      await campos.last().fill('Boletos');
      await campos.last().press('Enter');
      await campos.last().fill('Mapa');
    }
    const guardar = hoja.getByRole('button', { name: 'Guardar' });
    await guardar.click();
    const valores = lista ? ['Museo', 'Boletos', 'Mapa'] : ['Museo'];
    for (const i of valores.keys()) await expect(campos.nth(i)).not.toBeEditable();
    if (lista) {
      await expect(hoja.getByRole('button', { name: /Quitar/ })).toBeDisabled();
      await expect(hoja.getByRole('button', { name: 'Agregar' })).toBeDisabled();
    }
    await fallar(page);
    await expect(guardar).toBeFocused();
    await campos.last().focus();
    await guardar.evaluate(b => (b as HTMLButtonElement).click());
    await expect(guardar).toBeDisabled();
    await fallar(page);
    await expect(campos.last()).toBeFocused();
    for (const [i, valor] of valores.entries()) {
      await expect(campos.nth(i)).toBeEditable();
      await expect(campos.nth(i)).toHaveValue(valor);
    }
  });
}

for (const nombre of ['Sugerencias para dividir', 'Análisis interno de PayMe']) {
  test('C426 · releer tras un corte sin repetir el cambio de ' + nombre, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.sugerencias.v1', 'encendido'));
    await ingresar(page);
    await irEnLaApp(page, '/mas');
    if (nombre.startsWith('Análisis')) await page.getByRole('button', { name: 'Mis permisos' }).click();
    const control = page.getByRole('switch', { name: nombre, exact: true });
    await expect(control).toBeEnabled();
    await expect(control).not.toBeChecked();
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      let cambios = 0, lecturas = 0;
      api.grantConsentimiento = async () => {
        document.body.dataset.cambios = String(++cambios);
        throw new Error('sin respuesta');
      };
      api.revokeConsentimiento = async f => {
        document.body.dataset.cambios = String(++cambios);
        if (cambios !== 4) throw new Error('sin respuesta');
        return { purpose_key: f, granted: false, state: 'revoked' };
      };
      api.getConsentimiento = async f => {
        if (cambios === 0) return { purpose_key: f, granted: false, state: 'never' };
        document.body.dataset.consultas = String(++lecturas);
        if (lecturas === 3) throw new Error('sin respuesta');
        if (lecturas === 4) {
          await new Promise<void>(r => document.addEventListener('fallar', () => r(), { once: true }));
          throw new Error('sin respuesta');
        }
        if (lecturas === 5) return { purpose_key: f, granted: true, state: 'granted' };
        return { purpose_key: f, granted: lecturas === 1, state: lecturas === 1 ? 'granted' : 'revoked' };
      };
    });
    for (const i of [1, 2, 3]) {
      await control.click();
      await expect(page.locator('body')).toHaveAttribute('data-consultas', String(i));
      await expect(page.locator('body')).toHaveAttribute('data-cambios', String(i));
      if (i < 3) await expect(control).toBeChecked({ checked: i === 1 });
    }
    await expect(control).toHaveCount(0);
    await expect(page.getByText('Por ahora no está disponible. Prueba de nuevo más tarde.')).toBeVisible();
    if (nombre.startsWith('Sugerencias')) {
      expect(await page.evaluate(async () => {
        const ruta = '/src/api/sugerencias.ts';
        return (await import(/* @vite-ignore */ ruta)).permisoDeSugerencias.vacia();
      })).toBe(true);
    }
    const consultar = page.getByRole('button', { name: 'Consultar estado' });
    await expect(consultar).toBeFocused();
    await consultar.click();
    await expect(consultar).toBeDisabled();
    await expect(consultar).toBeFocused();
    await consultar.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-consultas', '4');
    await fallar(page);
    await expect(consultar).toBeEnabled();
    await expect(consultar).toBeFocused();
    await consultar.click();
    await expect(control).toBeChecked();
    await expect(control).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-cambios', '3');
    await expect(page.locator('body')).toHaveAttribute('data-consultas', '5');
    await control.click();
    await expect(control).not.toBeChecked();
    await expect(page.locator('body')).toHaveAttribute('data-cambios', '4');
    await expect(page.locator('body')).toHaveAttribute('data-consultas', '5');
  });
}

test('C426B · consulta disponible también al retirar con la capacidad apagada', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.mock.sugerencias.v1', 'apagado');
    localStorage.setItem('payme.app.mock.consentimientos_otorgados.v1', 'sugerencias');
  });
  await ingresar(page);
  await irEnLaApp(page, '/mas');
  const control = page.getByRole('switch', { name: 'Sugerencias para dividir' });
  await expect(control).toBeChecked();
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    let cambios = 0, lecturas = 0;
    api.revokeConsentimiento = async f => {
      document.body.dataset.cambios = String(++cambios);
      if (cambios === 1) throw new Error('red');
      return { purpose_key: f, granted: false, state: 'revoked' };
    };
    api.getConsentimiento = async f => {
      if (++lecturas === 1) throw new Error('red');
      return { purpose_key: f, granted: true, state: 'granted' };
    };
  });
  await control.click();
  const consultar = page.getByRole('button', { name: 'Consultar estado' });
  await expect(consultar).toBeFocused();
  await consultar.click();
  await expect(control).toBeChecked();
  await expect(page.locator('body')).toHaveAttribute('data-cambios', '1');
  await control.click();
  await expect(control).not.toBeChecked();
  await expect(control).toBeDisabled();
  await expect(page.locator('body')).toHaveAttribute('data-cambios', '2');
});

for (const [finalidad, nombre] of [
  ['sugerencias', 'Sugerencias para dividir'],
  ['analisis_interno', 'Análisis interno de PayMe'],
] as const) {
  const analisis = finalidad === 'analisis_interno';
  test('C426C · primera lectura fallida y consulta de ' + nombre, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.sugerencias.v1', 'encendido'));
    await ingresar(page);
    if (analisis) await irEnLaApp(page, '/mas');
    await page.evaluate(async esAnalisis => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      let lecturas = 0, escrituras = 0;
      const registrar = () => { document.body.dataset.pedidos = JSON.stringify({ lecturas, escrituras }); };
      api.grantConsentimiento = api.revokeConsentimiento = async () => {
        escrituras++;
        registrar();
        throw new Error('escritura inesperada');
      };
      if (!esAnalisis) api.getConsentimientosOpcionales = async () => {
        lecturas++;
        registrar();
        throw new Error('red');
      };
      api.getConsentimiento = async f => {
        lecturas++;
        registrar();
        if (lecturas === 1) throw new Error('red');
        return { purpose_key: f, granted: true, state: 'granted' };
      };
    }, analisis);
    if (analisis) await page.getByRole('button', { name: 'Mis permisos' }).click();
    else await irEnLaApp(page, '/mas');
    const fila = page.locator('.privacidad-fila').filter({ hasText: nombre });
    const consultar = fila.getByRole('button', { name: 'Consultar estado' });
    await expect(consultar).toBeEnabled();
    await expect(fila.getByRole('switch')).toHaveCount(0);
    await expect(fila.getByRole('status')).toHaveText('Por ahora no está disponible. Prueba de nuevo más tarde.');
    await expect(page.locator('body')).toHaveAttribute('data-pedidos', JSON.stringify({ lecturas: 1, escrituras: 0 }));
    await consultar.click();
    await expect(fila.getByRole('switch', { name: nombre })).toBeChecked();
    await expect(fila.getByRole('status')).toHaveCount(0);
    await expect(consultar).toHaveCount(0);
    await expect(page.locator('body')).toHaveAttribute('data-pedidos', JSON.stringify({ lecturas: 2, escrituras: 0 }));
  });

  for (const activar of [true, false]) {
    test('C426C · ' + nombre + ' · una escritura por gesto y lecturas según el error, activar ' + activar, async ({ page }) => {
      await page.addInitScript(inicio => {
        localStorage.setItem('payme.app.mock.sugerencias.v1', 'encendido');
        if (inicio) localStorage.setItem('payme.app.mock.consentimientos_otorgados.v1', inicio);
      }, activar ? null : finalidad);
      await ingresar(page);
      await irEnLaApp(page, '/mas');
      if (analisis) await page.getByRole('button', { name: 'Mis permisos' }).click();
      const control = page.getByRole('switch', { name: nombre, exact: true });
      await expect(control).toBeEnabled();
      await expect(control).toBeChecked({ checked: !activar });
      const fila = page.locator('.privacidad-fila').filter({ has: control });
      const ahora = 'Por ahora no está disponible. Prueba de nuevo más tarde.';
      const fallo = 'No se pudo guardar';
      for (const [codigo, lecturas, aviso] of [
        [401, 0, fallo], [403, 0, 'Esta opción no está disponible para tu cuenta.'], [409, 0, ahora],
        [422, 0, fallo], [429, 0, fallo], ['consent_grant_unavailable', 0, ahora],
        [408, 1, fallo], [500, 1, fallo], [502, 1, fallo], [503, 1, fallo], ['red', 1, fallo], ['caida', 1, ahora],
      ] as const) {
        await test.step(String(codigo), async () => {
          await page.evaluate(async ({ codigo, activar }) => {
            const ruta = '/src/api/index.ts', mock = '/src/api/mock/mockApi.ts';
            const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
            const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
            const conteo = { altas: 0, bajas: 0, lecturas: 0 };
            const registrar = () => { document.body.dataset.pedidos = JSON.stringify(conteo); };
            registrar();
            const error = typeof codigo === 'number' ? new MockApiError(codigo, 'rechazo') : new Error(codigo);
            api.grantConsentimiento = async () => { conteo.altas++; registrar(); throw error; };
            api.revokeConsentimiento = async () => { conteo.bajas++; registrar(); throw error; };
            api.getConsentimiento = async f => {
              conteo.lecturas++;
              registrar();
              if (codigo === 'caida') throw new Error('red');
              return { purpose_key: f, granted: !activar, state: activar ? 'revoked' : 'granted' };
            };
          }, { codigo, activar });
          await control.click();
          if (codigo === 'caida') {
            await expect(control).toHaveCount(0);
            await expect(page.getByRole('button', { name: 'Consultar estado' })).toBeFocused();
            await expect(page.getByText(ahora)).toBeVisible();
          } else {
            await expect(control).toBeEnabled();
            await expect(control).toBeChecked({ checked: !activar });
            await expect(fila.getByRole('status')).toHaveText(aviso);
          }
          await expect(page.locator('body')).toHaveAttribute('data-pedidos', JSON.stringify({
            altas: Number(activar), bajas: Number(!activar), lecturas,
          }));
        });
      }
    });
  }
}

test('C426B · el foco de la foto se mantiene durante la consulta en Mis permisos', async ({ page }) => {
  await ingresar(page);
  await irEnLaApp(page, '/mas');
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    let consultas = 0, cambios = 0;
    api.getFotoPerfilNoAmigos = async () => {
      // StrictMode puede leer la foto más de una vez al montar. Contar desde el gesto.
      if (cambios) {
        document.body.dataset.consultas = String(++consultas);
        if (consultas === 1) throw new Error('red');
        await new Promise<void>(r => document.addEventListener('fallar', () => r(), { once: true }));
      }
      return { purpose_key: 'foto_perfil_no_amigos', granted: true, state: 'granted',
        since: '2026-10-23T00:00:00.000Z', notice_version: '3.1.0', notice_hash: 'a'.repeat(64) };
    };
    api.revokeFotoPerfilNoAmigos = async () => {
      document.body.dataset.cambios = String(++cambios);
      throw new Error('red');
    };
  });
  await page.getByRole('button', { name: 'Mis permisos' }).click();
  const filaFoto = page.locator('.privacidad-fila').filter({ hasText: 'Mostrar mi foto' });
  const control = filaFoto.getByRole('switch');
  await control.click();
  const consultar = filaFoto.getByRole('button', { name: 'Consultar estado' });
  await expect(consultar).toBeFocused();
  await consultar.click();
  await expect(consultar).toBeDisabled();
  await expect(consultar).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-consultas', '2');
  await fallar(page);
  await expect(control).toBeFocused();
  await expect(control).toBeChecked();
  await expect(page.locator('body')).toHaveAttribute('data-cambios', '1');
});
