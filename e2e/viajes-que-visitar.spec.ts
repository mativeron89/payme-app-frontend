import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { ingresar } from './_app';

const punto = { latitude: 18.12345671, longitude: -91.12345679 };
const fila = '.visita-fila';
const armar = '.visita .vj-pie button';
const actual = '.visita-opciones label:first-child input';
const otraCiudad = '.visita-opciones label:last-child input';
const otra = '.visita-otra';
const volver = '.hdr-back';
type Modo = 'realSimulado' | 'espera' | 'negada' | 'sin-senal' | 'invalida';
type Prueba = Window & { prueba: {
  sinLugares?: boolean; perfil: unknown; resuelto: boolean; consultas: number; completar?: (valor?: unknown) => void; modo: Modo; lecturas: number; pedidos: string[]; abortados: number; resolver?: (anterior?: boolean) => void; filtracion: boolean;
} };
const estado = (p: Page) => p.evaluate(() => {
  const { lecturas, pedidos, abortados } = (window as unknown as Prueba).prueba;
  return { lecturas, pedidos, abortados };
});
async function edad(p: Page, valor: unknown) {
  await p.evaluate(v => {
    const s = (window as unknown as Prueba).prueba;
    s.perfil = v;
    s.resuelto = false;
  }, valor);
}
async function modo(p: Page, valor: Modo) {
  await p.evaluate(v => { (window as unknown as Prueba).prueba.modo = v; }, valor);
}
async function caso(p: Page, valor: Parameters<typeof import('../src/api/mock/queVisitar').simularRecorrido>[0]) {
  await p.evaluate(async v => {
    const ruta = '/src/api/mock/queVisitar.ts';
    (await import(/* @vite-ignore */ ruta)).simularRecorrido(v);
  }, valor);
}
async function alta(p: Page, valor: Parameters<typeof import('../src/api/mock/itinerario').simularAlta>[0]) {
  await p.evaluate(async v => {
    const ruta = '/src/api/mock/itinerario.ts';
    (await import(/* @vite-ignore */ ruta)).simularAlta(v);
  }, valor);
}
async function ir(p: Page, numero = 1) {
  await p.evaluate(n => {
    history.pushState(null, '', (n === 3 ? '/viaje-cerrado/' : '/viaje/') + 'd1000000-0000-4000-8000-00000000000' + n);
    dispatchEvent(new PopStateEvent('popstate'));
  }, numero);
}
async function iniciar(p: Page, en = false, plan = true) {
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation(punto);
  await p.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await p.clock.setFixedTime(new Date('2026-10-05T12:10:00Z'));
  await ingresar(p);
  if (en) {
    await p.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
    await p.reload();
    await p.locator('.app .screen').first().waitFor();
  }
  await p.evaluate(async ({ plan, punto }) => {
    const ruta = '/src/api/index.ts', viajes = '/src/api/mock/viajes.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { viajeDelPlan, VIAJES_SEMILLA } = await import(/* @vite-ignore */ viajes) as typeof import('../src/api/mock/viajes');
    for (const id of [VIAJES_SEMILLA.cancun, VIAJES_SEMILLA.oaxaca, VIAJES_SEMILLA.monterrey]) {
      const v = viajeDelPlan(id);
      v.destino_pais = 'MX';
      if (plan) v.itinerario = ['Cancún', null, 'Valladolid'].map((lugar, i) => ({
        id: crypto.randomUUID(), tipo: 'actividad', titulo: ['Paseo', 'Descanso', 'Cenote Ik Kil'][i]!,
        fecha: '2026-10-0' + (i + 5), lugar, hora: '08:40', origen: 'excel', fila_origen: i + 2,
        monto_cents: null, moneda: null, notas: null, link: null,
      }));
    }
    const s: Prueba['prueba'] = { perfil: true, resuelto: false, consultas: 0, modo: 'realSimulado', lecturas: 0, pedidos: [], abortados: 0, filtracion: false };
    (window as unknown as Prueba).prueba = s;
    // El login normal no trae la edad. Sólo la respuesta privada de /account/me la aporta.
    const perfil = api.getProfileIdentity;
    api.getProfileIdentity = async sesion => {
      s.consultas++;
      const valor = s.perfil === 'pendiente'
        ? await new Promise<unknown>(ok => { s.completar = (respuesta = true) => ok(respuesta); })
        : s.perfil;
      if (valor === 'error') { s.resuelto = true; throw new Error('Sin conexión'); }
      const { user } = await perfil(sesion);
      s.resuelto = true;
      if (valor === 'otra cuenta') return { user: { ...user, id: crypto.randomUUID(), is_adult: true } };
      return { user: { ...user, is_adult: valor as boolean | null } };
    };
    const geo = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, error, opciones) => {
      s.lecturas++;
      if (s.modo === 'espera') s.resolver = anterior => {
        const coords = anterior ? { ...punto, latitude: punto.latitude + 1 } : punto;
        ok({ coords } as GeolocationPosition);
      };
      else if (s.modo === 'invalida') ok({ coords: { ...punto, latitude: 95 } } as GeolocationPosition);
      else if (s.modo === 'realSimulado') geo(ok, error, opciones);
      else error?.({ code: s.modo === 'negada' ? 1 : 2, message: String(punto.latitude) } as GeolocationPositionError);
    };
    const http = '/src/api/http.ts';
    const { HttpError } = await import(/* @vite-ignore */ http) as typeof import('../src/api/http');
    const consulta = api.queVisitar;
    api.queVisitar = (id, pedido, signal, adulto) => {
      const { ubicacion } = pedido;
      s.pedidos.push(!('ubicacion' in pedido) && !!pedido.ciudad ? 'ciudad' : !('ciudad' in pedido) && ubicacion?.lat === punto.latitude && ubicacion.lon === punto.longitude ? 'exacta' : 'otra');
      signal?.addEventListener('abort', () => { s.abortados++; });
      if (s.sinLugares && ubicacion) return Promise.reject(new HttpError(422, { error: 'que_visitar_sin_lugares_cerca' }));
      return consulta(id, pedido, signal, adulto);
    };
    const revisar = (v: string) => {
      if (v.includes('is_adult') || v.includes(String(punto.latitude)) || v.includes(String(punto.longitude))) s.filtracion = true;
    };
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) { revisar(k + v); set.call(this, k, v); };
    new MutationObserver(() => revisar(document.body.outerHTML)).observe(document.body,
      { subtree: true, childList: true, characterData: true, attributes: true });
    const fetchOriginal = window.fetch;
    window.fetch = (url, init) => { revisar(String(url) + JSON.stringify(init)); return fetchOriginal(url, init); };
  }, { plan, punto });
  await ir(p);
  await p.locator(fila).waitFor();
}
const filtraciones = new WeakSet<Page>();
test.beforeEach(({ page }) => {
  page.on('console', m => {
    if (Object.values(punto).some(n => m.text().includes(String(n)))) filtraciones.add(page);
  });
  page.on('pageerror', () => filtraciones.add(page));
});
async function limpio(p: Page) {
  expect(filtraciones.has(p)).toBe(false);
  expect(await p.evaluate(async punto => {
    const v = [document.documentElement.outerHTML, location.href, JSON.stringify(history.state),
      JSON.stringify(Object.entries(localStorage)), JSON.stringify(Object.entries(sessionStorage))].join('');
    return [v.includes('is_adult') || (window as unknown as Prueba).prueba.filtracion, Object.values(punto).some(n => v.includes(String(n))),
      (await indexedDB.databases()).length, (await caches.keys()).length];
  }, punto)).toEqual([false, false, 0, 0]);
  await expect(p.locator('body')).not.toContainText(/\b(IA|AI|Haiku|Anthropic)\b/i);
}
async function foto(p: Page, info: TestInfo, nombre: string) {
  await p.evaluate(() => document.fonts.ready.then(() => true));
  const medidas = await p.evaluate(() => {
    const selector = '.visita-fila,.visita-dia,.visita :is(a,button,input:not([type=radio]),.visita-opciones label),.hoja-de-decision :is(button,input,select)';
    const zonas = [...document.querySelectorAll(selector)].map(e => {
      const { width, height, x, right } = e.getBoundingClientRect();
      return { width, height, x, right, chip: e.matches('.visita-chip') };
    }).filter(e => e.width && e.height);
    return { ancho: innerWidth, alto: innerHeight, documento: document.documentElement.scrollWidth,
      minimo: Math.min(...zonas.map(e => Math.min(e.width, e.height))),
      chips: zonas.filter(z => z.chip).map(z => Math.min(z.width, z.height)),
      controles: zonas.length, fuera: zonas.filter(z => z.x < -1 || z.right > innerWidth + 1).length,
      desborde: [...document.querySelectorAll('.visita .scroll,.visita-fila,.iti-dia,.visita-lista,.hoja-de-decision,.visita .vj-card,.visita-mapas')]
        .filter(e => e.scrollWidth > e.clientWidth + 1).length };
  });
  await p.screenshot({ path: info.outputPath(nombre + '.png'), animations: 'disabled', scale: 'css' });
  writeFileSync(info.outputPath(nombre + '.json'), JSON.stringify(medidas));
  expect(medidas, nombre).toMatchObject({ documento: medidas.ancho, fuera: 0, desborde: 0 });
  expect(medidas.controles).toBeGreaterThan(0);
  expect(medidas.minimo).toBeGreaterThanOrEqual(44);
  expect(medidas.chips.every(n => n >= 48)).toBe(true);
  await limpio(p);
}

