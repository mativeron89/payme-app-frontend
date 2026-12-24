import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { ingresar } from './_app';
import { libro } from './fixtures/plan-del-viaje';

const viaje = '/viaje/d1000000-0000-4000-8000-000000000001';
const fila = (p: Page) => p.locator('.iti-fila');
const pie = (p: Page) => p.locator('.iti-paso .vj-pie button');
const atras = (p: Page) => p.locator('.hdr-back').click();
const configurar = (p: Page) => p.locator('.vjv-titulo-engranaje').click();
const columnas = (p: Page) => p.locator('.iti-columna select');
const agregar = (p: Page) => p.locator('.iti-paso .vj-pie .btn-navy');
type Cuenta = { subidas: number; canceladas: number; hojas: (number | null)[]; modos: string[]; previas: (string | null)[] };
type Ventana = Window & { conteo: Cuenta };
const conteo = (p: Page) => p.evaluate(() => (window as unknown as Ventana).conteo);
async function ir(p: Page, ruta: string) {
  await p.evaluate(u => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')); }, ruta);
}
async function iniciar(p: Page, en = false) {
  await p.addInitScript(() => {
    localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    localStorage.setItem('payme.app.mock.viajes.fecha.v1', '2026-10-05T05:10');
  });
  await p.clock.setFixedTime(new Date('2026-10-05T12:10:00Z'));
  await ingresar(p);
  if (en) {
    await p.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
    await p.reload();
    await p.locator('.app .screen').first().waitFor();
  }
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const c: Cuenta = { subidas: 0, hojas: [], canceladas: 0, modos: [], previas: [] };
    (window as unknown as Ventana).conteo = c;
    const { subirPlanilla, confirmarItinerario, cancelarImportacion, previsualizarItinerario } = api;
    api.subirPlanilla = (...args) => { c.subidas++; c.hojas.push(args[1] ?? null); return subirPlanilla(...args); };
    api.confirmarItinerario = (...args) => { c.modos.push(args[2].modo); return confirmarItinerario(...args); };
    api.cancelarImportacion = (...args) => { c.canceladas++; return cancelarImportacion(...args); };
    api.previsualizarItinerario = (...args) => { c.previas.push(args[1].moneda ?? null); return previsualizarItinerario(...args); };
  });
}
async function limpio(p: Page, info: TestInfo, etapa: string) {
  const datos = await p.evaluate(() => [localStorage, sessionStorage].map(s => {
    const patron = /celda-sintetica-77|Ejemplo descartado|Referencia privada|"fin de semana"|tipo_propuesto|nombre_sugerido|filas_con_dudas|resoluciones|\.xlsx|\.csv/i;
    return { claves: s.length, coincidencias: Object.entries(s).filter(([k, v]) => patron.test(k) || patron.test(v)).length };
  }));
  expect(datos.map(x => x.coincidencias), etapa).toEqual([0, 0]);
  const cantidades = await p.evaluate(async () => ({
    bases: (await indexedDB.databases()).length, caches: (await caches.keys()).length,
  }));
  expect(cantidades, etapa).toEqual({ bases: 0, caches: 0 });
  writeFileSync(info.outputPath('storage-' + etapa + '.json'), JSON.stringify({ datos, cantidades }));
}
async function subir(p: Page, nombre: string, abierta = false) {
  if (!abierta) await fila(p).click();
  const dialogo = p.getByRole('dialog');
  await expect(dialogo.getByRole('button')).toHaveCount(2);
  await expect(dialogo).not.toContainText(/Sheets|Google/i);
  await expect(p.locator('input[type=file][accept=".xlsx,.csv"]')).toHaveCount(1);
  const espera = p.waitForEvent('filechooser');
  await dialogo.locator('.btn-navy').click();
  const csv = nombre.endsWith('.csv');
  await (await espera).setFiles({ name: nombre, mimeType: csv ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: csv ? Buffer.from('Día,Actividad\n2026-10-05,Paseo') : nombre === 'grande.xlsx' ? Buffer.alloc(2097153) : libro(nombre === 'dos-hojas.xlsx') });
}
async function medir(p: Page, info: TestInfo, pantalla: string) {
  await p.evaluate(() => document.fonts.ready.then(() => true));
  const medidas = await p.evaluate(() => {
    const controles = [...document.querySelectorAll<HTMLElement>('.iti-fila, .iti-paso button, .iti-scroll select, .iti-scroll input:not([hidden]), .iti-scroll a, .iti-resumen button, .hoja-de-decision button')];
    const rects = controles.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    return { ancho: innerWidth, alto: innerHeight, documento: document.documentElement.scrollWidth,
      controles: rects.length, minimo: Math.min(...rects.map(r => Math.min(r.width, r.height))),
      excesos: rects.filter(r => r.x < -1 || r.right > innerWidth + 1).length,
      scroll: [...document.querySelectorAll('.iti-scroll, .iti-fila, .iti-dia, .iti-resumen, .hoja-de-decision')].filter(e => e.scrollWidth > e.clientWidth + 1).length };
  });
  await p.screenshot({ path: info.outputPath(pantalla + '.png'), animations: 'disabled', scale: 'css' });
  writeFileSync(info.outputPath(pantalla + '.json'), JSON.stringify(medidas));
  expect(medidas.documento, pantalla).toBeLessThanOrEqual(medidas.ancho);
  expect(medidas.excesos + medidas.scroll, pantalla).toBe(0);
  expect(medidas.controles, pantalla).toBeGreaterThan(0);
  expect(medidas.minimo, pantalla).toBeGreaterThanOrEqual(44);
}
async function titulo(p: Page, texto: string) {
  await expect(p.locator('.title-card')).toHaveText(texto);
  await expect(p.locator('.title-card h1')).toHaveText(texto);
}
for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844]] as const) {
  test('Plan completo ' + idioma + ' ' + width, async ({ page: p }, info) => {
    test.setTimeout(120000);
    const en = idioma === 'en';
    const foto = (nombre: string) => medir(p, info, nombre);
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await ir(p, '/viaje-nuevo');
    await expect(p.locator('.vjc .scroll > :first-child')).toHaveClass(/iti-fila/);
    await expect(fila(p)).toContainText(en ? 'Import my plan' : 'Importar mi plan');
    await expect(fila(p)).toContainText('Excel');
    await foto('01-crear');
    await fila(p).click();
    await expect(p.getByRole('dialog').locator('.btn-navy')).toHaveText(en ? 'Upload Excel' : 'Subir Excel');
    await foto('03-hoja');
    await p.keyboard.press('Escape');
    await expect(fila(p)).toBeFocused();
    await subir(p, 'dos-hojas.xlsx');
    await p.locator('.iti-scroll [role=status]').waitFor();
    await foto('05-leyendo');
    await titulo(p, en ? 'Here’s what I found' : 'Esto encontré');
    const hojas = p.locator('.iti-scroll select').first();
    await expect(hojas.locator('option')).toHaveCount(2);
    await foto('06-hojas');
    await hojas.selectOption('1');
    await expect(hojas).toHaveValue('1');
    expect((await conteo(p)).hojas).toEqual([null, 1]);
    await limpio(p, info, 'subir');
    await atras(p);
    await expect(fila(p)).toBeVisible();
    expect((await conteo(p)).canceladas).toBe(2);
    await limpio(p, info, 'cancelar');
    await p.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const subir = api.subirPlanilla;
      api.subirPlanilla = async (...args) => {
        const v = await subir(...args);
        return v.sin_fechas ? { ...v, interpretacion: { origen: 'reglas', items: [], rango: null,
          filas_con_dudas: [{ fila: 2, columna: 0, motivo: 'fecha_invalida' }] } } : v;
      };
    });
    await subir(p, 'sin-fechas.xlsx');
    await titulo(p, en ? 'Here’s what I found' : 'Esto encontré');
    await expect(pie(p)).toBeDisabled();
    await expect(p.locator('.iti-candidata')).toHaveCount(1);
    await foto('14-sin-fechas');
    await p.locator('.iti-candidata').selectOption('fecha');
    await expect(pie(p)).toBeEnabled();
    await atras(p);
    await subir(p, 'dudas.xlsx');
    await titulo(p, en ? 'Here’s what I found' : 'Esto encontré');
    await expect(p.locator('.iti-scroll')).toContainText(en ? 'Unused columns aren’t added to the trip.' : 'Lo que no se usa no se agrega al viaje.');
    await foto('06-columnas');
    await expect(columnas(p).first().locator('option')).toHaveCount(10);
    expect(await columnas(p).first().locator('option').evaluateAll(o => o.map(el => (el as HTMLOptionElement).value)))
      .toEqual(['fecha', 'hora', 'lugar', 'alojamiento', 'actividad', 'transporte', 'link', 'notas', 'monto', 'no_usar']);
    await columnas(p).last().selectOption('notas');
    await expect(columnas(p).last()).toHaveValue('notas');
    await pie(p).click();
    await expect(p.locator('.iti-duda')).toHaveCount(2);
    await expect(agregar(p)).toBeDisabled();
    await foto('15-dudas');
    await p.locator('.iti-duda input').fill('2026-10-05');
    await expect(p.locator('.iti-duda')).toHaveCount(1);
    await p.locator('.iti-duda button').first().click();
    await expect(agregar(p)).toBeEnabled();
    await expect(p.locator('.iti-hora').filter({ hasText: '17:30' })).toHaveCount(1);
    await expect(p.locator('.iti-dia')).toHaveCount(3);
    await expect(p.locator('.iti-dia').first()).toContainText('Ejemplo de referencia');
    expect((await conteo(p)).previas).toEqual([null, null, null]);
    await titulo(p, en ? 'Your itinerary' : 'Tu itinerario');
    await foto('07-previa');
    await atras(p);
    await expect(columnas(p).last()).toHaveValue('notas');
    await pie(p).click();
    await agregar(p).click();
    await expect(p.locator('#vjc-nombre')).toHaveValue('Cancún 2026');
    await expect(p.locator('#vjc-del')).toHaveValue('2026-10-05');
    await expect(p.locator('#vjc-al')).toHaveValue('2026-10-07');
    await foto('08-con-plan');
    await limpio(p, info, 'preparar');
    await ir(p, viaje);
    await configurar(p);
    await expect(p.locator('.vjcfg-viaje + .iti-fila')).toContainText('Excel');
    await fila(p).evaluate(el => el.scrollIntoView({ block: 'center' }));
    await foto('02-configuracion');
    for (const [nombre, texto] of [['ilegible', en ? 'I couldn’t read the file' : 'No pude leer el archivo'], ['cupo', en ? 'Too many attempts' : 'Muchos intentos seguidos']]) {
      await subir(p, nombre + '.xlsx');
      await expect(p.locator('.state-error')).toContainText(texto!);
      await foto(nombre === 'cupo' ? '429-cupo' : '13-archivo');
      await pie(p).click();
    }
    await subir(p, 'plan.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await agregar(p).click();
    await expect(fila(p)).toContainText(en ? 'Today 8:40' : 'Hoy 08:40');
    await fila(p).evaluate(el => el.scrollIntoView({ block: 'center' }));
    await foto('09-viaje');
    await limpio(p, info, 'confirmar');
    await fila(p).click();
    await titulo(p, en ? 'Itinerary' : 'Itinerario');
    await expect(p.locator('.iti-dia')).toHaveCount(3);
    await expect(p.locator('.iti-dia .vjv-chip')).toHaveText(en ? 'Today' : 'Hoy');
    await expect(p.locator('.iti-scroll button.visita-dia')).toHaveCount(3);
    await expect(p.locator('.iti-edicion')).toHaveCount(4);
    await expect(p.getByRole('switch')).toBeChecked();
    await foto('10-itinerario');
    await p.locator('.iti-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    const libre = await p.evaluate(() => document.querySelector('.iti-dia:last-child')!.getBoundingClientRect().bottom
      <= document.querySelector('.appbar-fab')!.getBoundingClientRect().top + 1);
    expect(libre).toBe(true);
    await atras(p);
    for (const [modo, n] of [['sumar', 8], ['reemplazar', 4]] as const) {
      await configurar(p);
      await expect(fila(p)).toContainText(modo === 'sumar' ? '4' : '8');
      await subir(p, 'plan.csv');
      await expect(columnas(p).first()).toHaveValue('fecha');
      await pie(p).click();
      await agregar(p).click();
      const hoja = p.getByRole('dialog');
      await expect(hoja.locator('.btn-texto-peligro')).toHaveCount(1);
      if (modo === 'sumar') await foto('16-eleccion');
      await hoja.locator(modo === 'sumar' ? '.btn-navy' : '.btn-texto-peligro').click();
      await expect(fila(p)).toContainText(en ? 'Today 8:40' : 'Hoy 08:40');
      await fila(p).click();
      await expect(p.locator('.iti-item')).toHaveCount(n);
      await atras(p);
    }
    const c = await conteo(p);
    expect(c.modos).toEqual(['sumar', 'sumar', 'reemplazar']);
    expect(c.previas.slice(-3)).toEqual(['MXN', 'MXN', 'MXN']);
  });
}

