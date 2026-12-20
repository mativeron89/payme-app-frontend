import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * D245 · D244 · la fachada real contra el dueño: `viaje_version` en TODAS las
 * rutas que devuelven `viaje` (el decodificador sólo acepta esa forma; hoy la 5,
 * App Backend 2.177.0, también en las de ticket), el gasto a mano y la foto de un miembro, con sus rutas exactas.
 */
class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });

const { saveSession, loadSession } = await import('./storage');
const { api, IS_MOCK } = await import('./index');
const { aplicarConfigViajes, reiniciarViajesParaTests, CONTRATO_VIAJES } = await import('./viajes');

const VIAJE = '0e000000-0000-4000-8000-000000000001';
const persona = { first_name: 'Yo', last_name: null, username: null, eliminada: false };
const viaje = {
  destino_pais: null, moneda: 'MXN', monedas: [], dias_antes_en_inicio: 30,
  id: VIAJE, nombre: 'Cancún', fecha_desde: null, fecha_hasta: null, estado: 'abierto', creado_en: null, mi_miembro_id: 'm1',
  miembros: [{ id: 'm1', ...persona, es_yo: true, monedas: [], puedo_quitar: false, balance_cents: 0, falta_elegir: 0, has_avatar: false, pagado_cents: 0 }],
  invitados: [], mi_balance_cents: 0, gasto_del_grupo_cents: 0, tickets: [], sin_repartir: [], transferencias: [],
  transferencias_pendientes: 0, color: 'azul', has_photo: true,
  hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null,
  notas: { escribieron: 1, total: 1, nuevo: false },
};
// D290 · el pizarrón: mi apartado con una nota y una lista.
const NOTA = '0e000000-0000-4000-8000-0000000000a1';
const LISTA = '0e000000-0000-4000-8000-0000000000a2';
const ITEM = '0e000000-0000-4000-8000-0000000000a3';
const miApartado = {
  miembro_id: 'm1', ...persona, has_avatar: false, es_yo: true, actualizado_en: '2026-10-12T03:00:00.000Z',
  entradas: [
    { id: NOTA, tipo: 'nota', texto: 'El sábado reservo la lancha', version: 1, creado_en: '2026-10-12T03:00:00.000Z',
      actualizado_en: '2026-10-12T03:00:00.000Z' },
    { id: LISTA, tipo: 'lista', titulo: 'Para llevar', items: [{ id: ITEM, texto: 'Gorra', tildado: true }], version: 2,
      creado_en: '2026-10-11T03:00:00.000Z', actualizado_en: '2026-10-11T03:00:00.000Z' },
  ],
};
const limites = { entradas_por_miembro: 20, caracteres_nota: 500, items_por_lista: 30, caracteres_item: 80, caracteres_titulo: 80 };
const pizarron = { viaje_id: VIAJE, nombre: 'Cancún', estado: 'abierto', cerrado_en: null, editable: true, total: 1,
  escribieron: 1, limites, apartados: [miApartado] };
const enLista = { destino_pais: null, moneda: 'MXN', monedas: [], id: VIAJE, nombre: 'Cancún', fecha_desde: null, fecha_hasta: null, estado: 'abierto', personas: 1,
  mi_balance_cents: 0, transferencias_pendientes: null, consumiste_cents: null, terminado_en: null, color: null, has_photo: false,
  hora_cierre: '23:59', dias_antes_en_inicio: 30 };