test('Privacidad al abrir, enviar, cancelar, fallar y recibir una posición tardía', async ({ page: p }) => {
  await iniciar(p, false, false);
  expect((await estado(p)).lecturas).toBe(0);
  await p.locator(fila).click();
  await expect(p.locator(actual)).toBeChecked();
  await expect(p.locator(armar)).toBeEnabled();
  await expect(p.locator('#visita-ciudad')).toHaveCount(0);
  await caso(p, 'lento');
  await p.locator(armar).click();
  await expect(p.locator('.loading')).toContainText('Armando tu recorrido');
  await expect(p.locator('.loading')).toHaveText('Armando tu recorrido…');
  await p.locator(armar).click();
  await expect(p.locator(actual)).toBeChecked();
  expect(await estado(p)).toMatchObject({ lecturas: 1, abortados: 1, pedidos: ['exacta'] });
  await limpio(p);
  await p.locator(volver).click();
  await modo(p, 'espera');
  await p.locator(fila).click();
  await expect(p.locator('.visita-ubicacion')).toContainText('Buscando');
  await p.locator(otraCiudad).check();
  await p.locator('#visita-ciudad').fill('Valladolid');
  await caso(p, '502');
  await p.locator(armar).click();
  await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!());
  await expect(p.locator('.visita-error')).toContainText('No pude armar el recorrido');
  expect((await estado(p)).pedidos).toEqual(['exacta', 'ciudad']);
  await limpio(p);
  await p.locator(volver).click();
  await modo(p, 'realSimulado');
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await expect(p.locator('#visita-ciudad')).toHaveCount(0);
  await caso(p, 'red');
  await p.locator(armar).click();
  await expect(p.locator('.visita-error')).toContainText('Sin conexión');
  expect((await estado(p)).pedidos).toEqual(['exacta', 'ciudad', 'exacta']);
  await limpio(p);
});

test('Edad estricta antes de ofrecer ubicación y antes de enviar', async ({ page: p }) => {
  await iniciar(p);
  for (const valor of [false, null, 'true', 1, undefined, 'error', 'pendiente', true]) {
    await edad(p, valor);
    await p.locator(fila).click();
    if (valor !== true) await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    await expect.poll(() => p.evaluate(pendiente => {
      const s = (window as unknown as Prueba).prueba;
      return pendiente ? !!s.completar : s.resuelto;
    }, valor === 'pendiente')).toBe(true);
    await expect(p.locator('.visita-ubicacion')).toHaveCount(valor === true ? 1 : 0);
    await expect(p.locator(actual)).toHaveCount(valor === true ? 1 : 0);
    expect((await estado(p)).lecturas).toBe(valor === true ? 1 : 0);
    await caso(p, 'no_disponible');
    await p.locator(armar).click();
    await p.locator('.visita-error').waitFor();
    expect((await estado(p)).pedidos.at(-1)).toBe(valor === true ? 'exacta' : 'ciudad');
    await limpio(p);
    await p.locator(volver).click();
  }
});

test('Ingreso normal con perfil adulto ofrece la ubicación y una sola lectura', async ({ page: p }) => {
  await iniciar(p);
  expect((await estado(p)).lecturas).toBe(0);
  await p.locator(fila).click();
  await expect(p.locator(actual)).toBeChecked();
  expect((await estado(p)).lecturas).toBe(1);
  expect(await p.evaluate(() => (window as unknown as Prueba).prueba.consultas)).toBe(1);
  await limpio(p);
});

test('Perfil pendiente al enviar y ciudad sin días próximos con lugar', async ({ page: p }) => {
  await iniciar(p);
  await p.clock.setFixedTime(new Date('2026-10-09T12:10:00Z'));
  await edad(p, 'pendiente');
  await p.locator(fila).click();
  await expect.poll(() => p.evaluate(() => !!(window as unknown as Prueba).prueba.completar)).toBe(true);
  await expect(p.locator('#visita-ayuda')).toContainText('Una ciudad o un barrio. No escribas direcciones ni datos personales.');
  await expect(p.locator(armar)).toBeDisabled();
  await expect(p.locator('.visita-ubicacion')).toHaveCount(0);
  await p.locator('#visita-ciudad').fill('Mérida');
  await p.locator(armar).click();
  await p.evaluate(() => (window as unknown as Prueba).prueba.completar!());
  await expect(p.locator(otra)).toBeVisible();
  await expect.poll(() => p.evaluate(() => (window as unknown as Prueba).prueba.resuelto)).toBe(true);
  expect(await estado(p)).toMatchObject({ lecturas: 0, pedidos: ['ciudad'] });
  await limpio(p);
});