for (const falla of [false, true]) {
  test(falla ? 'Crear conserva el viaje si falla la confirmación' : 'Crear confirma con sumar y destino elegido', async ({ page: p }, info) => {
    await iniciar(p);
    await ir(p, '/viaje-nuevo');
    await subir(p, falla ? 'revisar.xlsx' : 'plan.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await agregar(p).click();
    await expect(p.locator('#vjc-nombre')).toHaveValue('Cancún 2026');
    await p.locator('#vjc-nombre').fill('Costa de prueba');
    await p.getByRole('button', { name: /¿A dónde van/ }).click();
    await p.getByRole('button', { name: 'Francia', exact: true }).click();
    await p.locator('.vjc-buscar-input').fill('sof');
    await p.locator('.vjc-agregar').first().click();
    await p.locator('.vjc .vj-pie .btn-navy').click();
    await expect(p).toHaveURL(/\/viaje\/[^/]+$/);
    if (falla) {
      await expect(p.getByText('No pude agregar el itinerario. Vuelve a importarlo desde Configuración.')).toBeVisible();
      await expect(fila(p)).toHaveCount(0);
    } else await expect(fila(p)).toContainText('Vuelo MEX–CUN');
    const c = await conteo(p);
    expect(c.modos).toEqual(['sumar']);
    expect(c.canceladas).toBe(falla ? 1 : 0);
    const guardado = await p.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const v = await api.getViaje(location.pathname.split('/').pop()!);
      return [v.nombre, v.fecha_desde, v.fecha_hasta, v.destino_pais, v.moneda, v.itinerario?.total];
    });
    expect(guardado).toEqual(['Costa de prueba', '2026-10-05', '2026-10-07', 'FR', 'EUR', falla ? 0 : 4]);
    await limpio(p, info, falla ? 'crear-sin-plan' : 'crear');
  });
}

test('Errores de subida 400, 408, 413 y 429 sin repetir la llamada', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  let n = 0;
  for (const [nombre, texto] of [['cupo', 'Muchos intentos seguidos'], ['lenta', 'La subida tardó demasiado'],
    ['grande', 'No pude leer el archivo'], ['ilegible', 'No pude leer el archivo']] as const) {
    await subir(p, nombre + '.xlsx');
    await expect(p.locator('.state-error')).toContainText(texto);
    if (nombre === 'cupo') {
      await expect(p.locator('.state-error p')).toHaveText('Prueba de nuevo en unos minutos.');
      await expect(p.locator('.state-error')).not.toContainText(/\d/);
    }
    await expect(p.locator('.state-error button')).toHaveText('Elegir otro archivo');
    expect((await conteo(p)).subidas).toBe(++n);
    await pie(p).click();
  }
});
test('Columnas repetidas, vencimiento 410 y nueva duda 422 al confirmar', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await expect(fila(p)).toContainText('Excel');
  await subir(p, 'vencida.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await expect(p.locator('.state-error strong')).toHaveText('Pasó demasiado tiempo. Sube el archivo otra vez.');
  await expect(p.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  await pie(p).click();
  await subir(p, 'revisar.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await columnas(p).last().selectOption('fecha');
  await pie(p).click();
  await expect(p.locator('.iti-columna [aria-invalid=true]')).toHaveCount(2);
  await columnas(p).last().selectOption('no_usar');
  await pie(p).click();
  await agregar(p).click();
  await expect(p.locator('.iti-duda')).toHaveCount(1);
  await expect(agregar(p)).toBeDisabled();
  await p.locator('.iti-duda input').fill('2026-10-06');
  await expect(agregar(p)).toBeEnabled();
  expect((await conteo(p)).modos).toEqual(['sumar']);
  await agregar(p).click();
  await expect(fila(p)).toContainText('08:40');
});

test('Cancelar y volver descartan la vista sólo al salir del mapeo', async ({ page: p }, info) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await subir(p, 'plan.xlsx');
  await expect(p.locator('.iti-scroll [role=status]')).toContainText('Leyendo tu plan…');
  await pie(p).click();
  await expect(fila(p)).toContainText('Excel');
  await subir(p, 'plan.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await titulo(p, 'Tu itinerario');
  await p.goBack();
  await titulo(p, 'Esto encontré');
  expect((await conteo(p)).canceladas).toBe(0);
  await limpio(p, info, 'vista');
  await atras(p);
  await expect(fila(p)).toContainText('Excel');
  expect((await conteo(p)).canceladas).toBe(1);
  await limpio(p, info, 'cancelar');
});

test('Permisos y lectura en abierto, esperando pagos en ambas vistas y cerrado', async ({ page: p }) => {
  await iniciar(p);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const original = api.getViaje;
    api.getViaje = async id => {
      const v = await original(id);
      const resto = v.estado === 'esperando_pagos' && document.documentElement.dataset.resto === 'true';
      return { ...v, puedo_cerrar: false, itinerario: { total: 1 },
        transferencias: resto ? v.transferencias.map(tr => ({ ...tr, mia: null })) : v.transferencias };
    };
    api.getItinerario = async () => ({ en_inicio: true, items: [{ realizado: false, puedo_editar: false, id: crypto.randomUUID(), tipo: 'otro', fecha: '2026-10-05', hora: null,
      titulo: 'Paseo de prueba', lugar: null, notas: null, link: null, monto_cents: null, moneda: null, origen: 'excel', fila_origen: 2 }] });
  });
  await ir(p, viaje);
  await expect(fila(p)).toContainText('Paseo de prueba');
  await configurar(p);
  await expect(p.locator('.vjcfg-viaje')).toBeVisible();
  await expect(fila(p)).toContainText('Importar mi plan');
  for (const [ruta, resto] of [[viaje.slice(0, -1) + '2', false], [viaje.slice(0, -1) + '2', true],
    ['/viaje-cerrado/d1000000-0000-4000-8000-000000000003', false]] as const) {
    await ir(p, '/mas');
    await expect(p.locator('.vj-scroll')).toHaveCount(0);
    await p.evaluate(valor => { document.documentElement.dataset.resto = String(valor); }, resto);
    await ir(p, ruta);
    await expect(fila(p)).toContainText('Paseo de prueba');
    await expect(p.locator('.vjv-progreso-fila')).toHaveCount(resto ? 1 : 0);
    const cerrado = ruta.startsWith('/viaje-cerrado/');
    await expect(p.locator('.iti-fila + .visita-fila')).toHaveCount(cerrado ? 0 : 1);
    await expect(p.locator(cerrado ? '.iti-fila + .nts-fila' : '.iti-fila + .visita-fila + .nts-fila')).toContainText('Notas');
    await fila(p).click();
    await expect(p.locator('.iti-dia')).toContainText('Paseo de prueba');
    await expect(p.locator('.iti-scroll button.visita-dia')).toHaveCount(cerrado ? 0 : 1);
    await expect(p.locator('.iti-scroll button:not(.visita-dia)')).toHaveCount(0);
    await atras(p);
  }
});

