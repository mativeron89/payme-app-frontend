import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

test.use({ viewport: { width: 320, height: 568 }, locale: 'es-MX' });

test.beforeEach(async ({ page }) => {
  await page.route('**/*', r => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname)
    ? r.fallback() : r.abort());
  await page.clock.setFixedTime(new Date('2026-09-27T12:00:00-06:00'));
  await page.addInitScript(() => {
    localStorage.setItem('payme.app.idioma.v1', 'es');
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
  });
  await ingresar(page);
});

async function configuracion(page: Page) {
  await irEnLaApp(page, '/viaje/d1000000-0000-4000-8000-000000000001');
  await page.getByRole('button', { name: 'Configuración del viaje', exact: true }).click();
}

type Operacion = 'acceptInvitation' | 'editarViaje' | 'aceptarViaje' | 'markAllNotificationsRead' | 'markNotificationRead'
  | 'deleteNotification' | 'deleteAllNotifications' | 'quitarFotoDeViaje' | 'invitarAlViaje';

async function simularError(page: Page, operacion: Operacion, error?: { status: number; code: string }) {
  await page.evaluate(async ({ operacion, error }) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const rutaMock = '/src/api/mock/mockApi.ts';
    const { MockApiError } = await import(/* @vite-ignore */ rutaMock) as typeof import('../src/api/mock/mockApi');
    api[operacion] = async () => {
      if (error) throw new MockApiError(error.status, error.code);
      throw new Error('Fallo de ejemplo');
    };
  }, { operacion, error });
}

/** Conserva el centro de la acción incluso si al confirmar se cierra su editor. */
async function tocarYMedir(page: Page, info: TestInfo, accion: Locator, texto: string) {
  await accion.scrollIntoViewIfNeeded();
  const centro = await accion.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, nombre: el.getAttribute('aria-label') ?? el.textContent };
  });
  await accion.click();
  const aviso = page.locator('.toast');
  await expect(aviso).toHaveText(texto);
  const medida = await aviso.evaluate(async (el, centroOriginal) => {
    await document.fonts.ready;
    await Promise.all(el.getAnimations().map(a => a.finished));
    const rect = el.getBoundingClientRect();
    const medirObstaculo = (selector: string) => {
      const otro = document.querySelector(selector)!.getBoundingClientRect();
      const ancho = Math.max(0, Math.min(rect.right, otro.right) - Math.max(rect.left, otro.left));
      const alto = Math.max(0, Math.min(rect.bottom, otro.bottom) - Math.max(rect.top, otro.top));
      return { rect: otro.toJSON(), ancho, alto, area: ancho * alto };
    };
    const intercepta = (x: number, y: number) => el.contains(document.elementFromPoint(x, y));
    // Incluye los botones que quedan en pantalla cuando cambia o desaparece la acción original.
    const vista = document.querySelector('[role="dialog"]') ?? document;
    const botones = Array.from(vista.querySelectorAll('button')).flatMap(b => {
      const r = b.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!r.width || !r.height || x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) return [];
      return [{ nombre: b.getAttribute('aria-label') ?? b.textContent?.trim(), x, y, interceptado: intercepta(x, y) }];
    });
    return {
      pantalla: [innerWidth, innerHeight], aviso: rect.toJSON(),
      barra: medirObstaculo('.appbar-block'), circulo: medirObstaculo('.appbar-fab'),
      centroOriginal: { ...centroOriginal, interceptado: intercepta(centroOriginal.x, centroOriginal.y) }, botones,
    };
  }, centro);
  await info.attach('medida', { body: JSON.stringify({ texto, ...medida }), contentType: 'application/json' });
  expect(medida.pantalla).toEqual([320, 568]);
  expect(medida.aviso.left).toBeGreaterThanOrEqual(0);
  expect(medida.aviso.top).toBeGreaterThanOrEqual(0);
  expect(medida.aviso.right).toBeLessThanOrEqual(320);
  expect(medida.aviso.bottom).toBeLessThanOrEqual(568);
  for (const obstaculo of [medida.barra, medida.circulo]) {
    expect(obstaculo.rect.width).toBeGreaterThan(0);
    expect(obstaculo.rect.height).toBeGreaterThan(0);
    expect(medida.aviso.bottom).toBeLessThanOrEqual(obstaculo.rect.top);
  }
  await info.attach('aviso', { body: await page.screenshot(), contentType: 'image/png' });
  return medida;
}