for (const secuencia of ['A', 'B'] as const) {
  test(secuencia + ' · posición tardía descartada en el siguiente pedido', async ({ page: p }) => {
    await iniciar(p);
    await modo(p, 'espera');
    await p.locator(fila).click();
    await expect(p.locator('.visita-ubicacion')).toContainText('Buscando');
    await p.locator(otraCiudad).check();
    if (secuencia === 'A') await caso(p, '502');
    await p.locator(armar).click();
    await expect.poll(async () => (await estado(p)).pedidos).toEqual(['ciudad']);
    await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!());
    await modo(p, 'realSimulado');
    await caso(p, 'cinco');
    if (secuencia === 'A') await p.getByRole('button', { name: 'Reintentar' }).click();
    else await p.locator(otra).click();
    await expect.poll(async () => (await estado(p)).pedidos).toEqual(['ciudad', 'ciudad']);
    await expect(p.locator(otra)).toBeVisible();
    expect((await estado(p)).lecturas).toBe(1);
    await limpio(p);
  });
}

for (const secuencia of ['C', 'D'] as const) {
  test(secuencia + ' · Cambiar conserva la elección y descarta el punto anterior', async ({ page: p }) => {
    await iniciar(p);
    await p.locator(fila).click();
    await p.locator(actual).waitFor();
    await p.locator(armar).click();
    await p.locator('.iti-resumen button').click();
    await expect(p.locator(actual)).toBeChecked();
    if (secuencia === 'D') await p.locator(otraCiudad).check();
    expect((await estado(p)).lecturas).toBe(1);
    await p.locator(armar).click();
    await expect(p.locator(otra)).toBeVisible();
    expect(await estado(p)).toMatchObject(secuencia === 'C'
      ? { lecturas: 2, pedidos: ['exacta', 'exacta'] } : { lecturas: 1, pedidos: ['exacta', 'ciudad'] });
    await limpio(p);
  });
}

test('Cambiar búsqueda conserva la opción elegida', async ({ page: p }) => {
  await iniciar(p);
  await p.locator(fila).click();
  await caso(p, '502');
  for (const marcado of [true, false]) {
    await p.locator(actual).waitFor();
    if (!marcado) await p.locator(otraCiudad).check();
    await p.locator(armar).click();
    await p.getByRole('button', { name: 'Cambiar búsqueda' }).click();
    await expect(p.locator(actual)).toBeChecked({ checked: marcado });
  }
  expect(await estado(p)).toMatchObject({ lecturas: 1, pedidos: ['exacta', 'ciudad'] });
});

async function enviarPendiente(p: Page, demora: 'posicion' | 'perfil') {
  if (demora === 'posicion') await modo(p, 'espera');
  else await edad(p, 'pendiente');
  await p.locator(fila).click();
  if (demora === 'posicion') {
    await expect(p.locator('.visita-ubicacion')).toContainText(/Buscando|Finding|Looking/);
    await p.locator(otraCiudad).check();
  } else {
    await expect.poll(() => p.evaluate(() => !!(window as unknown as Prueba).prueba.completar)).toBe(true);
    await expect(p.locator('.visita-ubicacion')).toHaveCount(0);
  }
  await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
  await p.locator(armar).click();
  await expect.poll(async () => (await estado(p)).pedidos).toEqual(['ciudad']);
}

async function resolverPerfil(p: Page, respuesta: unknown) {
  await p.evaluate(v => (window as unknown as Prueba).prueba.completar!(v), respuesta);
  await expect.poll(() => p.evaluate(() => (window as unknown as Prueba).prueba.resuelto)).toBe(true);
  expect((await estado(p)).lecturas).toBe(0);
}

async function comprobarUbicacion(p: Page) {
  await expect(p.locator(actual)).toBeChecked();
  await expect(p.locator('.visita')).not.toContainText(/No pude saber dónde estás|I couldn’t find where you are/);
}

for (const [salida, variante] of [
  ['Cambiar', 'normal'], ['Cancelar', 'normal'], ['Cambiar búsqueda', 'normal'],
  ['Cancelar', 'sin respuesta'], ['Cambiar', 'segunda lectura lenta'],
] as const) {
  test('Posición pendiente y teclado · ' + salida + ' · ' + variante, async ({ page: p }) => {
    await iniciar(p);
    await caso(p, salida === 'Cancelar' ? 'lento' : salida === 'Cambiar búsqueda' ? '502' : 'cinco');
    await enviarPendiente(p, 'posicion');
    if (variante !== 'sin respuesta') await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!(true));
    const boton = p.getByRole('button', { name: salida, exact: true });
    await boton.focus();
    await p.keyboard.press('Enter');
    await expect(p.locator(otraCiudad)).toBeFocused();
    await expect(p.locator(otraCiudad)).toBeChecked();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    expect(await estado(p)).toMatchObject({ lecturas: 1, abortados: salida === 'Cancelar' ? 1 : 0 });
    await caso(p, 'cinco');
    if (variante !== 'segunda lectura lenta') await modo(p, 'realSimulado');
    await p.keyboard.press('ArrowUp');
    await expect(p.locator(actual)).toBeChecked();
    if (variante === 'segunda lectura lenta') {
      await expect(p.locator(armar)).toBeDisabled();
      expect(await estado(p)).toMatchObject({ lecturas: 2, pedidos: ['ciudad'] });
      await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!());
    }
    await p.locator(armar).click();
    await expect(p.locator(otra)).toBeVisible();
    expect(await estado(p)).toMatchObject({ lecturas: 2, pedidos: ['ciudad', 'exacta'] });
    await limpio(p);
  });
}

for (const [secuencia, respuesta] of [
  ['E', true], ['F', true], ['G menor', false], ['G desconocido', null], ['G error', 'error'], ['H', 'otra cuenta'],
] as const) {
  test(secuencia + ' · perfil tardío al volver o pedir otra sugerencia', async ({ page: p }) => {
    await iniciar(p);
    await enviarPendiente(p, 'perfil');
    await resolverPerfil(p, respuesta);
    if (secuencia === 'F') await p.locator(otra).click();
    else {
      await p.locator('.iti-resumen button').click();
      if (secuencia === 'E') await comprobarUbicacion(p);
      else {
        await expect(p.locator('#visita-ciudad')).toBeVisible();
        await expect(p.locator('.visita-ubicacion')).toHaveCount(0);
      }
      expect((await estado(p)).lecturas).toBe(0);
      await p.locator(armar).click();
    }
    await expect.poll(async () => (await estado(p)).pedidos).toHaveLength(2);
    await expect(p.locator(otra)).toBeVisible();
    expect(await estado(p)).toMatchObject(secuencia === 'E'
      ? { lecturas: 1, pedidos: ['ciudad', 'exacta'] } : { lecturas: 0, pedidos: ['ciudad', 'ciudad'] });
    await limpio(p);
  });
}