for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844]] as const) {
  test('Recorridos del día ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const en = idioma === 'en';
    const externos: string[] = [];
    await p.context().route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, route => {
      externos.push(new URL(route.request().url()).hostname);
      return route.abort();
    });
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await p.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const original = api.getViaje;
      const sitios = ['Café & Sol', null, 'Parque Central', 'Museo', 'Museo', 'Mercado', 'Palacio', 'Teatro', 'Plaza', 'Río'];
      api.getViaje = async id => ({ ...await original(id), itinerario: { total: sitios.length } });
      api.getItinerario = async () => ({ en_inicio: true, items: sitios.map((lugar, i) => ({
        realizado: false, puedo_editar: false,
        id: crypto.randomUUID(), tipo: 'actividad', fecha: i === 0 ? '2026-10-05' : i === 1 ? '2026-10-06' : '2026-10-07',
        hora: String(8 + i).padStart(2, '0') + ':00', titulo: ['Desayuno', 'Día libre', 'Paseo', 'Exposición',
          'Visita guiada', 'Almuerzo', 'Jardines', 'Función', 'Merienda', 'Atardecer'][i]!,
        lugar, notas: null, link: null, monto_cents: null, moneda: null, origen: 'excel', fila_origen: i + 2,
      })) });
    });
    await ir(p, viaje);
    await expect(fila(p)).toContainText('Desayuno');
    await fila(p).click();
    const dias = p.locator('.iti-dia');
    await expect(dias).toHaveCount(3);
    const simple = dias.nth(0).getByRole('link');
    const base = 'https://www.google.com/maps/dir/?api=1';
    await expect(simple).toHaveText(en ? 'Open in Google Maps' : 'Ver en Google Maps');
    await expect(simple).toHaveAttribute('href', base + '&destination=Caf%C3%A9%20%26%20Sol');
    await expect(dias.nth(1).locator('a,button:not(.visita-dia)')).toHaveCount(0);
    await expect(dias.nth(1).locator('button.visita-dia')).toHaveText(en ? 'What to visit' : 'Qué visitar');
    const tramos = dias.nth(2).getByRole('link');
    await expect(tramos).toHaveText(en ? ['Open in Google Maps · 1 of 2', 'Open in Google Maps · 2 of 2']
      : ['Ver en Google Maps · 1 de 2', 'Ver en Google Maps · 2 de 2']);
    await expect(tramos.first()).toHaveAttribute('href', base + '&origin=Parque%20Central&destination=Teatro&waypoints=Museo%7CMercado%7CPalacio');
    await expect(tramos.last()).toHaveAttribute('href', base + '&origin=Teatro&destination=R%C3%ADo&waypoints=Plaza');
    for (const enlace of [simple, tramos.first(), tramos.last()]) {
      await expect(enlace).toHaveAttribute('target', '_blank');
      await expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await medir(p, info, 'mapa');
    await p.locator('.iti-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    for (const enlace of await tramos.all()) await expect(enlace).toBeInViewport({ ratio: 1 });
    expect(await tramos.last().evaluate(a => a.getBoundingClientRect().bottom
      <= document.querySelector('.appbar-fab')!.getBoundingClientRect().top + 1)).toBe(true);
    await medir(p, info, 'tramos');
    expect(externos).toEqual([]);
  });
}

test('Un 422 con valor se rechaza sin mostrar la celda', async ({ page: p }, info) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await expect(fila(p)).toContainText('Excel');
  await subir(p, 'plan.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const mock = '/src/api/mock/mockApi.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    api.confirmarItinerario = async () => {
      throw new MockApiError(422, 'itinerario_filas_con_dudas', {
        filas_con_dudas: [{ fila: 3, columna: 0, motivo: 'fecha_invalida', valor: 'celda-sintetica-77' },
          { fila: 4, columna: 1, motivo: 'lugar_invalido', valor: 'celda-sintetica-77' }],
      });
    };
  });
  await agregar(p).click();
  await expect(p.locator('.iti-paso [role=alert]')).toContainText('No pudimos guardarlo. Prueba de nuevo.');
  await expect(p.getByText('Elegir otro archivo')).toBeVisible();
  await expect(p.locator('.iti-duda')).toHaveCount(0);
  await expect(p.locator('body')).not.toContainText('celda-sintetica-77');
  await limpio(p, info, 'error-422');
});

test('Fecha en corrección filtra años parciales y conserva la vista ante un 400', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await subir(p, 'dudas.xlsx');
  await columnas(p).last().selectOption('notas');
  await pie(p).click();
  await expect(p.locator('.iti-duda')).toHaveCount(2);
  const campo = p.getByLabel('Fecha de la fila 3');
  await expect(campo).toHaveAttribute('min', '1900-01-01');
  await p.clock.install({ time: new Date('2026-10-05T12:10:00Z') });
  for (const anio of ['0002', '0020', '0202']) {
    await campo.fill(anio + '-10-05');
    await expect(campo).toHaveValue(anio + '-10-05');
    await p.clock.fastForward(500);
    expect((await conteo(p)).previas).toEqual([null]);
  }
  await p.getByRole('button', { name: 'Es hora' }).click();
  await expect(p.locator('.iti-duda')).toHaveCount(1);
  await expect(p.locator('.iti-scroll')).toContainText('17:30');
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const mock = '/src/api/mock/mockApi.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    const previa = api.previsualizarItinerario;
    api.previsualizarItinerario = async (...args) => {
      if (args[1].resoluciones.some(r => r.accion === 'usar_fecha' && r.fecha === '2026-10-06')) {
        throw new MockApiError(400, 'validation_error');
      }
      return previa(...args);
    };
  });
  await campo.fill('2026-10-06');
  await expect(p.locator('.iti-scroll .state-error')).toHaveText('Esa fecha no se pudo usar. Elige otra.');
  await titulo(p, 'Tu itinerario');
  await expect(campo).toHaveValue('2026-10-06');
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(p.locator('.iti-dia').first()).toContainText('Vuelo MEX–CUN');
  await expect(p.locator('.iti-scroll')).toContainText('17:30');
  await expect(p.getByText('Elegir otro archivo')).toHaveCount(0);
  await expect(agregar(p)).toBeDisabled();
  await medir(p, info, 'correccion-400');
  await campo.fill('2026-10-05');
  await expect(agregar(p)).toBeEnabled();
  await expect(p.locator('.iti-scroll .state-error, .iti-duda')).toHaveCount(0);
  await expect(p.locator('.iti-dia')).toHaveCount(3);
  await expect(p.locator('.iti-dia').first()).toContainText('Ejemplo de referencia');
  await expect(p.locator('.iti-scroll')).toContainText('17:30');
  expect((await conteo(p)).subidas).toBe(1);
  await limpio(p, info, 'correccion');
});