const foto = { revision: 'c0000000-0000-4000-8000-0000000000ab', width: 512, height: 512, updated_at: '2026-10-10T03:00:00.000Z' };
const ticket = {
  moneda: 'MXN',
  id: 't', lugar: 'Taxi', tipo_lugar: 'otro', fecha_ticket: null, hora_ticket: null, cargado_en: null, forma: 'iguales',
  monto_cents: 5000, pagado_por: 'm1', pagaste_tu: true, pagadores: [{ miembro_id: 'm1', monto_cents: 5000 }],
  items: [{ id: 'i', name: 'Taxi', price_cents: 5000, quantity: 1, line_cents: 5000, remaining_bps: 0, my_bps: 0, my_amount_cents: 0 }],
  personas: [{ miembro_id: 'm1', ya_eligio: true, presente: true }],
  te_toca_cents: 5000, sin_repartir_cents: 0, puedo_elegir: false, puedo_marcar_presentes: true, personal: false,
  servicio_cents: 0, descuentos_cents: 0, iva_aparte_cents: 0, total_cents: 5000, te_toca_platos_cents: 5000, puedo_corregir: true,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let pedidos: Array<{ method: string; url: URL; body: unknown }> = [];

beforeEach(() => {
  expect(IS_MOCK).toBe(false);
  saveSession({
    access_token: 'a', refresh_token: 'r', family_id: 'family-viajes', principal_id: 'user-viajes',
    user: { id: 'user-viajes', payme_id: 'payme_mx_viajes', email: 'viajes@example.com', first_name: 'Yo', last_name: 'Prueba' },
  });
  aplicarConfigViajes({ features: { viajes: { supported: true, enabled: true } } });
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    pedidos.push({ method: init?.method ?? 'GET', url, body });
    if (url.pathname.endsWith('/cierre')) return json({ contract: CONTRATO_VIAJES, tipos_de_cambio: [],
      vista_previa: { todos_eligieron: true, tickets: 0, asignaciones: [], balances: [], transferencias: [] } });
    if (url.pathname.endsWith('/gastos')) return json({ contract: CONTRATO_VIAJES, ticket, ya_cargado: null }, 201);
    if (url.pathname.endsWith('/resumen')) return json({ contract: CONTRATO_VIAJES, resumen: {
      viaje_id: VIAJE, nombre: 'Viaje', fecha_desde: null, fecha_hasta: null, personas: 1, consumiste_cents: 0,
      pagaste_en_tickets_cents: 0, te_transfirieron_cents: 0, transferiste_cents: 0, por_tipo_de_lugar: [], lugares: [],
    } });
    // D263 · las rutas de ticket (menos eliminar, que devuelve el viaje).
    if (url.pathname.endsWith('/tickets') && init?.method === 'POST') return json({ contract: CONTRATO_VIAJES, ticket, ya_cargado: null }, 201);
    if (/\/tickets\/[^/]+(\/(seleccion|presentes))?$/.test(url.pathname) && init?.method !== 'DELETE') {
      return json({ contract: CONTRATO_VIAJES, ticket });
    }
    if (url.pathname.endsWith('/avatar')) return json({ error: 'avatar_not_found' }, 404);
    // D290 · el pizarrón y sus escrituras.
    if (url.pathname.endsWith('/notas') && (init?.method ?? 'GET') === 'GET') return json({ contract: CONTRATO_VIAJES, pizarron });
    if (url.pathname.endsWith('/notas') && init?.method === 'POST') {
      return json({ contract: CONTRATO_VIAJES, entrada_id: NOTA, apartado: miApartado }, 201);
    }
    if (url.pathname.includes('/notas/')) return json({ contract: CONTRATO_VIAJES, apartado: miApartado });
    if (url.pathname.endsWith('/foto') && init?.method === 'PUT') return json({ foto }, 201);
    if (url.pathname.endsWith('/foto') && init?.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/foto')) return json({ error: 'viaje_photo_not_found' }, 404);
    if (url.pathname === '/api/viajes' && (init?.method ?? 'GET') === 'GET') {
      return json({ contract: CONTRATO_VIAJES, viajes: [enLista], counts: { abiertos: 1, cerrados: 0 } });
    }
    if (url.pathname === `/api/viajes/${VIAJE}` && init?.method === 'GET') {
      return json({ contract: CONTRATO_VIAJES, viaje: { ...viaje, itinerario: { total: 0 }, dias_antes_en_inicio: 15,
        miembros: viaje.miembros.map((m) => ({ ...m, puedo_quitar: false })) } });
    }
    if (url.pathname.endsWith('/mi-anticipacion')) return json({ contract: CONTRATO_VIAJES, dias_antes_en_inicio: 7 });
    if (url.pathname.endsWith('/quitar')) return json({ contract: CONTRATO_VIAJES, viaje_id: VIAJE, miembro_id: 'm/2', estado: 'salio' });
    return json({ contract: CONTRATO_VIAJES, viaje });
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  reiniciarViajesParaTests();
});

describe('fachada real · Viajes con App Backend 2.227.0', () => {
  it('negocia la hoja una sola vez y envía sólo las tasas como texto, sin lista en pesos', async () => {
    expect((await api.getCierreDeViaje(VIAJE)).tipos_de_cambio).toEqual([]);
    const tipos = [{ moneda: 'EUR', tasa: '21.3959' }, { moneda: 'USD', tasa: '17.829917' }];
    await api.cerrarViaje(VIAJE, tipos);
    await api.cerrarViaje(VIAJE, []);
    await api.cerrarViaje(VIAJE);
    expect(pedidos.map(p => [p.method, p.url.pathname + p.url.search, p.body])).toEqual([
      ['GET', `/api/viajes/${VIAJE}/cierre?viaje_version=15`, undefined],
      ['POST', `/api/viajes/${VIAJE}/cerrar?viaje_version=15`, { tipos_de_cambio: tipos }],
      ['POST', `/api/viajes/${VIAJE}/cerrar?viaje_version=15`, undefined],
      ['POST', `/api/viajes/${VIAJE}/cerrar?viaje_version=15`, undefined],
    ]);
  });

  it('🔴 D256 · la lista, el detalle y las escrituras negocian su versión exacta', async () => {
    const v = await api.getViaje(VIAJE);
    expect(v).toMatchObject({ color: 'azul', has_photo: true });
    await api.crearViaje({ nombre: 'Cancún', fecha_desde: null, fecha_hasta: null, miembros: [], idempotency_key: 'clave-de-prueba-1' });
    await api.aceptarViaje(VIAJE);
    await api.cerrarViaje(VIAJE);
    await api.editarViaje(VIAJE, { color: 'verde' });
    const l = await api.getViajes('abiertos');
    expect(l.viajes[0]).toMatchObject({ color: null, has_photo: false });
    expect(pedidos.map((p) => `${p.method} ${p.url.pathname}`)).toEqual([
      `GET /api/viajes/${VIAJE}`, 'POST /api/viajes', `POST /api/viajes/${VIAJE}/aceptar`, `POST /api/viajes/${VIAJE}/cerrar`,
      `PATCH /api/viajes/${VIAJE}`, 'GET /api/viajes',
    ]);
    expect(pedidos.map((p) => p.url.searchParams.getAll('viaje_version')))
      .toEqual([['16'], ['15'], ['15'], ['15'], ['15'], ['15']]);
    expect(pedidos.at(-1)!.url.searchParams.getAll('estado')).toEqual(['abiertos']);
  });

  it('la anticipación es de la sesión y quitar usa el id público de la fila, sin versión ni cuerpo', async () => {
    expect(await api.actualizarAnticipacion(VIAJE, 7)).toBe(7);
    await api.quitarMiembro(VIAJE, 'm/2');
    expect(pedidos.map(({ method, url, body }) => [method, url.pathname + url.search, body])).toEqual([
      ['PUT', `/api/viajes/${VIAJE}/mi-anticipacion`, { dias_antes_en_inicio: 7 }],
      ['POST', `/api/viajes/${VIAJE}/miembros/m%2F2/quitar`, undefined],
    ]);
  });

  it('🔴 D255 · editar manda sólo lo que cambia, con `null` para borrar', async () => {
    await api.editarViaje(VIAJE, { nombre: 'Cancún 2027', fecha_hasta: null, color: null });
    expect(pedidos[0]!.method).toBe('PATCH');
    expect(pedidos[0]!.body).toEqual({ nombre: 'Cancún 2027', fecha_hasta: null, color: null });
  });

  it('🔴 D279 · la hora de cierre viaja tal cual al crear y al editar, y el viaje vuelve con las claves de la 8', async () => {
    const v = await api.crearViaje({ nombre: 'Puebla', fecha_desde: '2026-10-20', fecha_hasta: '2026-10-23',
      miembros: [{ user_id: 'u-2' }], idempotency_key: 'llave-de-prueba-1', hora_cierre: '18:30' });
    expect(pedidos[0]!.method).toBe('POST');
    expect(pedidos[0]!.body).toEqual({ nombre: 'Puebla', fecha_desde: '2026-10-20', fecha_hasta: '2026-10-23',
      miembros: [{ user_id: 'u-2' }], idempotency_key: 'llave-de-prueba-1', hora_cierre: '18:30' });
    expect(v).toMatchObject({ hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null });
    await api.editarViaje(VIAJE, { hora_cierre: '20:00' });
    expect(pedidos[1]!.method).toBe('PATCH');
    expect(pedidos[1]!.body).toEqual({ hora_cierre: '20:00' });
  });

  it.each([201, 200])('portada literal del dueño con UUID, HTTP %i', async status => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ foto }, status)));
    await expect(api.subirFotoDeViaje(VIAJE, new Blob(['x'], { type: 'image/jpeg' }))).resolves.toEqual(foto);
  });

  it('🔴 D255 · la foto: PUT multipart con el campo `foto`, DELETE y GET por su ruta', async () => {
    const archivo = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    await expect(api.subirFotoDeViaje('a/b', archivo)).resolves.toEqual(foto);
    expect(pedidos[0]!.method).toBe('PUT');
    expect(pedidos[0]!.url.pathname).toBe('/api/viajes/a%2Fb/foto');
    const form = pedidos[0]!.body as FormData;
    expect([...form.keys()]).toEqual(['foto']);
    await api.quitarFotoDeViaje(VIAJE, loadSession()!);
    expect(`${pedidos[1]!.method} ${pedidos[1]!.url.pathname}`).toBe(`DELETE /api/viajes/${VIAJE}/foto`);
    await expect(api.getFotoDeViaje(VIAJE, loadSession()!)).rejects.toThrow();
    expect(`${pedidos[2]!.method} ${pedidos[2]!.url.pathname}`).toBe(`GET /api/viajes/${VIAJE}/foto`);
    // Un tipo que el dueño no acepta no sale de la app.
    await expect(api.subirFotoDeViaje(VIAJE, new Blob(['x'], { type: 'image/gif' }))).rejects.toThrow('avatar_media_type_unsupported');
    expect(pedidos).toHaveLength(3);
  });

  it('🔴 D255-6 · quién pagó: sin pedirlo, el gasto no lleva `pagado_por`', async () => {
    const pedido = { descripcion: 'Taxi', monto_cents: 5000, presentes: ['m1'], idempotency_key: 'gasto-de-prueba-9' };
    await api.cargarGastoDeViaje(VIAJE, pedido);
    expect(pedidos[0]!.body).toEqual(pedido);
    expect(pedidos[0]!.body).not.toHaveProperty('pagado_por');
  });

  it.each(['0', '1'])('las rutas del ticket negocian la versión de Viajes y los recortes según la bandera %s', async bandera => {
    vi.stubEnv('VITE_TICKET_CROP_ENABLED', bandera);
    await api.cargarTicketDeViaje(VIAJE, {
      ocr_receipt: 'or1.x.y', idempotency_key: 'ticket-de-prueba-1', forma: 'iguales', tipo_lugar: 'otro', lugar: 'Taxi',
      fecha_ticket: null, hora_ticket: null, items: [{ name: 'Taxi', price_cents: 5000, quantity: 1 }],
    });
    await api.cargarGastoDeViaje(VIAJE, { descripcion: 'Taxi', monto_cents: 5000, presentes: ['m1'], idempotency_key: 'gasto-de-prueba-5' });
    const t = await api.getTicketDeViaje(VIAJE, 't');
    expect(t.pagadores).toEqual([{ miembro_id: 'm1', monto_cents: 5000 }]);
    await api.elegirEnTicketDeViaje(VIAJE, 't', { items: [], listo: true });
    await api.marcarPresentesEnTicket(VIAJE, 't', ['m1']);
    await api.corregirTicketDeViaje(VIAJE, 't', { descripcion: 'Taxi al hotel' });
    expect(pedidos.map((p) => `${p.method} ${p.url.pathname}`)).toEqual([
      `POST /api/viajes/${VIAJE}/tickets`, `POST /api/viajes/${VIAJE}/gastos`, `GET /api/viajes/${VIAJE}/tickets/t`,
      `PUT /api/viajes/${VIAJE}/tickets/t/seleccion`, `PUT /api/viajes/${VIAJE}/tickets/t/presentes`,
      `PATCH /api/viajes/${VIAJE}/tickets/t`,
    ]);
    for (const p of pedidos) expect(p.url.searchParams.getAll('viaje_version'), p.url.pathname).toEqual(['15']);
    await api.getResumenDeViaje(VIAJE);
    const resumen = pedidos.filter(p => p.url.pathname === `/api/viajes/${VIAJE}/resumen`);
    expect(resumen.map(p => p.url.searchParams.getAll('viaje_version'))).toEqual([['15']]);
    for (const p of pedidos) expect(p.url.searchParams.getAll('ticket_crop_version'), p.url.pathname)
      .toEqual(bandera === '1' ? ['1'] : []);
  });

  it('🔴 D276-2 · el ticket escaneado lleva `presentes` tal cual (lo que se ve, siempre)', async () => {
    const pedido = {
      ocr_receipt: 'or1.x.y', idempotency_key: 'ticket-de-prueba-2', forma: 'consumo' as const, tipo_lugar: 'otro' as const,
      lugar: 'Taxi', fecha_ticket: null, hora_ticket: null, items: [{ name: 'Taxi', price_cents: 5000, quantity: 1 }],
      presentes: ['m1'],
    };
    await api.cargarTicketDeViaje(VIAJE, pedido);
    expect(pedidos[0]!.body).toEqual(pedido);
  });

  it('🔴 D276-1 · la lista de ABIERTOS queda recordada para la cámara de Nueva; la de cerrados, no', async () => {
    const { viajesAbiertosRecordados, olvidarViajesAbiertosRecordados } = await import('./viajesDeHoy');
    olvidarViajesAbiertosRecordados();
    // La de cerrados, bien formada (se decodifica): aun así no se recuerda.
    const cerrado = { ...enLista, estado: 'cerrado', mi_balance_cents: null, consumiste_cents: 0, terminado_en: '2026-10-01T00:00:00.000Z' };
    const fetchDeSiempre = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.searchParams.get('estado') === 'cerrados') {
        return json({ contract: CONTRATO_VIAJES, viajes: [cerrado], counts: { abiertos: 0, cerrados: 1 } });
      }
      return fetchDeSiempre(input, init);
    }));
    expect((await api.getViajes('cerrados')).viajes).toHaveLength(1);
    expect(viajesAbiertosRecordados()).toBeNull();
    await api.getViajes('abiertos');
    expect(viajesAbiertosRecordados()).toEqual([{ id: VIAJE, nombre: 'Cancún', estado: 'abierto', fecha_desde: null, fecha_hasta: null }]);
    olvidarViajesAbiertosRecordados();
  });

  it('🔴 D263 · el gasto con varios lleva `pagadores` tal cual, sin `pagado_por`', async () => {
    const otro = { ...ticket, pagadores: [{ miembro_id: 'm1', monto_cents: 3000 }, { miembro_id: 'm2', monto_cents: 2000 }] };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      pedidos.push({ method: init?.method ?? 'GET', url: new URL(String(input), 'http://localhost'), body: JSON.parse(String(init?.body)) });
      return json({ contract: CONTRATO_VIAJES, ticket: otro, ya_cargado: null }, 201);
    }));
    const pedido = { descripcion: 'Taxi', monto_cents: 5000, presentes: ['m1'], idempotency_key: 'gasto-de-prueba-6',
      pagadores: [{ miembro_id: 'm1', monto_cents: 3000 }, { miembro_id: 'm2', monto_cents: 2000 }] };
    expect((await api.cargarGastoDeViaje(VIAJE, pedido)).pagadores).toEqual(otro.pagadores);
    expect(pedidos[0]!.body).toEqual(pedido);
    expect(pedidos[0]!.body).not.toHaveProperty('pagado_por');
  });

  it('D244 · el gasto a mano va a `POST /api/viajes/:id/gastos` con el cuerpo exacto', async () => {
    const pedido = { descripcion: 'Taxi', monto_cents: 5000, presentes: ['m1'], idempotency_key: 'gasto-de-prueba-1' };
    const t = await api.cargarGastoDeViaje(VIAJE, pedido);
    expect(t.monto_cents).toBe(5000);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.method).toBe('POST');
    expect(pedidos[0]!.url.pathname).toBe(`/api/viajes/${VIAJE}/gastos`);
    expect(pedidos[0]!.body).toEqual(pedido);
  });

  it('D245 · la foto de un miembro, por su ruta, y el 404 no se convierte en foto', async () => {
    const sesion = loadSession()!;
    await expect(api.getAvatarDeMiembroDeViaje(VIAJE, 'm/1', sesion)).rejects.toThrow();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.url.pathname).toBe(`/api/viajes/${VIAJE}/miembros/m%2F1/avatar`);
  });

  it('🔴 D255-8 · «Agregar miembros» va a `POST /api/viajes/:id/miembros?viaje_version=15` con sólo `{ miembros }`', async () => {
    const v = await api.invitarAlViaje(VIAJE, [{ user_id: 'c1000000-0000-4000-8000-000000000001' }, { username: 'leo.paz' }]);
    expect(v.id).toBe(VIAJE);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.method).toBe('POST');
    expect(pedidos[0]!.url.pathname).toBe(`/api/viajes/${VIAJE}/miembros`);
    expect(pedidos[0]!.url.searchParams.getAll('viaje_version')).toEqual(['15']);
    expect(pedidos[0]!.body).toEqual({ miembros: [{ user_id: 'c1000000-0000-4000-8000-000000000001' }, { username: 'leo.paz' }] });
  });

  it('🔴 D256 · eliminar va a `DELETE /api/viajes/:id/tickets/:tid?viaje_version=15`, sin cuerpo, y devuelve el viaje', async () => {
    const v = await api.eliminarTicketDeViaje('a/b', 't/1');
    expect(v.id).toBe(VIAJE);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.method).toBe('DELETE');
    expect(pedidos[0]!.url.pathname).toBe('/api/viajes/a%2Fb/tickets/t%2F1');
    expect(pedidos[0]!.url.searchParams.getAll('viaje_version')).toEqual(['15']);
    expect([...pedidos[0]!.url.searchParams.keys()]).toEqual(['viaje_version']);
    expect(pedidos[0]!.body).toBeUndefined();
  });

  it('🔴 D278-3 · corregir va a `PATCH /api/viajes/:id/tickets/:tid?viaje_version=15` con el pedido tal cual', async () => {
    const pedido = { lugar: 'Matambre', items: [{ id: 'i', name: 'Taxi', price_cents: 6000, quantity: 1 }, { name: 'Propina', price_cents: 500, quantity: 1 }],
      pagadores: [{ miembro_id: 'm1', monto_cents: 6500 }] };
    const t = await api.corregirTicketDeViaje('a/b', 't/1', pedido);
    expect(t.puedo_corregir).toBe(true);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.method).toBe('PATCH');
    expect(pedidos[0]!.url.pathname).toBe('/api/viajes/a%2Fb/tickets/t%2F1');
    expect(pedidos[0]!.url.searchParams.getAll('viaje_version')).toEqual(['15']);
    expect([...pedidos[0]!.url.searchParams.keys()]).toEqual(['viaje_version']);
    expect(pedidos[0]!.body).toEqual(pedido);
  });

  it('🔴 D278-3 · la respuesta del PATCH sin `puedo_corregir` (la forma de la 9) no se acepta', async () => {
    const { puedo_corregir: _, ...de9 } = ticket;
    vi.stubGlobal('fetch', vi.fn(async () => json({ contract: CONTRATO_VIAJES, ticket: de9 })));
    await expect(api.corregirTicketDeViaje(VIAJE, 't', { lugar: null })).rejects.toThrow();
  });

  it('🔴 D290 · el pizarrón y sus escrituras: rutas exactas, cuerpos tal cual y SIN `viaje_version`', async () => {
    const p = await api.getNotasDeViaje(VIAJE);
    expect(p.apartados[0]!.entradas.map((e) => e.tipo)).toEqual(['nota', 'lista']);
    const alta = await api.crearNotaDeViaje(VIAJE, { idempotency_key: 'nota-de-prueba-1', tipo: 'nota', texto: 'Hola' });
    expect(alta.entrada_id).toBe(NOTA);
    await api.crearNotaDeViaje(VIAJE, { idempotency_key: 'lista-de-prueba-1', tipo: 'lista', titulo: 'Súper', items: [{ texto: 'Hielo' }] });
    await api.editarNotaDeViaje(VIAJE, NOTA, { version: 1, texto: 'Chau' });
    await api.editarNotaDeViaje(VIAJE, LISTA, { version: 2, titulo: 'Para llevar', items: [{ id: ITEM, texto: 'Gorra' }, { texto: 'Toalla' }] });
    await api.borrarNotaDeViaje(VIAJE, NOTA, 3);
    await api.tildarItemDeNota(VIAJE, LISTA, ITEM, false);
    await api.ordenarNotasDeViaje(VIAJE, [LISTA, NOTA]);
    expect(pedidos.map((x) => `${x.method} ${x.url.pathname}${x.url.search}`)).toEqual([
      `GET /api/viajes/${VIAJE}/notas`, `POST /api/viajes/${VIAJE}/notas`, `POST /api/viajes/${VIAJE}/notas`,
      `PATCH /api/viajes/${VIAJE}/notas/${NOTA}`, `PATCH /api/viajes/${VIAJE}/notas/${LISTA}`,
      `DELETE /api/viajes/${VIAJE}/notas/${NOTA}?version=3`, `PUT /api/viajes/${VIAJE}/notas/${LISTA}/items/${ITEM}`,
      `PUT /api/viajes/${VIAJE}/notas/orden`,
    ]);
    expect(pedidos.map((x) => x.body)).toEqual([
      undefined,
      { idempotency_key: 'nota-de-prueba-1', tipo: 'nota', texto: 'Hola' },
      { idempotency_key: 'lista-de-prueba-1', tipo: 'lista', titulo: 'Súper', items: [{ texto: 'Hielo' }] },
      { version: 1, texto: 'Chau' },
      { version: 2, titulo: 'Para llevar', items: [{ id: ITEM, texto: 'Gorra' }, { texto: 'Toalla' }] },
      undefined,
      { tildado: false },
      { ids: [LISTA, NOTA] },
    ]);
    for (const x of pedidos) expect(x.url.searchParams.getAll('viaje_version'), x.url.pathname).toEqual([]);
  });

  it('🔴 D290 · una respuesta de escritura que no trae MI apartado, o un alta cuya entrada no está, no se acepta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ contract: CONTRATO_VIAJES, apartado: { ...miApartado, es_yo: false } })));
    await expect(api.tildarItemDeNota(VIAJE, LISTA, ITEM, true)).rejects.toThrow();
    vi.stubGlobal('fetch', vi.fn(async () => json({ contract: CONTRATO_VIAJES, entrada_id: 'otra', apartado: miApartado }, 201)));
    await expect(api.crearNotaDeViaje(VIAJE, { idempotency_key: 'nota-de-prueba-2', tipo: 'nota', texto: 'x' })).rejects.toThrow();
  });

  it('D255-8 · el id del viaje va codificado en la ruta de «Agregar miembros»', async () => {
    await api.invitarAlViaje('a/b', [{ username: 'leo.paz' }]);
    expect(pedidos[0]!.url.pathname).toBe('/api/viajes/a%2Fb/miembros');
  });

  it('con Viajes apagado no se pide nada', async () => {
    aplicarConfigViajes({ features: { viajes: { supported: true, enabled: false } } });
    await expect(api.cargarGastoDeViaje(VIAJE, { descripcion: 'x', monto_cents: 1, presentes: ['m1'], idempotency_key: 'gasto-de-prueba-2' }))
      .rejects.toThrow('viajes_not_available');
    await expect(api.getAvatarDeMiembroDeViaje(VIAJE, 'm1', loadSession()!)).rejects.toThrow('viajes_not_available');
    await expect(api.invitarAlViaje(VIAJE, [{ username: 'leo.paz' }])).rejects.toThrow('viajes_not_available');
    await expect(api.editarViaje(VIAJE, { color: 'azul' })).rejects.toThrow('viajes_not_available');
    await expect(api.subirFotoDeViaje(VIAJE, new Blob(['x'], { type: 'image/jpeg' }))).rejects.toThrow('viajes_not_available');
    await expect(api.quitarFotoDeViaje(VIAJE, loadSession()!)).rejects.toThrow('viajes_not_available');
    await expect(api.getFotoDeViaje(VIAJE, loadSession()!)).rejects.toThrow('viajes_not_available');
    await expect(api.eliminarTicketDeViaje(VIAJE, 't')).rejects.toThrow('viajes_not_available');
    await expect(api.corregirTicketDeViaje(VIAJE, 't', { lugar: 'x' })).rejects.toThrow('viajes_not_available');
    await expect(api.getNotasDeViaje(VIAJE)).rejects.toThrow('viajes_not_available');
    await expect(api.crearNotaDeViaje(VIAJE, { idempotency_key: 'nota-de-prueba-3', tipo: 'nota', texto: 'x' })).rejects.toThrow('viajes_not_available');
    await expect(api.tildarItemDeNota(VIAJE, LISTA, ITEM, true)).rejects.toThrow('viajes_not_available');
    expect(pedidos).toHaveLength(0);
  });
});