for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844], ['en', 320, 568]] as const) {
  for (const demora of ['posicion', 'perfil'] as const) {
    test('Demora de ' + demora + ' ' + idioma + ' ' + width, async ({ page: p }, info) => {
      await p.setViewportSize({ width, height });
      await iniciar(p, idioma === 'en');
      await enviarPendiente(p, demora);
      if (demora === 'posicion') await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!(true));
      else await resolverPerfil(p, true);
      await p.locator('.iti-resumen button').click();
      if (demora === 'perfil') await comprobarUbicacion(p);
      else await expect(p.locator(otraCiudad)).toBeChecked();
      await foto(p, info, idioma + '-' + width + '-' + (demora === 'posicion' ? '22-posicion' : '23-perfil'));
    });
  }
  test('Recorrido completo ' + idioma + ' ' + width, async ({ page: p }, info) => {
    test.setTimeout(90000);
    const en = idioma === 'en';
    const captura = (nombre: string) => foto(p, info, idioma + '-' + width + '-' + nombre);
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await expect(p.locator(fila)).toContainText(en ? 'Mexico' : 'México');
    await expect(p.locator('.iti-fila + .visita-fila')).toHaveCount(1);
    await p.locator(fila).evaluate(e => e.scrollIntoView({ block: 'center' }));
    await captura('01-viaje');
    await p.locator('.iti-fila').click();
    await expect(p.locator('.visita-dia')).toHaveCount(3);
    expect(await p.locator('.visita-acciones-dia').first().evaluate(fila => {
      const botones = [...fila.children].map(b => b.getBoundingClientRect());
      return botones.every((b, i) => b.width === fila.clientWidth && (!i || b.top >= botones[i - 1]!.bottom));
    })).toBe(true);
    await captura('02-itinerario');
    expect((await estado(p)).lecturas).toBe(0);
    await modo(p, 'espera');
    await p.locator('.visita-dia').last().click();
    await expect(p.locator(actual)).toBeChecked();
    const frase = en ? 'I use your location only to build this route. PayMe doesn’t store it.'
      : 'Uso tu ubicación sólo para armar este recorrido. PayMe no la guarda.';
    await expect(p.locator('.visita-ubicacion')).toContainText(frase);
    await expect(p.locator('.visita .title-card-cuadro svg')).toBeVisible();
    await captura('03-pidiendo');
    await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!());
    await expect(p.locator(actual)).toBeChecked();
    await expect(p.locator('.visita-ubicacion')).toContainText(frase);
    await expect(p.locator('#visita-ciudad')).toHaveCount(0);
    await captura('04-ubicacion');
    await p.locator(otraCiudad).check();
    await expect(p.locator(actual)).not.toBeChecked();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Valladolid');
    await expect(p.locator('.visita')).not.toContainText(frase);
    await captura('05-ciudad');
    await p.locator('.visita-temas button').first().click();
    await p.locator('.visita-temas button').nth(4).click();
    await p.locator('.visita .scroll').evaluate(e => e.scrollTop = e.scrollHeight);
    await captura('06-intereses');
    await caso(p, 'una');
    await p.locator(armar).click();
    await expect(p.locator('.visita-lista li')).toHaveCount(1);
    await expect(p.locator('.visita-lista button')).toHaveCount(0);
    await expect(p.locator('.visita-resultado h2')).toBeFocused();
    await expect(p.locator('.visita-tiempo')).toContainText(en ? '45-min visit' : 'Visita de 45 min');
    await captura('07-una');
    await caso(p, 'cupo');
    await p.locator(otra).click();
    await expect(p.locator('.visita [role=alert]')).toBeFocused();
    await expect(p.locator(otra)).toHaveAttribute('aria-disabled', 'true');
    await expect(p.locator(otra + ' svg')).toHaveCount(1);
    await expect(p.locator(otra)).toHaveCSS('color', 'rgb(81, 97, 122)');
    await p.locator('.visita .scroll').evaluate(e => e.scrollTop = e.scrollHeight);
    await captura('20-desactivada');
    expect((await estado(p)).pedidos).toEqual(['ciudad', 'ciudad']);
    await p.locator(volver).click();
    await modo(p, 'realSimulado');
    await p.locator('.visita-dia').last().click();
    await p.locator(actual).waitFor();
    await caso(p, 'lento');
    await p.locator(armar).click();
    await p.locator('.visita [role=status]').waitFor();
    await captura('08-carga');
    await p.locator(armar).click();
    await expect(p.locator(actual)).toBeChecked();
    await caso(p, '504');
    await p.locator(armar).click();
    await p.locator('.visita-error').waitFor();
    await p.locator('.iti-resumen button').click();
    await expect(p.locator(actual)).toBeChecked();
    await captura('21-cambiar');
    await p.locator(volver).click();
    await p.locator('.visita-dia').last().click();
    await p.locator(actual).waitFor();
    await caso(p, 'cinco');
    await p.locator(armar).click();
    await expect(p.locator('.visita-lista li')).toHaveCount(5);
    expect((await estado(p)).pedidos).toEqual(['ciudad', 'ciudad', 'exacta', 'exacta', 'exacta']);
    await expect(p.locator('.iti-resumen')).toContainText(en ? 'Near you' : 'Cerca de ti');
    await expect(p.locator('.iti-resumen strong')).toHaveText('Valladolid');
    await captura('09-cinco');
    await expect(p.locator('.visita-mapas a')).toHaveCount(1);
    await p.locator('.visita .scroll').evaluate(e => e.scrollTop = e.scrollHeight);
    await captura('10-acciones');
    await alta(p, 'mitad');
    await p.locator('.visita-agregar').click();
    const modal = p.getByRole('dialog');
    await expect(modal.locator('select')).toHaveValue('2026-10-07');
    await captura('11-hoja');
    await modal.locator('.btn-navy').click();
    await expect(modal).toContainText(en ? 'I added 2 of 5' : 'Agregué 2 de 5');
    await captura('12-parcial');
    await modal.locator('.btn-navy').click();
    await expect(p.locator('.visita-listo')).toContainText(en ? 'Added to' : 'Agregado al');
    await p.locator('.visita .scroll').evaluate(e => e.scrollTop = e.scrollHeight);
    await expect(p.locator('.visita-listo .btn')).toBeFocused();
    await captura('13-agregado');
    await p.locator('.visita-listo .btn').click();
    const finales = p.locator('.iti-dia').last().locator('.iti-item .vjc-nombre:not(.iti-hora)');
    await expect(finales).toHaveText(['Cenote Ik Kil', 'Parque Francisco Cantón Rosado', 'Calzada de los Frailes',
      'Convento de San Bernardino de Siena', 'Cenote de la plaza', 'Mercado municipal']);
    await limpio(p);
    await p.locator(volver).click();
    await modo(p, 'negada');
    await p.locator(fila).click();
    await expect(p.locator('.visita-ubicacion')).toContainText(en ? 'I don’t have' : 'No tengo');
    await expect(p.locator('.visita-ubicacion')).toContainText(en ? 'To use your location, allow it in your browser.' : 'Para usar tu ubicación, permítela en tu navegador.');
    await expect(p.locator('.visita-ubicacion button')).toHaveCount(0);
    await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    await captura('14-negada');
    await caso(p, 'largas');
    await p.locator(armar).click();
    await expect(p.locator('.visita-mapas a').first()).toContainText(en ? '1 of' : '1 de');
    expect((await estado(p)).pedidos.at(-1)).toBe('ciudad');
    await captura('15-partido');
    await p.locator(volver).click();
    await modo(p, 'sin-senal');
    await p.locator(fila).click();
    await expect(p.locator(otraCiudad)).toBeChecked();
    await captura('16-sin-senal');
    await modo(p, 'invalida');
    await p.locator(actual).click();
    await expect(p.locator(otraCiudad)).toBeChecked();
    await caso(p, '504');
    await p.locator(armar).click();
    await expect(p.locator('.visita-error')).toContainText(en ? 'It took too long' : 'Tardó demasiado');
    expect((await estado(p)).pedidos.at(-1)).toBe('ciudad');
    await expect(p.locator('.visita-error strong')).toHaveText(en ? 'I couldn’t build the route' : 'No pude armar el recorrido');
    await expect(p.locator('.visita-error')).toBeFocused();
    await captura('17-504');
    await p.locator(volver).click();
    await edad(p, false);
    await p.locator(fila).click();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    await expect(p.locator('.visita-ubicacion')).toHaveCount(0);
    await captura('18-menor');
    for (const [error, es, ingles] of [
      ['502', 'No pude armar el recorrido', 'I couldn’t build the route'],
      ['no_disponible', 'No puedo armar recorridos por ahora', 'I can’t build routes right now'],
      ['404', 'No pude abrir este viaje', 'I couldn’t open this trip'],
      ['cupo', 'Llegaste al límite de hoy', 'You’ve reached today’s limit'],
    ] as const) {
      await caso(p, error);
      await p.locator(armar).click();
      await expect(p.locator('.visita-error')).toContainText(en ? ingles : es);
      if (error === 'cupo' || error === 'no_disponible') {
        await expect(p.locator('.visita-error a')).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Canc%C3%BAn');
      }
      await expect(p.locator('.visita-error')).toBeFocused();
      await captura('19-' + error);
      await p.locator('.iti-resumen button').click();
    }
  });
}