for (const [nombre, desde, hasta] of [
  ['Mi plan', '', ''], ['', '2026-09-02', '2026-11-09'], [' ', '', ''], [' Costa ', '2026-09-02', ''],
] as const) {
  test('Completa sólo campos vacíos ' + JSON.stringify([nombre, desde, hasta]), async ({ page: p }) => {
    await iniciar(p);
    await ir(p, '/viaje-nuevo');
    await p.locator('#vjc-nombre').fill(nombre);
    await p.locator('#vjc-del').fill(desde);
    await p.locator('#vjc-al').fill(hasta);
    await subir(p, 'plan.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await agregar(p).click();
    await expect(p.locator('#vjc-nombre')).toHaveValue(nombre.trim() ? nombre : 'Cancún 2026');
    await expect(p.locator('#vjc-del')).toHaveValue(desde || '2026-10-05');
    await expect(p.locator('#vjc-al')).toHaveValue(hasta || '2026-10-07');
  });
}

type PasoPlan = 'previa' | 'confirmar';
type FallaPlan = number | 'red' | 'tiempo';
type RegistroPlan = { previas: string[]; confirmaciones: string[]; altas: number };
type ConPedidos = Window & { pedidos: RegistroPlan };
const pedidos = (p: Page) => p.evaluate(() => (window as unknown as ConPedidos).pedidos);
const retry = (p: Page) => p.getByRole('button', { name: /^(Reintentar|Retry)$/ });
async function simular(p: Page, paso: PasoPlan, falla: FallaPlan, intento = 1) {
  await p.evaluate(async ({ paso, falla, intento }) => {
    const ruta = '/src/api/index.ts';
    const mock = '/src/api/mock/mockApi.ts';
    const http = '/src/api/http.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    const { HttpNetworkError } = await import(/* @vite-ignore */ http) as typeof import('../src/api/http');
    const r: RegistroPlan = { previas: [], confirmaciones: [], altas: 0 };
    (window as unknown as ConPedidos).pedidos = r;
    const { crearViaje, previsualizarItinerario, confirmarItinerario } = api;
    function fallar(): never {
      if (falla === 'red') throw new HttpNetworkError(new TypeError());
      if (falla === 'tiempo') throw new DOMException('', 'AbortError');
      throw new MockApiError(falla, 'prueba');
    }
    api.crearViaje = (...args) => { r.altas++; return crearViaje(...args); };
    api.previsualizarItinerario = async (...args) => {
      r.previas.push(JSON.stringify(args.slice(0, 2)));
      if (paso === 'previa' && r.previas.length === intento) fallar();
      return previsualizarItinerario(...args);
    };
    api.confirmarItinerario = async (...args) => {
      r.confirmaciones.push(JSON.stringify(args.slice(0, 3)));
      if (paso === 'confirmar' && r.confirmaciones.length === intento) {
        // La confirmación pudo completarse antes de perder la respuesta.
        if (falla === 'red') await confirmarItinerario(...args);
        fallar();
      }
      return confirmarItinerario(...args);
    };
  }, { paso, falla, intento });
}

for (const falla of [400, 403, 404, 408, 410, 422, 429, 503, 'tiempo', 'red'] as const) {
  test('Vista tras fallo ' + falla, async ({ page: p }) => {
    await iniciar(p);
    await ir(p, '/viaje-nuevo');
    await simular(p, 'previa', falla);
    await subir(p, 'plan.xlsx');
    await columnas(p).last().selectOption('notas');
    await pie(p).click();
    await expect(p.getByRole('alert')).toBeVisible();
    if (typeof falla === 'number' && [400, 403, 404, 410, 422].includes(falla)) {
      await expect(retry(p)).toHaveCount(0);
      if (falla === 404 || falla === 410) {
        await expect(p.getByRole('alert').locator('strong')).toHaveText('Pasó demasiado tiempo. Sube el archivo otra vez.');
        await expect(p.getByText('Elegir otro archivo')).toBeVisible();
      }
    } else {
      await expect(retry(p)).toBeVisible();
      await expect(columnas(p).last()).toHaveValue('notas');
      await retry(p).click();
      await expect(agregar(p)).toBeEnabled();
      const { previas } = await pedidos(p);
      expect(previas).toEqual([previas[0], previas[0]]);
      await expect(retry(p)).toHaveCount(0);
    }
    expect((await conteo(p)).subidas).toBe(1);
  });
}

test('Crear reintenta sólo la confirmación perdida', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await simular(p, 'confirmar', 'red');
  await subir(p, 'plan.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await agregar(p).click();
  await p.locator('.vjc-buscar-input').fill('sof');
  await p.locator('.vjc-agregar').first().click();
  await p.locator('.vjc .vj-pie .btn-navy').click();
  await expect(retry(p)).toBeVisible();
  await expect(p.locator('.iti-dia')).toHaveCount(3);
  await retry(p).click();
  await expect(p).toHaveURL(/\/viaje\/[^/]+$/);
  await fila(p).click();
  await expect(p.locator('.iti-item')).toHaveCount(4);
  const { altas, confirmaciones } = await pedidos(p);
  expect(altas).toBe(1);
  expect(confirmaciones).toEqual([confirmaciones[0], confirmaciones[0]]);
  expect((await conteo(p)).subidas).toBe(1);
});

for (const [idioma, width, height] of [['es', 320, 568], ['es', 390, 844], ['en', 320, 568], ['en', 390, 844]] as const) {
  test('Importación y correcciones ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const en = idioma === 'en';
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await ir(p, '/viaje-nuevo');
    await p.locator('#vjc-nombre').fill('Costa de prueba');
    await simular(p, 'previa', 'red', 3);
    await subir(p, 'dudas.xlsx');
    await columnas(p).last().selectOption('notas');
    await pie(p).click();
    await p.locator('.iti-duda input').fill('2026-10-05');
    const duda = p.locator('.iti-duda');
    await expect(duda).toHaveCount(1);
    await expect(duda.getByRole('button')).toHaveText(en ? ['It’s a time', 'It’s an amount', 'Leave empty', "Don't use"]
      : ['Es hora', 'Es monto', 'Dejar vacío', 'No usar']);
    await expect(duda).toContainText(en ? "This column won't be used anywhere in the plan." : 'No se usa esta columna en todo el plan.');
    await duda.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await medir(p, info, 'duda');
    await duda.getByRole('button').nth(2).click();
    await expect(retry(p)).toBeVisible();
    await expect(p.locator('.iti-dia').first()).toContainText('Ejemplo de referencia');
    await expect(p.locator('.iti-scroll .state-error strong')).toHaveText(en ? "I couldn't save it. Try again." : 'No pude guardarlo. Prueba de nuevo.');
    await medir(p, info, 'reintento');
    await retry(p).click();
    await expect(agregar(p)).toBeEnabled();
    await expect(duda).toHaveCount(0);
    const { previas } = await pedidos(p);
    expect(previas).toHaveLength(4);
    expect(previas[3]).toBe(previas[2]);
    expect(JSON.parse(previas[3]!)[1]).toMatchObject({ mapeo: { 6: 'notas', 7: 'notas' }, resoluciones: [
      { fila: 3, columna: 0, accion: 'usar_fecha', fecha: '2026-10-05' }, { fila: 4, columna: 6, accion: 'sin_valor' },
    ] });
    expect((await conteo(p)).subidas).toBe(1);
    await agregar(p).click();
    await expect(p.locator('#vjc-nombre')).toHaveValue('Costa de prueba');
    await medir(p, info, 'crear');
    await limpio(p, info, 'reintento');
    await ir(p, viaje);
    await configurar(p);
    await simular(p, 'confirmar', 503);
    await subir(p, 'plan.xlsx');
    await columnas(p).last().selectOption('notas');
    await pie(p).click();
    await agregar(p).click();
    await expect(retry(p)).toBeVisible();
    await expect(p.locator('.iti-dia').first()).toContainText('Ejemplo de referencia');
    await medir(p, info, 'confirmacion');
    await retry(p).click();
    await expect(fila(p)).toContainText('8:40');
    const { confirmaciones } = await pedidos(p);
    expect(confirmaciones).toEqual([confirmaciones[0], confirmaciones[0]]);
    expect((await conteo(p)).subidas).toBe(2);
    await configurar(p);
    await simular(p, 'confirmar', 410);
    await subir(p, 'plan.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await agregar(p).click();
    await p.getByRole('dialog').locator('.btn-navy').click();
    await expect(p.locator('.state-error strong')).toHaveText(en ? 'Too much time has passed. Upload the file again.'
      : 'Pasó demasiado tiempo. Sube el archivo otra vez.');
    await expect(retry(p)).toHaveCount(0);
    await medir(p, info, 'vencida');
  });
}

test('No usar descarta toda la columna y conserva las demás correcciones', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await simular(p, 'confirmar', 429);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const previa = api.previsualizarItinerario;
    api.previsualizarItinerario = async (...args) => {
      const v = await previa(...args);
      if (args[1].mapeo[6] !== 'no_usar') {
        v.filas_con_dudas.push({ fila: 5, columna: 6, motivo: 'hora_o_monto', valor: '16.30' });
      }
      return v;
    };
  });
  await subir(p, 'dudas.xlsx');
  await columnas(p).last().selectOption('notas');
  await pie(p).click();
  await p.locator('.iti-duda input').fill('2026-10-05');
  await expect(p.locator('.iti-duda')).toHaveCount(2);
  await p.getByRole('group', { name: 'Fila 4' }).getByText('No usar').click();
  await expect(agregar(p)).toBeEnabled();
  await expect(p.locator('.iti-duda')).toHaveCount(0);
  await expect(p.locator('.iti-item')).toHaveCount(4);
  await agregar(p).click();
  await expect(retry(p)).toBeVisible();
  await retry(p).click();
  await expect(fila(p)).toContainText('08:40');
  const { previas, confirmaciones } = await pedidos(p);
  const seleccion = { mapeo: { 6: 'no_usar', 7: 'notas' }, resoluciones: [
    { fila: 3, columna: 0, accion: 'usar_fecha', fecha: '2026-10-05' },
  ] };
  expect(JSON.parse(previas.at(-1)!)[1]).toMatchObject({ ...seleccion, moneda: 'MXN' });
  expect(confirmaciones).toEqual([confirmaciones[0], confirmaciones[0]]);
  expect(JSON.parse(confirmaciones[0]!)[2]).toMatchObject({ ...seleccion, modo: 'sumar' });
  expect((await conteo(p)).subidas).toBe(1);
});