for (const falla of [false, true]) {
  test('Configuración al guardar · ' + (falla ? 'error' : 'confirmación'), async ({ page }, info) => {
    await configuracion(page);
    await page.getByRole('button', { name: /Nombre y fechas/ }).click();
    await page.getByLabel('Nombre del viaje', { exact: true }).fill('Viaje de ejemplo');
    if (falla) await simularError(page, 'editarViaje');
    const medida = await tocarYMedir(page, info, page.getByRole('button', { name: 'Guardar', exact: true }),
      falla ? 'No pudimos guardarlo. Prueba de nuevo.' : 'Guardamos los cambios.');
    // W2 · la variante para Continuar deja otra distancia bajo el aviso.
    if (!falla) expect(medida.pantalla[1]! - medida.aviso.bottom).toBe(104);
  });
}

test('Configuración al invitar a una amiga', async ({ page }, info) => {
  await configuracion(page);
  await page.getByLabel('Busca en Amigos o escribe @usuario', { exact: true }).fill('sofi');
  const fila = page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' });
  await tocarYMedir(page, info, fila.getByRole('button', { name: 'Agregar' }), 'Le mandamos la invitación a Sofía Fernández.');
});

test('Avisos al responder una invitación al viaje', async ({ page }, info) => {
  await irEnLaApp(page, '/avisos');
  await simularError(page, 'aceptarViaje');
  await tocarYMedir(page, info, page.getByRole('button', { name: 'Aceptar', exact: true }),
    'No pudimos guardarlo. Prueba de nuevo.');
});

for (const caso of [
  { id: 'C1', error: { status: 429, code: 'viaje_photo_rate_limited' }, texto: 'Muchas fotos seguidas. Prueba en unos minutos.' },
  { id: 'C2', error: { status: 415, code: 'avatar_invalid' }, texto: 'Esa foto no sirve: usa una JPG, PNG o WEBP de hasta 5 MB.' },
  { id: 'C8', error: undefined, texto: 'Quitamos la foto del viaje.' },
]) {
  test(caso.id + ' · foto del viaje al confirmar su eliminación', async ({ page }, info) => {
    await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const leer = api.getViaje;
      let conFoto = true;
      api.getViaje = async (...args) => ({ ...(await leer(...args)), has_photo: conFoto });
      api.quitarFotoDeViaje = async () => { conFoto = false; };
    });
    if (caso.error) await simularError(page, 'quitarFotoDeViaje', caso.error);
    await configuracion(page);
    await page.getByRole('button', { name: 'Foto', exact: true }).click();
    await page.getByRole('button', { name: 'Eliminar foto', exact: true }).click();
    await tocarYMedir(page, info, page.getByRole('dialog').getByRole('button', { name: 'Borrar', exact: true }), caso.texto);
  });
}

test('C5 · límite de miembros al invitar', async ({ page }, info) => {
  await configuracion(page);
  await simularError(page, 'invitarAlViaje', { status: 409, code: 'viaje_members_limit' });
  await page.getByLabel('Busca en Amigos o escribe @usuario', { exact: true }).fill('sofi');
  const fila = page.locator('.vjc-fila').filter({ hasText: 'Sofía Fernández' });
  await tocarYMedir(page, info, fila.getByRole('button', { name: 'Agregar' }), 'Un viaje admite hasta 20 personas.');
});

test('C7 · fecha de cierre rechazada por el servidor', async ({ page }, info) => {
  await configuracion(page);
  await simularError(page, 'editarViaje', { status: 403, code: 'viaje_not_creator' });
  await page.getByRole('button', { name: /Nombre y fechas/ }).click();
  await page.getByLabel('Al', { exact: true }).fill('2027-01-10');
  await tocarYMedir(page, info, page.getByRole('button', { name: 'Guardar', exact: true }),
    'Con esa fecha el viaje se cerraría ahora, y eso sólo lo hace quien lo creó.');
});

test('A1 · viaje no disponible al aceptar su invitación', async ({ page }, info) => {
  await irEnLaApp(page, '/avisos');
  await simularError(page, 'aceptarViaje', { status: 404, code: 'viaje_not_found' });
  await tocarYMedir(page, info, page.getByRole('button', { name: 'Aceptar', exact: true }),
    'Este viaje ya no está disponible.');
});