test('Quitar, otra sugerencia, cupo agotado y enlace sin ubicación', async ({ page: p }) => {
  await iniciar(p);
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await p.locator(armar).click();
  await expect(p.locator(otra)).toContainText('Quedan 4 hoy');
  await p.locator('.visita-lista button').first().click();
  await expect(p.locator('.visita-lista li')).toHaveCount(4);
  const href = await p.locator('.visita-mapas a').getAttribute('href');
  expect(new URL(href!).searchParams.get('origin')).toBe('Calzada de los Frailes, Valladolid');
  await limpio(p);
  await caso(p, 'cupo');
  await p.locator(otra).click();
  await expect(p.locator('.visita [role=alert]')).toContainText('Este recorrido sigue disponible.');
  await expect(p.locator(otra)).toBeDisabled();
  await expect(p.locator('.visita-lista li')).toHaveCount(4);
  await expect(p.locator('.visita .scroll')).toContainText('Ciudad de México');
  expect(await estado(p)).toMatchObject({ lecturas: 2, pedidos: ['exacta', 'exacta'] });
  await limpio(p);
});

test('El quinto recorrido agota el saldo sin otro pedido', async ({ page: p }) => {
  await iniciar(p);
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await p.locator(armar).click();
  for (let n = 4; n; n--) {
    await expect(p.locator(otra)).toContainText(n === 1 ? 'Queda 1 hoy' : 'Quedan ' + n + ' hoy');
    await p.locator(otra).click();
  }
  await expect(p.locator(otra)).toBeDisabled();
  expect((await estado(p)).lecturas).toBe(5);
});

test('Viaje cerrado sin entradas y esperando pagos sin alta', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, 3);
  await p.locator('.iti-fila').waitFor();
  await expect(p.locator(fila)).toHaveCount(0);
  await p.locator('.iti-fila').click();
  await p.locator('.iti-dia').first().waitFor();
  await expect(p.locator('.visita-dia')).toHaveCount(0);
  await p.locator(volver).click();
  await ir(p, 2);
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await p.locator(armar).click();
  await expect(p.locator('.visita')).toContainText('Este viaje ya no admite cambios');
  await expect(p.locator('.visita-agregar')).toHaveCount(0);
});

test('Alta sin permiso, viaje cerrado o itinerario lleno', async ({ page: p }) => {
  await iniciar(p);
  for (const [codigo, mensaje] of [['403', 'No tienes permiso'], ['cerrado', 'Este viaje ya no admite'], ['lleno', '300 actividades']] as const) {
    await alta(p, codigo);
    await p.locator(fila).click();
    await p.locator(actual).waitFor();
    await p.locator(armar).click();
    await p.locator('.visita-agregar').click();
    await p.getByRole('dialog').locator('.btn-navy').click();
    await expect(p.locator('.visita')).toContainText(mensaje);
    await expect(p.locator('.visita [role=status]').filter({ hasText: mensaje })).toBeFocused();
    await expect(p.locator('.visita-agregar')).toHaveCount(0);
    await p.locator(volver).click();
  }
});

for (const motivo of ['400', 'negada', 'sin-senal', 'invalida'] as const) {
  test('C403B vuelve la ciudad tras ' + motivo, async ({ page: p }) => {
    await iniciar(p);
    if (motivo !== '400') await modo(p, motivo);
    await p.locator(fila).click();
    if (motivo === '400') {
      await caso(p, '400');
      await p.locator(actual).waitFor();
      await p.locator(armar).click();
    }
    await expect(p.locator('.visita-ubicacion')).toContainText('Escribe la ciudad.');
    await expect(p.locator(otraCiudad)).toBeChecked();
    await expect(p.locator(actual)).toBeEnabled();
    await expect(p.locator('.visita')).not.toContainText('PayMe no la guarda.');
    await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    await caso(p, 'una');
    await p.locator(armar).click();
    await expect(p.locator('.iti-resumen strong')).toHaveText('Cancún');
    expect((await estado(p)).pedidos).toEqual(motivo === '400' ? ['exacta', 'ciudad'] : ['ciudad']);
    await limpio(p);
  });
}

test('C403B ciudad señuelo sólo en el POST confirmado, texto literal y enlaces codificados', async ({ page: p }) => {
  await iniciar(p);
  const ciudad = 'Luzmar <b>Sur</b> & "Sol"';
  await p.evaluate(async ciudad => {
    const ruta = '/src/api/index.ts', real = '/src/api/viajesItinerario.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { itinerarioReal } = await import(/* @vite-ignore */ real) as typeof import('../src/api/viajesItinerario');
    const consulta = api.queVisitar;
    api.queVisitar = async (...args) => ({ ...await consulta(...args), ciudad });
    const agregar = api.agregarActividad;
    const original = window.fetch;
    window.fetch = async (url, init) => {
      if (String(url).endsWith('/itinerario') && init?.method === 'POST') {
        const cuerpo = JSON.parse(String(init.body));
        const s = (window as unknown as Prueba).prueba;
        s.pedidos.push(cuerpo.lugar);
        const item = await agregar(String(url).split('/').at(-2)!, cuerpo);
        return Response.json({ item }, { status: 201 });
      }
      return original(url, init);
    };
    api.agregarActividad = itinerarioReal.agregarActividad;
  }, ciudad);
  const sinRastro = async () => {
    await limpio(p);
    expect(await p.evaluate(async ciudad => {
      const datos = [localStorage, sessionStorage].map(s => JSON.stringify(Object.entries(s)));
      // Un perfil limpio no admite siquiera una base o caché nueva, tenga el nombre que tenga.
      return datos.some(d => d.includes('Luzmar') || d.includes(ciudad)) ||
        (await indexedDB.databases()).length > 0 || (await caches.keys()).length > 0;
    }, ciudad)).toBe(false);
  };
  await caso(p, 'una');
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await p.locator(armar).click();
  const titulo = p.locator('.iti-resumen strong');
  await expect(titulo).toHaveText(ciudad);
  await expect(titulo.locator('*')).toHaveCount(0);
  const lugar = 'Parque Francisco Cantón Rosado, ' + ciudad;
  for (const selector of ['.visita-lista a', '.visita-mapas a']) {
    const href = await p.locator(selector).getAttribute('href');
    expect(href).toContain(encodeURIComponent(lugar));
  }
  await sinRastro();
  await p.locator('.visita-agregar').click();
  expect((await estado(p)).pedidos).toEqual(['exacta']);
  await p.getByRole('dialog').locator('.btn-navy').click();
  await expect(p.locator('.visita-listo')).toBeVisible();
  expect((await estado(p)).pedidos).toEqual(['exacta', lugar]);
  await sinRastro();
});