for (const salir of [false, true]) {
  test('Limpia el 400 al ' + (salir ? 'salir' : 'volver') + ' y reentrar', async ({ page: p }) => {
    await iniciar(p);
    await ir(p, '/viaje-nuevo');
    await simular(p, 'previa', 400, 2);
    await subir(p, 'dudas.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await p.locator('.iti-duda input').fill('2026-10-06');
    await expect(p.locator('.iti-scroll .state-error')).toHaveText('Esa fecha no se pudo usar. Elige otra.');
    await expect(retry(p)).toHaveCount(0);
    await atras(p);
    await titulo(p, 'Esto encontré');
    if (salir) {
      await atras(p);
      await expect(fila(p)).toBeVisible();
      expect((await conteo(p)).canceladas).toBe(1);
      await subir(p, 'plan.xlsx');
      await expect(columnas(p).first()).toHaveValue('fecha');
    }
    await pie(p).click();
    await titulo(p, 'Tu itinerario');
    await expect(p.locator('.iti-scroll .state-error')).toHaveCount(0);
    await expect(p.locator('.iti-dia').first()).toContainText('Vuelo MEX–CUN');
  });
}

test('Salir directamente tras el 400 también limpia el aviso sin pasar por Volver', async ({ page: p }) => {
  // En la navegación habitual Volver limpia primero. Aislamos la segunda defensa
  // en el módulo servido por Vite, sin exponer controles de prueba en la app.
  await p.route('**/src/screens/viajes/ImportarPlan.tsx*', async route => {
    const response = await route.fetch();
    const js = await response.text();
    const firma = 'function salir() {';
    expect(js.split(firma)).toHaveLength(2);
    await route.fulfill({ response, body: js.replace(firma, 'window.salirDelPlan = salir; ' + firma) });
  });
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await simular(p, 'previa', 400, 2);
  await subir(p, 'dudas.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await p.locator('.iti-duda input').fill('2026-10-06');
  await expect(p.locator('.iti-scroll .state-error')).toHaveText('Esa fecha no se pudo usar. Elige otra.');
  await p.evaluate(() => (window as unknown as { salirDelPlan: () => void }).salirDelPlan());
  await expect(fila(p)).toBeVisible();
  expect((await conteo(p)).canceladas).toBe(1);
  await subir(p, 'plan.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await titulo(p, 'Tu itinerario');
  await expect(p.locator('.iti-scroll .state-error')).toHaveCount(0);
});

test('Reintentar conserva el modo reemplazar sin duplicar actividades', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  for (const reemplazar of [false, true]) {
    await configurar(p);
    if (reemplazar) await simular(p, 'confirmar', 'tiempo');
    await subir(p, 'plan.xlsx');
    await expect(columnas(p).first()).toHaveValue('fecha');
    await pie(p).click();
    await agregar(p).click();
    if (reemplazar) {
      await p.getByRole('dialog').getByText('Reemplazar todo').click();
      await retry(p).click();
      const { confirmaciones } = await pedidos(p);
      expect(confirmaciones).toEqual([confirmaciones[0], confirmaciones[0]]);
      expect(JSON.parse(confirmaciones[0]!)[2].modo).toBe('reemplazar');
    }
    await expect(fila(p)).toContainText('08:40');
  }
  expect((await conteo(p)).subidas).toBe(2);
  await fila(p).click();
  await expect(p.locator('.iti-item')).toHaveCount(4);
});

for (const [idioma, width, height] of [['es', 320, 568], ['es', 390, 844], ['en', 320, 568], ['en', 390, 844]] as const) {
  test('Fecha rechazada marca sólo su campo ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const en = idioma === 'en';
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await ir(p, '/viaje-nuevo');
    await simular(p, 'previa', 400, 2);
    await p.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const previa = api.previsualizarItinerario;
      api.previsualizarItinerario = async (...args) => {
        const vista = await previa(...args);
        vista.filas_con_dudas.push({ fila: 5, columna: 0, motivo: 'fecha_sin_anio' });
        return vista;
      };
    });
    await subir(p, 'dudas.xlsx');
    await columnas(p).last().selectOption('notas');
    await pie(p).click();
    const campos = p.locator('.iti-duda input[type=date]');
    await expect(campos).toHaveCount(2);
    const campo = campos.first();
    await campo.fill('2026-10-06');
    const aviso = p.locator('.iti-scroll .state-error');
    await expect(aviso).toHaveText(en ? "That date couldn't be used. Choose another one." : 'Esa fecha no se pudo usar. Elige otra.');
    await expect(campo).toHaveAttribute('aria-invalid', 'true');
    await expect(campo).toHaveAccessibleDescription(await aviso.innerText());
    await expect(campos.last()).not.toHaveAttribute('aria-invalid', 'true');
    await expect(retry(p)).toHaveCount(0);
    await expect(campo).toHaveValue('2026-10-06');
    await medir(p, info, 'fecha-rechazada');
    await campo.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await expect(campo).toBeInViewport({ ratio: 1 });
    await medir(p, info, 'campo-rechazado');
    // La nueva selección debe desmarcar el mismo control antes de la respuesta.
    await p.clock.install({ time: new Date('2026-10-05T12:10:00Z') });
    await p.clock.pauseAt(new Date('2026-10-05T12:10:05Z'));
    await campo.fill('2026-10-05');
    await expect(campos).toHaveCount(2);
    await expect(campo).not.toHaveAttribute('aria-invalid', 'true');
    await expect(campo).not.toHaveAttribute('aria-describedby', /.+/);
    await expect(aviso).toHaveCount(0);
    await p.clock.fastForward(500);
    await expect(campos).toHaveCount(1);
    const { previas } = await pedidos(p);
    expect(previas).toHaveLength(3);
    const rechazado = JSON.parse(previas[1]!)[1];
    expect(rechazado).toMatchObject({ mapeo: { 7: 'notas' }, resoluciones: [
      { fila: 3, columna: 0, accion: 'usar_fecha', fecha: '2026-10-06' },
    ] });
    expect(JSON.parse(previas[2]!)[1]).toEqual({ ...rechazado, resoluciones: [
      { fila: 3, columna: 0, accion: 'usar_fecha', fecha: '2026-10-05' },
    ] });
    expect((await conteo(p)).subidas).toBe(1);
  });
}

test('Un 400 al corregir hora no marca una fecha ajena', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await simular(p, 'previa', 400, 2);
  await subir(p, 'dudas.xlsx');
  await expect(columnas(p).first()).toHaveValue('fecha');
  await pie(p).click();
  await p.getByRole('button', { name: 'Es hora' }).click();
  await expect(p.locator('.iti-scroll .state-error')).toHaveText('No pudimos guardarlo. Prueba de nuevo.');
  await expect(p.locator('.iti-duda input')).toHaveCount(1);
  await expect(p.locator('.iti-duda input')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(retry(p)).toHaveCount(0);
});

const enlaceColumnas = (p: Page) => p.getByRole('button', { name: /^(Elegir columnas a mano|Choose columns manually)$/ });
for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844]] as const) {
  test('Plan armado ' + idioma + ' ' + width, async ({ page: p }, info) => {
    const en = idioma === 'en';
    const foto = (nombre: string) => medir(p, info, nombre);
    await p.setViewportSize({ width, height });
    await iniciar(p, en);
    await ir(p, viaje);
    await configurar(p);
    await simular(p, 'confirmar', 500, 99);
    await subir(p, 'lleno.xlsx');
    await expect(p.locator('.state-error')).toContainText(en ? 'limit of 300' : 'llega a 300');
    await foto('08-lleno');
    await pie(p).click();
    await subir(p, 'semana.xlsx');
    await p.locator('.iti-scroll [role=status]').waitFor();
    await foto('01-leyendo');
    await titulo(p, en ? 'Your itinerary' : 'Tu itinerario');
    await expect(p.locator('.iti-dia')).toHaveCount(7);
    await expect(p.locator('.iti-item')).toHaveCount(63);
    await expect(agregar(p)).toBeEnabled();
    await foto('02-armado');
    await expect(enlaceColumnas(p)).toHaveText(en ? 'Choose columns manually' : 'Elegir columnas a mano');
    await p.locator('.iti-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(enlaceColumnas(p)).toBeInViewport({ ratio: 1 });
    await foto('03-enlace');
    await enlaceColumnas(p).click();
    await titulo(p, en ? 'Here’s what I found' : 'Esto encontré');
    await expect(columnas(p)).toHaveCount(5);
    await foto('06-columnas');
    await atras(p);
    await titulo(p, en ? 'Your itinerary' : 'Tu itinerario');
    await expect(p.locator('.iti-dia')).toHaveCount(7);
    expect((await conteo(p)).subidas).toBe(2);
    await atras(p);
    await subir(p, 'fechas.xlsx');
    const dudas = p.locator('.iti-duda');
    await expect(dudas).toHaveCount(2);
    await expect(agregar(p)).toBeDisabled();
    await foto('04-dudas');
    await dudas.first().locator('input').fill('2026-10-06');
    await expect(dudas).toHaveCount(1);
    await expect(agregar(p)).toBeDisabled();
    await dudas.locator('button').click();
    await expect(dudas).toHaveCount(0);
    await expect(agregar(p)).toBeEnabled();
    await foto('05-resueltas');
    await agregar(p).click();
    await expect(fila(p)).toContainText('Mirador');
    await fila(p).click();
    await expect(p.locator('.iti-item')).toHaveCount(62);
    await foto('07-agregado');
    const c = await pedidos(p);
    expect(c.previas).toEqual([]);
    expect(c.confirmaciones.map(x => JSON.parse(x)[2])).toEqual([{ interpretacion: true, modo: 'sumar', resoluciones: [
      { fila: 13, accion: 'usar_fecha', fecha: '2026-10-06' }, { fila: 14, accion: 'dejar_fuera' },
    ] }]);
    expect((await conteo(p)).subidas).toBe(3);
    await limpio(p, info, 'armado');
  });
}

test('Plan armado permite confirmar por columnas sin subir otra vez', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await simular(p, 'confirmar', 500, 99);
  await subir(p, 'semana.xlsx');
  await enlaceColumnas(p).click();
  await columnas(p).last().selectOption('no_usar');
  await pie(p).click();
  await expect(p.locator('.iti-item')).toHaveCount(63);
  await agregar(p).click();
  await expect(fila(p)).toContainText('Mirador');
  const c = await pedidos(p);
  expect(c.previas).toHaveLength(1);
  expect(c.confirmaciones.map(x => JSON.parse(x)[2])).toEqual([{ modo: 'sumar', resoluciones: [],
    mapeo: { 0: 'fecha', 1: 'lugar', 2: 'hora', 3: 'actividad', 4: 'no_usar' } }]);
  expect((await conteo(p)).subidas).toBe(1);
});

test('Crear con plan armado conserva lo escrito y usa la interpretación al guardar', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await p.locator('#vjc-nombre').fill('Mi semana');
  await p.locator('#vjc-del').fill('2026-10-01');
  await simular(p, 'confirmar', 'tiempo');
  await subir(p, 'semana.xlsx');
  await titulo(p, 'Tu itinerario');
  await agregar(p).click();
  await expect(p.locator('#vjc-nombre')).toHaveValue('Mi semana');
  await expect(p.locator('#vjc-del')).toHaveValue('2026-10-01');
  await expect(p.locator('#vjc-al')).toHaveValue('2026-10-11');
  await p.getByRole('button', { name: /¿A dónde van/ }).click();
  await p.getByRole('button', { name: 'Francia', exact: true }).click();
  await p.locator('.vjc-buscar-input').fill('sof');
  await p.locator('.vjc-agregar').first().click();
  await p.locator('.vjc .vj-pie .btn-navy').click();
  await retry(p).click();
  await expect(fila(p)).toContainText('Mirador');
  const c = await pedidos(p);
  expect(c.altas).toBe(1);
  expect(c.previas).toEqual([]);
  expect(c.confirmaciones).toEqual([c.confirmaciones[0], c.confirmaciones[0]]);
  expect(JSON.parse(c.confirmaciones[0]!)[2]).toEqual({ interpretacion: true, modo: 'sumar', resoluciones: [] });
});