for (const [op, texto] of [
  ['markAllNotificationsRead', 'No se pudo marcar como leído'],
  ['deleteNotification', 'No se pudo borrar la notificación'],
  ['deleteAllNotifications', 'No se pudieron borrar las notificaciones'],
  ['markNotificationRead', 'No se pudo marcar como leído'],
] as const) {
  test('medición de Avisos al fallar ' + op, async ({ page }, info) => {
    if (op === 'markNotificationRead') {
      await page.evaluate(async () => {
        const ruta = '/src/api/mock/store.ts';
        const { state } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/store');
        const id = 'd5000000-0000-4000-8000-000000000902';
        state.notifications.unshift({
          id, type: 'viaje_member_removed',
          title: 'Aviso individual de ejemplo', body: 'Ya no estás en el viaje de ejemplo.',
          payload: null, related_entity_type: null, related_entity_id: null, read_at: null,
          created_at: new Date().toISOString(),
        });
        (state.destinatarioDeAviso ??= {})[id] = state.user.id;
      });
    }
    await irEnLaApp(page, '/avisos');
    await simularError(page, op);
    const fila = page.locator('.aviso-row--sin-leer').first();
    const borrarTodas = page.getByRole('button', { name: 'Borrar todas', exact: true });
    if (op === 'deleteAllNotifications') await borrarTodas.click();
    const acciones = {
      markAllNotificationsRead: page.getByRole('button', { name: 'Marcar leídos', exact: true }),
      deleteNotification: fila.getByRole('button', { name: 'Borrar notificación', exact: true }),
      deleteAllNotifications: page.getByRole('dialog').getByRole('button', { name: 'Sí, borrar todas', exact: true }),
      markNotificationRead: page.locator('.aviso-row-link').filter({ hasText: 'Ya no estás en el viaje de ejemplo.' }),
    };
    await tocarYMedir(page, info, acciones[op], texto);
  });
}

for (const origen of ['Inicio', 'Avisos']) {
  async function botonSumarme(page: Page) {
    if (origen === 'Avisos') await irEnLaApp(page, '/avisos');
    return page.getByRole('button', { name: 'Sumarme', exact: true });
  }

  for (const caso of [
    { nombre: 'error', texto: 'No pudimos aceptar la invitación', error: { status: 500, code: 'ejemplo' } },
    { nombre: 'mesa cerrada', texto: 'Esta mesa ya cerró.', error: { status: 410, code: 'mesa_not_joinable' } },
  ]) {
    test(`D1156 · Sumarme desde ${origen} · ${caso.nombre}`, async ({ page }, info) => {
      const sumarme = await botonSumarme(page);
      await simularError(page, 'acceptInvitation', caso.error);
      await tocarYMedir(page, info, sumarme, caso.texto);
    });
  }

  test(`D1156 · Sumarme desde ${origen} · aceptada`, async ({ page }, info) => {
    await (await botonSumarme(page)).click();
    await expect(page).toHaveURL(/\/mesa\/PA-4520$/);
    // La mesa tiene «Continuar» en vez del círculo de Escanear.
    const continuar = page.getByRole('button', { name: 'Continuar', exact: true });
    await expect(continuar).toBeVisible();
    const aviso = page.locator('.toast');
    const texto = 'Te sumaste a la mesa ✓';
    await expect(aviso).toHaveText(texto);
    const medida = await aviso.evaluate(async el => {
      await document.fonts.ready;
      await Promise.all(el.getAnimations().map(a => a.finished));
      return { pantalla: [innerWidth, innerHeight], aviso: el.getBoundingClientRect().toJSON(),
        ruta: location.pathname, barra: document.querySelector('.appbar-block')!.getBoundingClientRect().toJSON() };
    });
    await info.attach('medida', { body: JSON.stringify({ texto, ...medida, continuar: await continuar.boundingBox() }),
      contentType: 'application/json' });
    expect(medida.pantalla).toEqual([320, 568]);
    expect(medida.pantalla[1]! - medida.aviso.bottom).toBe(104);
    await expect(aviso).toBeInViewport({ ratio: 1 });
  });
}