for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844]] as const) {
  test('C403B día con lugares ' + idioma + ' ' + width, async ({ page: p }, info) => {
    await p.setViewportSize({ width, height });
    await iniciar(p, idioma === 'en');
    await p.evaluate(async () => {
      const ruta = '/src/api/mock/viajes.ts';
      const { viajeDelPlan, VIAJES_SEMILLA } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/viajes');
      const v = viajeDelPlan(VIAJES_SEMILLA.cancun);
      v.itinerario = ['Musée des Confluences', 'Place Bellecour'].map((titulo, i) => ({
        ...v.itinerario![i]!, titulo, lugar: titulo + ', Lyon', fecha: '2026-10-05', hora: i ? '12:30' : '09:00',
      }));
    });
    await p.locator('.iti-fila').click();
    await expect(p.locator('.iti-dia time')).toHaveText(/ · Lyon$/);
    const dia = p.locator('.iti-dia');
    await expect(dia.getByRole('img', { name: idioma === 'en' ? 'Activity' : 'Actividad', exact: true })).toHaveCount(2);
    await expect(dia.locator('.vjc-quien .vjc-nombre')).toHaveText(['Musée des Confluences', 'Place Bellecour']);
    await expect(dia.locator('.vjc-arroba')).toHaveCount(0);
    await foto(p, info, idioma + '-' + width + '-dia');
    await p.locator('.visita-dia').click();
    await p.locator(otraCiudad).check();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Lyon');
  });
}

for (const motivo of ['negada', 'sin-senal'] as const) {
  test('C403B al pedir otra sugerencia sin posición · ' + motivo, async ({ page: p }) => {
    await iniciar(p);
    await p.locator(fila).click();
    await p.locator(actual).waitFor();
    await p.locator(armar).click();
    await expect(p.locator('.iti-resumen strong')).toHaveText('Valladolid');
    await modo(p, motivo);
    await p.locator(otra).click();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
    await expect(p.locator('.visita-ubicacion')).toContainText('Escribe la ciudad.');
    expect((await estado(p)).pedidos).toEqual(['exacta']);
  });
}

test('C403B sin ciudad del día y con ubicación lista se puede enviar', async ({ page: p }) => {
  await iniciar(p, false, false);
  await p.locator(fila).click();
  await p.locator(actual).waitFor();
  await expect(p.locator('#visita-ciudad')).toHaveCount(0);
  await expect(p.locator(armar)).toBeEnabled();
  await caso(p, 'no_disponible');
  await p.locator(armar).click();
  await expect(p.locator('.visita-error a')).toHaveAttribute('href', 'https://www.google.com/maps/');
  expect((await estado(p)).pedidos).toEqual(['exacta']);
});

test('C405 recupera la ubicación tras perder señal y descarta el punto al quitar la selección', async ({ page: p }) => {
  await iniciar(p);
  await modo(p, 'sin-senal');
  await p.locator(fila).click();
  await expect(p.locator(otraCiudad)).toBeChecked();
  await modo(p, 'realSimulado');
  await p.locator(actual).check();
  await expect(p.locator(actual)).toBeChecked();
  await p.locator(otraCiudad).check();
  await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
  await p.locator(actual).check();
  await expect.poll(async () => (await estado(p)).lecturas).toBe(3);
  await expect(p.locator(actual)).toBeChecked();
  await caso(p, 'no_disponible');
  await p.locator(armar).click();
  await expect(p.locator('.visita-error a')).toHaveAttribute('href', 'https://www.google.com/maps/');
  await expect(p.locator('.iti-resumen strong')).toBeEmpty();
  await expect(p.locator('.visita')).not.toContainText('Cancún');
  expect((await estado(p)).pedidos).toEqual(['exacta']);
  await limpio(p);
});

test('C405 el mismo 400 con ciudad conserva la búsqueda y no culpa a la ubicación', async ({ page: p }) => {
  await iniciar(p);
  await caso(p, '400');
  await p.locator(fila).click();
  await p.locator(otraCiudad).check();
  await expect(p.locator('#visita-ciudad')).toHaveValue('Cancún');
  await p.locator(armar).click();
  await expect(p.locator('.visita-error')).toContainText('No pude armar el recorrido');
  await expect(p.locator('.iti-resumen strong')).toHaveText('Cancún');
  await expect(p.locator('.visita-ubicacion')).toHaveCount(0);
  expect((await estado(p)).pedidos).toEqual(['ciudad']);
  await limpio(p);
});

test('C405 al enviar por ciudad el plan tardío no cambia el lugar elegido', async ({ page: p }) => {
  await iniciar(p);
  await edad(p, false);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const original = api.getItinerario;
    api.getItinerario = async (...args) => {
      await new Promise<void>(ok => { (window as unknown as Prueba).prueba.resolver = () => ok(); });
      return original(...args);
    };
  });
  await p.locator(fila).click();
  await p.locator('#visita-ciudad').fill('Mérida');
  await p.locator(armar).click();
  await expect.poll(async () => (await estado(p)).pedidos).toEqual(['ciudad']);
  await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!());
  await expect(p.locator(otra)).toBeVisible();
  await expect(p.locator('.iti-resumen strong')).toHaveText('Mérida');
  await p.locator('.iti-resumen button').click();
  await expect(p.locator('#visita-ciudad')).toHaveValue('Mérida');
  await limpio(p);
});