test('Plan armado conserva el modo y resuelve un 422 sin previsualizar ni repetir la subida', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await subir(p, 'semana.xlsx');
  await titulo(p, 'Tu itinerario');
  await agregar(p).click();
  await expect(fila(p)).toContainText('Mirador');
  await configurar(p);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const mock = '/src/api/mock/mockApi.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
    const original = api.confirmarItinerario;
    let primero = true;
    api.confirmarItinerario = async (...args) => {
      if (!primero) return original(...args);
      primero = false;
      throw new MockApiError(422, 'itinerario_filas_con_dudas', {
        filas_con_dudas: [{ fila: 13, columna: 0, motivo: 'fecha_invalida' }],
      });
    };
  });
  await simular(p, 'confirmar', 500, 99);
  await subir(p, 'fechas.xlsx');
  await p.locator('.iti-duda button').first().click();
  await p.locator('.iti-duda button').click();
  for (const corregir of [false, true]) {
    if (corregir) {
      await expect(agregar(p)).toBeDisabled();
      await expect(p.locator('.iti-duda')).toHaveCount(1);
      await p.locator('.iti-duda input').fill('2026-10-06');
    }
    await agregar(p).click();
    await p.getByRole('dialog').getByText('Reemplazar todo').click();
  }
  await expect(fila(p)).toContainText('Mirador');
  const c = await pedidos(p);
  expect(c.previas).toEqual([]);
  expect(c.confirmaciones.map(x => JSON.parse(x)[2])).toEqual([
    { interpretacion: true, modo: 'reemplazar', resoluciones: [{ fila: 13, accion: 'dejar_fuera' }, { fila: 14, accion: 'dejar_fuera' }] },
    { interpretacion: true, modo: 'reemplazar', resoluciones: [{ fila: 14, accion: 'dejar_fuera' }, { fila: 13, accion: 'usar_fecha', fecha: '2026-10-06' }] },
  ]);
  expect((await conteo(p)).subidas).toBe(2);
});

test('Plan armado ignora la previa manual tardía y conserva las fechas al volver', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await subir(p, 'fechas.xlsx');
  await p.locator('.iti-duda button').first().click();
  await enlaceColumnas(p).click();
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const previa = api.previsualizarItinerario;
    api.previsualizarItinerario = async (id, datos) => {
      const resultado = await previa(id, datos);
      await new Promise<void>(resolve => { document.addEventListener('entregar-previa', () => resolve(), { once: true }); });
      return resultado;
    };
  });
  await pie(p).click();
  await expect(pie(p)).toBeDisabled();
  await p.goBack();
  await titulo(p, 'Tu itinerario');
  await p.evaluate(() => document.dispatchEvent(new Event('entregar-previa')));
  await expect(p.locator('.iti-duda')).toHaveCount(1);
  await p.locator('.iti-duda input').fill('2026-10-07');
  await agregar(p).click();
  await expect(fila(p)).toContainText('Mirador');
  expect((await conteo(p)).subidas).toBe(1);
});

test('Plan armado en pantalla hace sólo dos fetch y confirma sin mapeo', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await configurar(p);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const transporte = '/src/api/viajesItinerario.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const { itinerarioReal } = await import(/* @vite-ignore */ transporte) as typeof import('../src/api/viajesItinerario');
    const { subirPlanilla, confirmarItinerario } = api;
    const llamadas: unknown[] = [];
    Object.assign(window, { llamadas });
    window.fetch = async (input, init) => {
      const url = new URL(String(input));
      const body = init?.body;
      llamadas.push([init?.method, url.pathname + url.search, typeof body === 'string' ? JSON.parse(body) : null]);
      if (body instanceof FormData) {
        const vista = await subirPlanilla(body.get('archivo') as File);
        const item = vista.interpretacion!.items[0]!;
        item.monto_cents = 12345;
        return Response.json(vista, { status: 201 });
      }
      if (url.pathname.endsWith('/confirmar') && typeof body === 'string') {
        const partes = url.pathname.split('/');
        return Response.json(await confirmarItinerario(partes[3]!, partes[6]!, JSON.parse(body)));
      }
      return new Response(null, { status: 400 });
    };
    Object.assign(api, {
      subirPlanilla: itinerarioReal.subirPlanilla,
      previsualizarItinerario: itinerarioReal.previsualizarItinerario,
      confirmarItinerario: itinerarioReal.confirmarItinerario,
    });
  });
  await subir(p, 'semana.xlsx');
  await titulo(p, 'Tu itinerario');
  await expect(p.locator('.iti-item').first()).toContainText('123.45');
  await agregar(p).click();
  await expect(fila(p)).toContainText('Mirador');
  expect(await p.evaluate(() => (window as unknown as { llamadas: unknown[] }).llamadas)).toEqual([
    ['POST', '/api/viajes/itinerario/importaciones?interpretacion=2', null],
    ['POST', expect.stringMatching(/^\/api\/viajes\/[^/]+\/itinerario\/importaciones\/[^/]+\/confirmar$/),
      { interpretacion: true, modo: 'sumar', resoluciones: [] }],
  ]);
});

test('Plan armado suma a un viaje con actividades y conserva la vista al recuperarla', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, viaje);
  await simular(p, 'confirmar', 500, 99);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const subir = api.subirPlanilla;
    api.subirPlanilla = async (...args) => api.getImportacion((await subir(...args)).id);
  });
  for (const sumar of [false, true]) {
    await configurar(p);
    await subir(p, 'semana.xlsx');
    await titulo(p, 'Tu itinerario');
    await agregar(p).click();
    if (sumar) await p.getByRole('dialog').getByText('Sumar lo nuevo').click();
    await expect(fila(p)).toContainText('Mirador');
  }
  await fila(p).click();
  await expect(p.locator('.iti-item')).toHaveCount(126);
  const c = await pedidos(p);
  expect(c.previas).toEqual([]);
  expect(c.confirmaciones.map(x => JSON.parse(x)[2])).toEqual(Array(2).fill({ interpretacion: true, modo: 'sumar', resoluciones: [] }));
});

test('Crear con plan armado reabre las dudas del 422 sin duplicar el viaje', async ({ page: p }) => {
  await iniciar(p);
  await ir(p, '/viaje-nuevo');
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const original = api.subirPlanilla;
    api.subirPlanilla = async (...args) => {
      const v = await original(...args);
      // El servidor conserva dos pendientes que faltaron en la vista inicial.
      v.interpretacion!.filas_con_dudas = [];
      return v;
    };
  });
  await simular(p, 'confirmar', 500, 99);
  await subir(p, 'fechas.xlsx');
  await titulo(p, 'Tu itinerario');
  await agregar(p).click();
  await p.getByRole('button', { name: /¿A dónde van/ }).click();
  await p.getByRole('button', { name: 'Francia', exact: true }).click();
  await p.locator('.vjc-buscar-input').fill('sof');
  await p.locator('.vjc-agregar').first().click();
  await p.locator('.vjc .vj-pie .btn-navy').click();
  await expect(p.locator('.iti-duda')).toHaveCount(2);
  await p.locator('.iti-duda button').first().click();
  await p.locator('.iti-duda button').click();
  await agregar(p).click();
  await expect(fila(p)).toContainText('Mirador');
  const c = await pedidos(p);
  expect(c.altas).toBe(1);
  expect(c.confirmaciones).toHaveLength(2);
  expect(JSON.parse(c.confirmaciones[1]!)[2]).toEqual({ interpretacion: true, modo: 'sumar', resoluciones: [
    { fila: 13, accion: 'dejar_fuera' }, { fila: 14, accion: 'dejar_fuera' },
  ] });
});

for (const conItems of [false, true]) {
  test('C403B columnas sólo sin fechas y sin ítems · con ítems ' + conItems, async ({ page: p }, info) => {
    await iniciar(p);
    await ir(p, '/viaje-nuevo');
    await p.evaluate(async conItems => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const subir = api.subirPlanilla;
      api.subirPlanilla = async (...args) => {
        const v = await subir(...args);
        return { ...v, sin_fechas: true, rango: null, interpretacion: {
          ...v.interpretacion!, items: conItems ? v.interpretacion!.items : [], rango: conItems ? v.interpretacion!.rango : null,
        } };
      };
    }, conItems);
    await subir(p, 'semana.xlsx');
    await titulo(p, conItems ? 'Tu itinerario' : 'Esto encontré');
    if (!conItems) {
      await medir(p, info, 'columnas');
      await atras(p);
      await expect(fila(p)).toBeVisible();
    }
  });
}

async function grupo(p: Page, en = false) {
  await iniciar(p, en);
  await ir(p, '/mas');
  await p.locator('.viaje-grupo').first().waitFor({ state: 'detached' });
  await p.clock.setFixedTime(new Date(2026, 9, 5, 11, 30));
  await p.evaluate(async () => {
    const ruta = '/src/api/mock/viajes.ts';
    const { viajeDelPlan, VIAJES_SEMILLA } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/viajes');
    const v = viajeDelPlan(VIAJES_SEMILLA.cancun);
    const yo = v.creado_por;
    v.creado_por = v.miembros.find(m => m.user_id !== yo && m.estado === 'activo')!.user_id;
    v.nombre = 'París';
    v.itinerario = ['Desayuno', 'Louvre', 'Jardín', 'Paseo', 'Mañana en tren'].map((titulo, i) => ({
      id: crypto.randomUUID(), tipo: 'actividad', titulo, lugar: titulo + ', París', fecha: i === 4 ? '2026-10-06' : '2026-10-05',
      hora: ['09:00', '11:00', '13:00', null, '07:00'][i]!, origen: 'excel', fila_origen: i + 2,
      monto_cents: null, moneda: null, notas: null, link: null,
    }));
    v.autoresPlan = { [v.itinerario[0]!.id]: yo };
    v.hechosPlan = [v.itinerario[0]!.id];
  });
}