for (const en of [false, true]) {
  test('C411 · teclado, texto y posición tardía · ' + (en ? 'EN' : 'ES'), async ({ page: p }) => {
    await iniciar(p, en);
    await modo(p, 'espera');
    await p.locator(fila).click();
    const grupo = p.getByRole('radiogroup', { name: en ? 'Where?' : '¿Dónde?', exact: true });
    const aqui = grupo.getByRole('radio', { name: en ? 'My location' : 'Mi ubicación' });
    const manual = grupo.getByRole('radio', { name: en ? 'Another area' : 'Otra zona' });
    const campo = p.locator('#visita-ciudad');
    await expect(grupo.getByRole('radio')).toHaveCount(2);
    await expect(aqui).toBeChecked();
    await expect(manual).toBeVisible();
    await expect(p.locator(armar)).toBeDisabled();
    await aqui.press('ArrowDown');
    await expect(manual).toBeFocused();
    await expect(campo).toHaveValue('Cancún');
    await campo.fill('Mérida');
    await p.evaluate(() => (window as unknown as Prueba).prueba.resolver!(true));
    await expect(manual).toBeChecked();
    await expect(campo).toHaveValue('Mérida');
    await modo(p, 'realSimulado');
    await manual.press('ArrowUp');
    await expect(aqui).toBeChecked();
    await expect(campo).toHaveCount(0);
    await expect(p.locator(armar)).toBeEnabled();
    await aqui.press('ArrowDown');
    await expect(campo).toHaveValue('Mérida');
    await p.locator(armar).click();
    await expect(p.locator('.iti-resumen strong')).toHaveText('Mérida');
    expect(await estado(p)).toMatchObject({ lecturas: 2, pedidos: ['ciudad'] });
    await p.locator('.iti-resumen button').click();
    await aqui.check();
    await p.locator(armar).click();
    await expect(p.locator(otra)).toBeVisible();
    expect(await estado(p)).toMatchObject({ lecturas: 3, pedidos: ['ciudad', 'exacta'] });
    await limpio(p);
  });

  test('C411 · 320 px con letra al doble · ' + (en ? 'EN' : 'ES'), async ({ page: p }, info) => {
    await p.setViewportSize({ width: 320, height: 640 });
    await iniciar(p, en);
    await modo(p, 'espera');
    await p.locator(fila).click();
    await expect(p.locator(actual)).toBeChecked();
    for (const opcion of ['actual', 'ciudad', 'negada']) {
      if (opcion === 'ciudad') await p.locator(otraCiudad).check();
      if (opcion === 'negada') {
        await modo(p, 'negada');
        await p.locator(actual).click();
        await expect(p.locator(otraCiudad)).toBeChecked();
      }
      const tarjeta = p.locator('.visita .vj-card').first();
      const recortes = await tarjeta.evaluate(el => {
        const textos = [...el.querySelectorAll<HTMLElement>('label, h2, p, input[type="text"], #visita-ciudad')];
        textos.forEach(t => t.style.removeProperty('font-size'));
        const tamanos = textos.map(t => parseFloat(getComputedStyle(t).fontSize));
        textos.forEach((t, i) => t.style.fontSize = 2 * tamanos[i]! + 'px');
        return textos.filter(t => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1).map(t => t.tagName);
      });
      expect(recortes).toEqual([]);
      await foto(p, info, (en ? 'en' : 'es') + '-320-doble-' + opcion);
    }
  });
}

for (const idioma of ['es', 'en'] as const) for (const width of [320, 390]) {
  test('C411 · fuentes del recorrido · ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const externos: string[] = [];
    await p.route(/^https?:\/\/(?:[^/]+\.)?(?:geoapify\.com|openstreetmap\.org)\//, route => {
      externos.push(new URL(route.request().url()).hostname);
      return route.abort();
    });
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await iniciar(p, idioma === 'en');
    await p.locator(fila).click();
    await expect(p.locator(actual)).toBeChecked();
    const pie = p.locator('.visita-fuentes');
    const credito = idioma === 'es' ? '© colaboradores de OpenStreetMap' : '© OpenStreetMap contributors';
    const geo = pie.getByRole('link', { name: 'Geoapify', exact: true });
    const osm = pie.getByRole('link', { name: credito, exact: true });
    for (const origen of ['actual', 'ciudad', 'otra vez']) {
      if (origen !== 'actual') {
        await p.locator('.iti-resumen button').click();
        await p.locator(origen === 'ciudad' ? otraCiudad : actual).check();
      }
      await p.locator(armar).click();
      await expect(p.locator(otra)).toBeVisible();
      if (origen === 'ciudad') {
        await expect(pie).toHaveCount(0);
        await expect(p.locator('.visita')).not.toContainText(/Geoapify|OpenStreetMap/);
        continue;
      }
      await expect(pie).toHaveText('Powered by Geoapify · ' + credito);
      await expect(geo).toHaveAttribute('href', 'https://www.geoapify.com/');
      await expect(osm).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
      await expect(pie.getByRole('link')).toHaveCount(2);
      await p.locator(otra).focus();
      for (const link of [geo, osm]) {
        await p.keyboard.press('Tab');
        await expect(link).toBeFocused();
        await expect(link).toBeInViewport();
        await expect(link).toHaveCSS('outline-style', 'solid');
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
      const contraste = await pie.evaluate(el => {
        function luminancia(color: string) {
          const [r, g, b] = color.match(/\d+/g)!.map(n => {
            const c = Number(n) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        }
        const fondo = luminancia(getComputedStyle(el).backgroundColor);
        return [el, ...el.querySelectorAll('a')].map(e => {
          const texto = luminancia(getComputedStyle(e).color);
          return (Math.max(fondo, texto) + 0.05) / (Math.min(fondo, texto) + 0.05);
        });
      });
      expect(Math.min(...contraste)).toBeGreaterThanOrEqual(4.5);
      if (origen === 'actual') {
        await pie.scrollIntoViewIfNeeded();
        await foto(p, info, idioma + '-' + width + '-fuentes');
      }
    }
    expect((await estado(p)).pedidos).toEqual(['exacta', 'ciudad', 'exacta']);
    expect(externos).toEqual([]);
  });
}

for (const en of [false, true]) {
  test('C411 · 422 sin lugares conserva el formulario · ' + (en ? 'EN' : 'ES'), async ({ page: p }, info) => {
    await p.setViewportSize({ width: 320, height: 568 });
    await iniciar(p, en);
    await p.locator(fila).click();
    await p.locator(otraCiudad).check();
    await p.locator('#visita-ciudad').fill('Mérida');
    await p.locator(actual).check();
    const elegidos = [en ? 'Morning' : 'Mañana', en ? 'Car' : 'Auto', en ? 'Museums' : 'Museos'];
    const chip = (name: string) => p.getByRole('button', { name, exact: true });
    for (const nombre of elegidos) await chip(nombre).click();
    await p.evaluate(() => { (window as unknown as Prueba).prueba.sinLugares = true; });
    await p.locator(armar).click();
    const aviso = p.locator('.visita-error');
    await expect(aviso).toBeFocused();
    await expect(aviso.locator('strong')).toHaveText(en ? "We didn't find places nearby" : 'No encontramos lugares cerca');
    await expect(aviso.locator('p')).toHaveText(en
      ? 'Change area or transport.'
      : 'Cambia de zona o de transporte.');
    await expect(p.locator('.visita-fuentes')).toHaveCount(0);
    await expect(aviso.getByRole('button')).toHaveCount(1);
    await expect(p.getByRole('button', { name: /Reintentar|Retry|Try again/ })).toHaveCount(0);
    await foto(p, info, (en ? 'en' : 'es') + '-320-422');
    await chip(en ? 'Change search' : 'Cambiar búsqueda').press('Enter');
    await expect(p.locator(actual)).toBeFocused();
    await expect(p.locator(actual)).toBeChecked();
    for (const nombre of elegidos) await expect(chip(nombre)).toHaveAttribute('aria-pressed', 'true');
    expect((await estado(p)).pedidos).toEqual(['exacta']);
    await p.locator(otraCiudad).check();
    await expect(p.locator('#visita-ciudad')).toHaveValue('Mérida');
    await p.locator(armar).click();
    await expect(p.locator(otra)).toBeVisible();
    await expect(p.locator('.iti-resumen strong')).toHaveText('Mérida');
    expect((await estado(p)).pedidos).toEqual(['exacta', 'ciudad']);
    await limpio(p);
  });
}

for (const idioma of ['es', 'en'] as const) for (const width of [320, 390]) {
  test('C418 · medios, paradas y letra grande · ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const en = idioma === 'en';
    const externos: string[] = [];
    await p.route(/^https?:\/\//, route => {
      const host = new URL(route.request().url()).hostname;
      if (host === 'localhost' || host === '127.0.0.1') return route.continue();
      externos.push(host);
      return route.abort();
    });
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await iniciar(p, en);
    await p.evaluate(async () => {
      const ruta = '/src/api/index.ts', contrato = '/src/api/viajesQueVisitar.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { decodeRecorrido } = await import(/* @vite-ignore */ contrato) as typeof import('../src/api/viajesQueVisitar');
      const consultar = api.queVisitar;
      api.queVisitar = async (id, pedido, signal, adulto) => {
        if (pedido.traslados !== true) throw new Error('Falta pedir los traslados');
        const r = await consultar(id, pedido, signal, adulto);
        const andando = pedido.como === 'a_pie';
        return decodeRecorrido({
          ...r, paradas: r.paradas.map((p, i) => ({ ...p, ciudad: i === 1 ? 'Norte' : null })),
          traslados: pedido.como === 'transporte' ? null : [
            [0, andando ? 12 : 6, 13, 14, 15], [21, 0, 8, 24, 25], [31, 32, 0, 10, 35],
            [41, 42, 43, 0, 15], [51, 52, 53, 54, 0],
          ],
        }, true, pedido.como);
      };
    });
    await p.locator(fila).click();
    await expect(p.locator(actual)).toBeChecked();
    const pie = p.locator('.visita-mapas a');
    const tramos = p.locator('.visita-tramo');
    const lista = p.locator('.visita-lista').getByRole('listitem');
    for (const [i, medio] of ['walking', 'transit', 'driving'].entries()) {
      if (i) await p.locator('.iti-resumen button').click();
      await p.locator('.visita-modos button').nth(i).click();
      await p.locator(armar).click();
      await expect(lista).toHaveCount(5);
      const transporte = medio === 'transit';
      const andando = medio === 'walking';
      const duracion = p.locator('.visita-duracion');
      const tiempos = p.locator('.visita-traslado');
      await expect(tiempos).toHaveCount(transporte ? 0 : 4);
      if (transporte) {
        await expect(duracion.locator('p')).toHaveCount(0);
        await expect(duracion.locator('h2')).toHaveText(en ? '5 stops · about 5 h of visiting' : '5 paradas · unas 5 h de visita');
      } else {
        const min = andando ? 45 : 39;
        await expect(duracion.locator('h2')).toHaveText(en ? '5 stops · about 6 h in total' : '5 paradas · unas 6 h en total');
        const modo = andando ? en ? 'on foot' : 'a pie' : en ? 'by car' : 'en auto';
        const primero = (andando ? '12 min ' : '6 min ') + modo;
        await expect(duracion.locator('p')).toHaveText((en ? '5 h visiting + ' : '5 h de visita + ') + min + ' min ' + modo);
        await expect(tiempos.first()).toHaveText('↓' + primero);
        await expect(tiempos.first()).toHaveAccessibleName(primero + (en ? ' to ' : ' hasta ') + 'Calzada de los Frailes');
      }
      await expect(p.locator('.visita-separador')).toHaveCount(4);
      await expect(p.locator('.visita-lista > li:not(.visita-separador) + .visita-separador + li')).toHaveCount(4);
      await expect(pie).toHaveCount(transporte ? 0 : 1);
      await expect(tramos).toHaveCount(transporte ? 4 : 0);
      const enlaces = transporte ? tramos : pie;
      const lugares = ['Parque Francisco Cantón Rosado, Valladolid', 'Calzada de los Frailes, Norte',
        'Convento de San Bernardino de Siena, Valladolid', 'Cenote de la plaza, Valladolid', 'Mercado municipal, Valladolid'];
      for (const [j, link] of (await enlaces.all()).entries()) {
        const params = new URL((await link.getAttribute('href'))!).searchParams;
        expect(params.get('travelmode')).toBe(medio);
        expect(params.get('origin')).toBe(lugares[j]);
        expect(params.get('destination')).toBe(lugares[transporte ? j + 1 : 4]);
        expect(params.get('waypoints')).toBe(transporte ? null : lugares.slice(1, 4).join('|'));
        if (transporte) await expect(link).toContainText(en ? 'Get directions' : 'Cómo llegar');
      }
      const nombre = 'c418-' + idioma + '-' + width + '-' + medio;
      const tramo = (transporte ? tramos : tiempos).first();
      await duracion.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await foto(p, info, nombre);
      await tramo.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await foto(p, info, nombre + '-tramo');
      const recortes = await p.locator('.visita').evaluate(el => {
        const textos = [...el.querySelectorAll<HTMLElement>('.visita-duracion > *, .visita-lista :is(a, p, .visita-tiempo, .visita-traslado), .visita-mapas a')];
        const tamanos = textos.map(t => parseFloat(getComputedStyle(t).fontSize));
        textos.forEach((t, i) => t.style.fontSize = 2 * tamanos[i]! + 'px');
        return textos.filter(t => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1).map(t => t.tagName);
      });
      expect(recortes).toEqual([]);
      await duracion.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await foto(p, info, nombre + '-inicio-doble');
      await duracion.evaluate(el => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await foto(p, info, nombre + '-nota-doble');
      await tramo.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await foto(p, info, nombre + '-doble');
      if (!transporte) {
        for (const indice of [1, 1]) await lista.nth(indice).getByRole('button').click();
        await expect(tiempos).toHaveCount(2);
        await expect(tiempos.first()).toContainText('14 min');
        await expect(tiempos.first()).toHaveAccessibleName(/Cenote de la plaza$/);
        await expect(duracion.locator('p')).toContainText(en ? '3 h visiting + 29 min' : '3 h de visita + 29 min');
      } else {
        for (const indice of [1, 1, 2]) await lista.nth(indice).getByRole('button').click();
        await expect(lista).toHaveCount(2);
        await expect(tramos).toHaveCount(0);
        const ruta = new URL((await pie.getAttribute('href'))!).searchParams;
        expect(ruta.get('origin')).toBe('Parque Francisco Cantón Rosado, Valladolid');
        expect(ruta.get('destination')).toBe('Cenote de la plaza, Valladolid');
        expect(ruta.get('travelmode')).toBe('transit');
        await lista.first().getByRole('button').click();
        await expect(lista).toHaveCount(1);
        await expect(pie).toHaveAttribute('href', /destination=Cenote.*&travelmode=transit$/);
      }
    }
    await limpio(p);
    expect(externos).toEqual([]);
  });
}