for (const [idioma, width, height] of [['es', 390, 844], ['es', 320, 568], ['en', 390, 844]] as const) {
  test('C405 grupo ' + idioma + ' ' + width, async ({ page: p }, info) => {
    test.setTimeout(60000);
    const en = idioma === 'en';
    await p.setViewportSize({ width, height });
    await grupo(p, en);
    const foto = async (escena: string) => {
      await p.evaluate(() => document.fonts.ready.then(() => true));
      expect(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll('.iti-scroll,.iti-dia,.plan-hoy,.iti-editor')]
        .every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
      await p.screenshot({ path: info.outputPath('grupo-' + idioma + '-' + width + '-' + escena + '.png'), animations: 'disabled', scale: 'css' });
    };
    await ir(p, '/home');
    const hoy = p.locator('.plan-hoy');
    await expect(hoy.locator('time')).toHaveText(['09:00', '11:30', '13:30']);
    await expect(hoy.getByRole('checkbox')).toHaveCount(4);
    await expect(hoy.getByRole('checkbox').first()).toBeChecked();
    await expect(hoy).toContainText('+30 min');
    await expect(hoy).not.toContainText('Mañana en tren');
    await hoy.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await foto('inicio');
    await hoy.getByRole('checkbox').nth(1).click();
    await expect(hoy.getByRole('checkbox').nth(1)).toBeChecked();
    await expect(hoy.locator('time')).toHaveText(['09:00', '11:00', '13:30']);
    await p.locator('.viaje-burbuja').filter({ hasText: 'París' }).click();
    await fila(p).click();
    const interruptor = p.getByRole('switch');
    await expect(interruptor).toHaveAccessibleName(en ? "Show today's plan on Home" : 'Ver el plan de hoy en Inicio');
    await expect(interruptor).toBeChecked();
    await expect(p.locator('.iti-edicion')).toHaveCount(1);
    await expect(p.locator('.iti-item').first()).toContainText(en ? 'Edit' : 'Editar');
    await expect(p.locator('.iti-item').nth(1).getByRole('button')).toHaveCount(0);
    await foto('permisos');
    const dia = p.locator('.iti-dia').first();
    await expect(dia.locator('time')).toHaveText(/ · París$/);
    await expect(dia.locator('.vjc-arroba').filter({ hasText: 'París' })).toHaveCount(0);
    await expect(dia.locator('a').first()).toHaveAttribute('href', /Louvre%2C%20Par%C3%ADs/);
    await dia.evaluate(el => el.scrollIntoView({ block: 'start' }));
    await foto('ciudad');
    await interruptor.click();
    await expect(interruptor).not.toBeChecked();
    await expect(interruptor).toBeEnabled();
    await atras(p);
    await ir(p, '/home');
    await expect(p.locator('.viaje-burbuja').filter({ hasText: 'París' })).toBeVisible();
    await expect(hoy).toHaveCount(0);
    await ir(p, viaje);
    await configurar(p);
    await subir(p, 'fechas.xlsx');
    const dudas = p.locator('.iti-duda');
    await expect(dudas.locator('strong')).toHaveText([en ? 'Row 13 · Mirador de Valdenube' : 'Fila 13 · Mirador de Valdenube', en ? 'Row 14' : 'Fila 14']);
    await dudas.first().evaluate(el => el.scrollIntoView({ block: 'center' }));
    await foto('dudas');
    await dudas.first().locator('input').fill('2026-10-06');
    await dudas.last().locator('button').click();
    await agregar(p).click();
    const dialogo = p.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button')).toHaveCount(2);
    await expect(dialogo).not.toContainText(/Reemplazar|Replace/);
    await foto('sumar');
    await dialogo.locator('.btn-navy').click();
    await expect(fila(p)).toBeVisible();
    expect((await conteo(p)).modos).toEqual(['sumar']);
    await limpio(p, info, 'grupo');
  });
}

test('C405 reversión de preferencia y cambios de actividades en grupo', async ({ page: p }) => {
  await grupo(p);
  await ir(p, viaje);
  await fila(p).click();
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    api.planEnInicio = async () => { throw new Error('sin conexión'); };
  });
  const control = p.getByRole('switch');
  await control.click();
  await expect(p.getByText('No pude guardarlo. Prueba de nuevo.')).toBeVisible();
  await expect(control).toBeChecked();
  await p.getByText('Agregar actividad', { exact: true }).click();
  const editor = p.locator('.iti-editor');
  await editor.getByLabel('Actividad').fill('Biblioteca');
  await editor.getByLabel('Hora').fill('16:00');
  await editor.getByText('Guardar').click();
  const nueva = p.locator('.iti-item').filter({ hasText: 'Biblioteca' });
  await nueva.getByText('Editar').click();
  await editor.getByLabel('Actividad').fill('Biblioteca central');
  await editor.getByText('Guardar').click();
  await expect(nueva).toContainText('Biblioteca central');
  await nueva.getByText('Borrar').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(nueva).toHaveCount(0);
  await p.evaluate(async () => {
    const ruta = '/src/api/mock/viajes.ts';
    const { viajeDelPlan, VIAJES_SEMILLA } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/viajes');
    viajeDelPlan(VIAJES_SEMILLA.cancun).autoresPlan = {};
  });
  await p.locator('.iti-edicion').getByText('Borrar').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(p.getByText('No puedes cambiar esta actividad.')).toBeVisible();
});

test('C405 si el viaje se cerró, Inicio conserva las marcas de hoy sin permitir cambios', async ({ page: p }) => {
  await grupo(p);
  await p.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const lista = api.getViajes;
    api.getViajes = async (...args) => {
      const r = await lista(...args);
      return { ...r, viajes: r.viajes.map(v => ({ ...v, estado: 'cerrado' as const })) };
    };
  });
  await ir(p, '/home');
  const casillas = p.locator('.plan-hoy').getByRole('checkbox');
  await expect(casillas).toHaveCount(4);
  await expect(casillas.first()).toBeChecked();
  for (const casilla of await casillas.all()) await expect(casilla).toBeDisabled();
});

// El viaje y el documento siguen siendo los mismos. Se retienen las respuestas por
// separado para observar la pantalla de B antes y después de la lectura tardía de A.
for (const familia of ['otra familia', 'misma familia']) {
  for (const pantalla of ['Inicio', 'Itinerario']) {
    for (const tarde of [false, true]) {
      test(`Cambio de cuenta en ${pantalla}, ${familia}, con plan de A ${tarde ? 'en vuelo' : 'visible'}`, async ({ page: p }) => {
        await grupo(p);
        const inicio = pantalla === 'Inicio';
        if (!inicio) {
          await ir(p, viaje);
          await expect(fila(p)).toContainText('Hoy 11:30 · Louvre');
        }
        const lecturas = await p.evaluateHandle(async ({ id, inicio, tarde }) => {
          const ruta = '/src/api/index.ts';
          const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
          const almacen = '/src/api/storage.ts';
          const store = await import(/* @vite-ignore */ almacen) as typeof import('../src/api/storage');
          const a = store.loadSession()!;
          const leer = api.getItinerario;
          const b = 'cuenta-b';
          localStorage.setItem('payme.app.mock.username_propio.v1', JSON.stringify({
            [b]: { username: 'cuenta.b', changed_at: null },
          }));
          function pendiente() {
            let liberar!: () => void;
            const espera = new Promise<void>(resolve => { liberar = resolve; });
            return { espera, liberar, pedida: false, entregada: false };
          }
          const primera = pendiente();
          const segunda = pendiente();
          api.getItinerario = async (viajeId, signal) => {
            if (viajeId !== id) return leer(viajeId, signal);
            const esB = store.loadSession()?.principal_id === b;
            const lectura = esB ? segunda : primera;
            const plan = await leer(id);
            if (signal?.aborted) return plan;
            lectura.pedida = true;
            // Una respuesta ya enviada puede llegar aunque se haya cancelado la lectura.
            if (esB || tarde) await lectura.espera;
            lectura.entregada = true;
            return esB ? { en_inicio: inicio, items: [{ ...plan.items[0]!, titulo: 'Paseo nuevo', lugar: null,
              realizado: false, puedo_editar: false }] } : plan;
          };
          return {
            primera, segunda,
            cambiar: (otra: boolean) => store.saveSession({ ...a, principal_id: b,
              family_id: otra ? 'familia-sintetica-b' : a.family_id, user: { ...a.user!, id: b } }),
          };
        }, { id: viaje.split('/').pop()!, inicio, tarde });
        if (inicio) await ir(p, '/home');
        else await fila(p).click();
        await expect.poll(() => lecturas.evaluate(l => l.primera.pedida)).toBe(true);
        const plan = p.locator('.plan-hoy, .iti-scroll');
        const casilla = plan.getByRole('checkbox');
        const interruptor = plan.getByRole('switch');
        const acciones = plan.getByRole('button', { name: /^(Editar|Borrar)$/ });
        if (!tarde) {
          await expect(plan).toContainText('Desayuno');
          if (inicio) await expect(casilla.first()).toBeChecked();
          else {
            await expect(interruptor).toBeChecked();
            await expect(acciones).toHaveCount(2);
          }
        }
        await lecturas.evaluate((l, otra) => l.cambiar(otra), familia === 'otra familia');
        const sinPlanAnterior = async () => {
          await expect(p.locator('.plan-hoy, .iti-item, .iti-ajustes')).toHaveCount(0);
          await expect(p.getByText('Desayuno', { exact: true })).toHaveCount(0);
          await expect(casilla).toHaveCount(0);
          await expect(interruptor).toHaveCount(0);
          await expect(acciones).toHaveCount(0);
        };
        await sinPlanAnterior();
        // GuiaProvider vuelve al detalle incluso si sólo cambia la persona.
        if (!inicio) {
          await fila(p).click();
          await expect(p.locator('.iti-scroll [role="status"]')).toBeVisible();
        }
        await expect.poll(() => lecturas.evaluate(l => l.segunda.pedida)).toBe(true);
        if (tarde) {
          await lecturas.evaluate(l => l.primera.liberar());
          await expect.poll(() => lecturas.evaluate(l => l.primera.entregada)).toBe(true);
          await p.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          await sinPlanAnterior();
        }
        await lecturas.evaluate(l => l.segunda.liberar());
        await expect(plan).toContainText('Paseo nuevo');
        await expect(plan).not.toContainText('Desayuno');
        await expect(inicio ? casilla : interruptor).toBeVisible();
        await expect(inicio ? casilla : interruptor).not.toBeChecked();
        await expect(acciones).toHaveCount(0);
      });
    }
  }
}

test('Inicio desmarca y reemplaza el plan completo con la respuesta', async ({ page: p }) => {
  await grupo(p);
  const pedidos = await p.evaluateHandle(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const marcar = api.marcarActividad;
    const enviados: object[] = [];
    api.marcarActividad = async (id, item, realizado, reloj, signal) => {
      enviados.push({ realizado, ...reloj });
      const plan = await marcar(id, item, realizado, reloj, signal);
      return { ...plan, items: plan.items.map(a => a.titulo === 'Paseo' ? { ...a, titulo: 'Paseo actualizado' } : a) };
    };
    return enviados;
  });
  await ir(p, '/home');
  const hoy = p.locator('.plan-hoy');
  const desayuno = hoy.getByRole('checkbox', { name: /Desayuno/ });
  await expect(desayuno).toBeChecked();
  await desayuno.click();
  await expect(hoy).toContainText('Paseo actualizado');
  await expect(desayuno).not.toBeChecked();
  expect(await pedidos.jsonValue()).toEqual([{ realizado: false, fecha_local: '2026-10-05', hora_local: '11:30' }]);
});

test('Inicio cambia de día antes de enviar y no marca el día anterior', async ({ page: p }) => {
  await grupo(p);
  const envios = await p.evaluateHandle(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const contador = { total: 0 };
    const marcar = api.marcarActividad;
    api.marcarActividad = (...args) => { contador.total++; return marcar(...args); };
    return contador;
  });
  await ir(p, '/home');
  const hoy = p.locator('.plan-hoy');
  const anterior = hoy.getByRole('checkbox', { name: /Louvre/ });
  await expect(anterior).toBeVisible();
  await p.clock.setFixedTime(new Date(2026, 9, 6, 0, 1));
  await anterior.click();
  await expect(hoy.getByRole('checkbox')).toHaveCount(1);
  await expect(hoy).toContainText('Mañana en tren');
  expect(await envios.jsonValue()).toEqual({ total: 0 });
});

for (const estado of [403, 404]) {
  test(`Inicio oculta el plan ante un ${estado} al marcar`, async ({ page: p }) => {
    await grupo(p);
    await p.evaluate(async status => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const mock = '/src/api/mock/mockApi.ts';
      const { MockApiError } = await import(/* @vite-ignore */ mock) as typeof import('../src/api/mock/mockApi');
      if (status === 403) {
        api.marcarActividad = async () => { throw new MockApiError(403, 'user_suspended'); };
      } else {
        const viajes = '/src/api/mock/viajes.ts';
        const { viajeDelPlan } = await import(/* @vite-ignore */ viajes) as typeof import('../src/api/mock/viajes');
        const marcar = api.marcarActividad;
        api.marcarActividad = (id, item, ...resto) => {
          // Otro integrante borró la actividad mientras la vista seguía abierta.
          const v = viajeDelPlan(id);
          v.itinerario = v.itinerario?.filter(a => a.id !== item);
          return marcar(id, item, ...resto);
        };
      }
    }, estado);
    await ir(p, '/home');
    const hoy = p.locator('.plan-hoy');
    await hoy.getByRole('checkbox', { name: /Louvre/ }).click();
    await expect(p.getByText('No pude guardarlo. Prueba de nuevo.')).toBeVisible();
    await expect(hoy).toHaveCount(0);
    await expect(p.locator('.viaje-burbuja').filter({ hasText: 'París' })).toBeVisible();
  });
}

// La clave de GuiaProvider también remonta el conjunto. Se fijan por separado las
// dos defensas locales que esa protección exterior podría enmascarar en el navegador.
for (const [archivo, componente, campos] of [
  ['HomeScreen.tsx', 'ViajesAbiertosEnInicio', 'session?.principal_id, session?.family_id'],
  ['viajes/ViajeScreen.tsx', 'Itinerario', 'viajeId, session?.principal_id, session?.family_id'],
] as const) {
  test('Cambio de cuenta en la clave local de ' + componente, async () => {
    const { readFileSync } = await import('node:fs');
    const { parsear, elementosJsx, expresionDe, atributo } = await import('../src/arnes/jsxGuardas');
    const fuente = parsear({ [archivo]: readFileSync('src/screens/' + archivo, 'utf8') })[archivo]!;
    const sitios = elementosJsx(fuente, fuente).filter(s => s.tag === componente);
    expect(sitios).toHaveLength(1);
    expect(expresionDe(atributo(sitios[0]!, 'key'), fuente)?.replace(/\s/g, ''))
      .toBe(`JSON.stringify([${campos}])`.replace(/\s/g, ''));
  });
}

for (const idioma of ['es', 'en']) for (const width of [320, 390]) {
  test('C413 · acceso directo, error y reintento · ' + idioma + ' ' + width, async ({ page: p }, info) => {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await iniciar(p, idioma === 'en');
    await ir(p, viaje);
    await configurar(p);
    const entrada = p.locator('.iti-vacio');
    await expect(entrada).toBeVisible();
    const foto = async (escena: string) => {
      await p.evaluate(() => document.fonts.ready.then(() => true));
      expect(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll('.scroll,.iti-editor,.state-error')]
        .every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
      await p.screenshot({ path: info.outputPath('C413-' + idioma + '-' + width + '-' + escena + '.png'),
        animations: 'disabled', scale: 'css' });
    };
    await entrada.scrollIntoViewIfNeeded();
    await foto('configuracion');
    await p.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const leer = api.getItinerario;
      let falla = true;
      api.getItinerario = async (...args) => {
        if (falla) throw new Error('sin conexión');
        return leer(...args);
      };
      window.addEventListener('recuperar', () => { falla = false; }, { once: true });
    });
    await entrada.click();
    const reintentar = p.getByRole('button', { name: idioma === 'en' ? 'Retry' : 'Reintentar' });
    await expect(reintentar).toBeVisible();
    await foto('error');
    await p.evaluate(() => { dispatchEvent(new Event('recuperar')); });
    await reintentar.click();
    const fecha = p.locator('.iti-editor input[type=date]');
    await expect(fecha).toHaveValue('2026-10-05');
    await foto('formulario');
    await atras(p);
    await expect(p.getByRole('switch')).toBeVisible();
    await atras(p);
    await entrada.click();
    await expect(fecha).toBeVisible();
  });
}

for (const hoy of ['2026-09-27', '2026-10-20']) {
  test('C413 · fecha propuesta fuera del viaje · ' + hoy, async ({ page: p }) => {
    await iniciar(p);
    await p.clock.setFixedTime(new Date(hoy + 'T12:00:00'));
    await ir(p, viaje);
    await configurar(p);
    await p.locator('.iti-vacio').click();
    await expect(p.locator('.iti-editor input[type=date]')).toHaveValue('2026-10-05');
  });
}

for (const accion of ['Editar', 'Borrar']) {
  test('C413 · 404 al intentar ' + accion, async ({ page: p }) => {
    await grupo(p);
    await ir(p, viaje);
    await expect(fila(p)).toContainText('Louvre');
    await fila(p).click();
    await p.locator('.iti-edicion').getByText(accion).click();
    await p.evaluate(async () => {
      const ruta = '/src/api/mock/viajes.ts';
      const { viajeDelPlan, VIAJES_SEMILLA } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/viajes');
      const v = viajeDelPlan(VIAJES_SEMILLA.cancun);
      v.itinerario = v.itinerario?.filter(a => a.titulo !== 'Desayuno');
    });
    if (accion === 'Editar') await p.locator('.iti-editor').getByText('Guardar').click();
    else await p.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click();
    await expect(p.getByText('Ya no estaba', { exact: true })).toBeVisible();
    await expect(p.locator('.iti-item')).toHaveCount(4);
    await expect(p.locator('.iti-item').filter({ hasText: 'Desayuno' })).toHaveCount(0);
  });
}

for (const caso of ['guardada', 'distinta', '500', 'sin lectura'] as const) {
  test('C413 · alta con respuesta perdida o rechazo · ' + caso, async ({ page: p }) => {
    await grupo(p);
    await ir(p, viaje);
    await fila(p).click();
    await p.getByRole('button', { name: 'Agregar actividad' }).click();
    const editor = p.locator('.iti-editor');
    await editor.getByLabel('Actividad').fill('Biblioteca');
    await p.evaluate(async caso => {
      const ruta = '/src/api/index.ts', http = '/src/api/http.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
      const { HttpNetworkError, HttpError } = await import(/* @vite-ignore */ http) as typeof import('../src/api/http');
      const { guardarActividad, getItinerario } = api;
      api.guardarActividad = async (id, item, campos, signal) => {
        await guardarActividad(id, item, { ...campos, notas: 'Otra persona' }, signal);
        if (caso !== 'distinta') await guardarActividad(id, item, campos, signal);
        api.getItinerario = async (...args) => {
          document.body.dataset.relectura = 'pendiente';
          await new Promise<void>(ok => window.addEventListener('leer-plan', () => ok(), { once: true }));
          if (caso === 'sin lectura') throw new HttpNetworkError(null);
          return getItinerario(...args);
        };
        if (caso === '500') throw new HttpError(500, null);
        throw new HttpNetworkError(null);
      };
    }, caso);
    const guardar = editor.getByText('Guardar');
    await guardar.click();
    if (caso !== '500') {
      await expect(p.locator('body')).toHaveAttribute('data-relectura', 'pendiente');
      await expect(guardar).toBeDisabled();
      await p.evaluate(() => { dispatchEvent(new Event('leer-plan')); });
    }
    if (caso === 'guardada') {
      await expect(editor).toHaveCount(0);
      const altas = p.locator('.iti-item').filter({ hasText: 'Biblioteca' });
      await expect(altas).toHaveCount(2);
      await expect(altas.filter({ hasNotText: 'Otra persona' })).toHaveCount(1);
    } else {
      await expect(p.getByText('No pude guardarlo. Prueba de nuevo.')).toBeVisible();
      await expect(editor.getByLabel('Actividad')).toHaveValue('Biblioteca');
      await expect(guardar).toBeEnabled();
      if (caso === '500') await expect(p.locator('body')).not.toHaveAttribute('data-relectura', 'pendiente');
      if (caso === 'distinta') {
        await editor.getByRole('button', { name: 'Cancelar' }).click();
        const otra = p.locator('.iti-item').filter({ hasText: 'Biblioteca' });
        await expect(otra).toHaveCount(1);
        await expect(otra).toContainText('Otra persona');
      }
    }
  });
}
