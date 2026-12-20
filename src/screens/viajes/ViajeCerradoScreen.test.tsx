import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { FilaDeslizable } from '../../components/FilaDeslizable';
import { DesplegableMiembros, HojaModal, HojaSalirVista } from './ViajeScreen';
import { MockApiError } from '../../api/mock/mockApi';
import type { DetalleViaje, ResumenDeViaje } from '../../api/viajes';
import { traducir, type Idioma } from '../../i18n/idioma';
import { ViajeCerradoScreen, VistaDelViajeCerrado, destinoDelError, type CargaDeResumen } from './ViajeCerradoScreen';

/**
 * AF-VIAJES · 1s · el detalle de un viaje cerrado. Sólo lo propio (D240-17).
 * La vista es pura: se renderiza con cada carga y se mira el HTML.
 */

const nada = () => undefined;

function html(carga: CargaDeResumen, abiertos: string[] = [], idioma: Idioma = 'es', onSalir?: () => void): string {
  const t = (s: string, ...a: unknown[]) => traducir(s, idioma, ...a);
  return renderToStaticMarkup(
    <VistaDelViajeCerrado
      carga={carga}
      t={t}
      idioma={idioma}
      abiertos={new Set(abiertos)}
      onAlternar={nada}
      onReintentar={nada}
      onVerViajes={nada}
      onSalir={onSalir}
    />,
  );
}

const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

/** Los números del diseño (1s), con D181: sin «.00». */
const OAXACA: ResumenDeViaje = {
  viaje_id: 'oax', nombre: 'Oaxaca puente', fecha_desde: '2026-08-14', fecha_hasta: '2026-08-17', personas: 5,
  consumiste_cents: 286000, pagaste_en_tickets_cents: 340000, te_transfirieron_cents: 54000, transferiste_cents: 0,
  por_tipo_de_lugar: [
    { tipo_lugar: 'restaurante', monto_cents: 172000 },
    { tipo_lugar: 'bar', monto_cents: 64000 },
    { tipo_lugar: 'super', monto_cents: 50000 },
  ],
  lugares: [
    { ticket_id: 't1', lugar: null, tipo_lugar: 'restaurante', fecha_ticket: '2026-08-14', forma: 'iguales',
      moneda: 'MXN', pagaste_tu: false, mi_monto_cents: 48000, asignado_al_cierre_cents: 0, items: [] },
    { ticket_id: 't2', lugar: 'Tlayudas Libres', tipo_lugar: 'restaurante', fecha_ticket: '2026-08-15', forma: 'consumo',
      moneda: 'MXN', pagaste_tu: true, mi_monto_cents: 61000, asignado_al_cierre_cents: 0, items: [
        { name: 'Tlayuda', fraction_bps: 10000, amount_cents: 21000 },
        { name: 'Mezcal', fraction_bps: 10000, amount_cents: 26000 },
        { name: 'Chapulines', fraction_bps: 5000, amount_cents: 14000 },
      ] },
    { ticket_id: 't3', lugar: 'Mariscos', tipo_lugar: 'bar', fecha_ticket: null, forma: 'consumo',
      moneda: 'MXN', pagaste_tu: false, mi_monto_cents: 56500, asignado_al_cierre_cents: 56500, items: [] },
  ],
};

describe('AF-VIAJES · 1s · qué hace la pantalla con un error', () => {
  it('409 viaje_not_closed: el viaje todavía vive en su pantalla de abierto', () => {
    expect(destinoDelError(new MockApiError(409, 'viaje_not_closed', { estado: 'abierto' }))).toBe('abrir_viaje');
  });

  it('404: «ya no está disponible» (no existe o no soy miembro, n325)', () => {
    expect(destinoDelError(new MockApiError(404, 'viaje_not_found'))).toBe('no_disponible');
  });

  it('otro 409, un 5xx o la red caída: reintentar', () => {
    expect(destinoDelError(new MockApiError(409, 'viaje_closed'))).toBe('reintentar');
    expect(destinoDelError(new MockApiError(500, 'internal'))).toBe('reintentar');
    expect(destinoDelError(new Error('Failed to fetch'))).toBe('reintentar');
  });
});

describe('AF-VIAJES · 1s · el detalle', () => {
  const h = html({ estado: 'listo', resumen: OAXACA });
  const t = texto(h);

  it('título y «{fechas} · {n} personas · Cerrado»', () => {
    expect(h).toContain('<h1 class="title-card-title">Oaxaca puente</h1>');
    expect(t).toContain('14–17 ago · 5 personas · Cerrado');
  });

  it('el resumen: consumiste, pagaste y lo que te transfirieron', () => {
    expect(t).toContain('Consumiste $2,860 Pagaste en tickets $3,400 Te transfirieron $540');
  });

  it('«Transferiste» sólo si transferiste; «Te transfirieron» sólo si te transfirieron', () => {
    expect(t).not.toContain('Transferiste');
    const otro = texto(html({ estado: 'listo', resumen: { ...OAXACA, te_transfirieron_cents: 0, transferiste_cents: 12345 } }));
    expect(otro).toContain('Transferiste $123.45');
    expect(otro).not.toContain('Te transfirieron');
  });

  it('por tipo de lugar, en plural y con su barra', () => {
    expect(t).toContain('Por tipo de lugar Restaurantes $1,720 Bares $640 Súper $500');
    expect(h).toContain('style="width:60%"');
    expect(h).toContain('style="width:22%"');
    expect(h).toContain('style="width:17%"');
  });

  it('lugares visitados: cuántos, fecha corta, «Pagaste tú» y mi monto', () => {
    expect(t).toContain('Lugares visitados · 3');
    expect(t).toContain('Restaurante 14 ago $480');
    expect(t).toContain('Tlayudas Libres 15 ago · Pagaste tú $610');
  });

  it('un renglón con platos se despliega: cerrado, los platos quedan ocultos', () => {
    expect(h).toMatch(/<button type="button" class="vjd-lugar-cabeza" aria-expanded="false" aria-controls="vjd-items-t2">/);
    expect(h).toMatch(/<ul id="vjd-items-t2" class="vjd-items" hidden="">/);
  });

  it('desplegado: cada plato con su monto y la porción cuando no es entero', () => {
    const abierto = html({ estado: 'listo', resumen: OAXACA }, ['t2']);
    expect(abierto).toContain('aria-expanded="true"');
    expect(abierto).toMatch(/<ul id="vjd-items-t2" class="vjd-items">/);
    const a = texto(abierto);
    expect(a).toContain('Tlayuda $210 Mezcal $260 Chapulines · ½ $140');
    expect(a).not.toContain('Tlayuda · ');
  });

  it('un renglón sin platos no es un botón', () => {
    expect(h).not.toContain('aria-controls="vjd-items-t1"');
    expect(h).not.toContain('vjd-items-t1');
  });

  it('lo asignado al cerrar se dice', () => {
    expect(t).toContain('Mariscos $565 Incluye $565 que se te asignó al cerrar.');
    expect(t.match(/que se te asignó/g)).toHaveLength(1);
  });

  it('sin tipos ni lugares, esas secciones no aparecen', () => {
    const vacio = texto(html({ estado: 'listo', resumen: { ...OAXACA, por_tipo_de_lugar: [], lugares: [] } }));
    expect(vacio).not.toContain('Por tipo de lugar');
    expect(vacio).not.toContain('Lugares visitados');
  });

  it('nunca «saldo»', () => {
    expect(h).not.toMatch(/saldo/i);
  });

  it('EN · la traducción', () => {
    const e = texto(html({ estado: 'listo', resumen: OAXACA }, ['t2'], 'en'));
    expect(e).toContain('Aug 14–17 · 5 people · Closed');
    expect(e).toContain('You consumed $2,860 You paid on receipts $3,400 Transferred to you $540');
    expect(e).toContain('By type of place Restaurants $1,720 Bars $640 Grocery $500');
    expect(e).toContain('Places visited · 3');
    expect(e).toContain('Aug 15 · You paid $610');
    expect(e).toContain('Includes $565 assigned to you at closing.');
  });
});

describe('AF-VIAJES · 1s · cargando, 404 y error', () => {
  it('cargando: esqueleto ocupado', () => {
    const h = html({ estado: 'cargando' });
    expect(h).toContain('aria-busy="true"');
    expect(h).not.toContain('Consumiste');
  });

  it('404: «Este viaje ya no está disponible.» y «Ver tus viajes»', () => {
    const t = texto(html({ estado: 'no_disponible' }));
    expect(t).toContain('Este viaje ya no está disponible.');
    expect(t).toContain('Ver tus viajes');
    expect(t).not.toContain('Reintentar');
  });

  it('error de red: el aviso y «Reintentar»', () => {
    const t = texto(html({ estado: 'error' }));
    expect(t).toContain('No pudimos cargar el viaje');
    expect(t).toContain('Reintentar');
  });
});

describe('H02 · salir de un viaje cerrado', () => {
  it('🔴 «Salir del viaje» al pie del resumen', () => {
    const leido = texto(html({ estado: 'listo', resumen: OAXACA }, [], 'es', nada));
    expect(leido).toMatch(/Salir del viaje$/);
  });

  it('sin el resumen no hay de qué salir', () => {
    expect(texto(html({ estado: 'cargando' }, [], 'es', nada))).not.toContain('Salir del viaje');
    expect(texto(html({ estado: 'no_disponible' }, [], 'es', nada))).not.toContain('Salir del viaje');
  });
});

// Ciclo mínimo de hooks, sin DOM ni reemplazar los handlers de producción.
type Efectos = (efecto: () => void, deps: readonly unknown[] | undefined) => void;
let montaje: { slots: unknown[]; i: number; initial: unknown; efectos?: Efectos } | null = null;
let idiomaPrueba: 'es' | 'en' = 'es';
const avisosPrueba = vi.fn<ReturnType<typeof import('../../components/ui').useToast>>();
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>();
  return { ...real,
    useState: (initial: unknown) => {
      if (!montaje) return real.useState(initial);
      const m = montaje; const k = m.i++;
      if (!(k in m.slots)) m.slots[k] = k === 0 ? m.initial : typeof initial === 'function' ? (initial as () => unknown)() : initial;
      return [m.slots[k], (v: unknown) => { m.slots[k] = typeof v === 'function' ? (v as (x: unknown) => unknown)(m.slots[k]) : v; }];
    },
    useRef: (initial: unknown) => {
      if (!montaje) return real.useRef(initial);
      const m = montaje; const k = m.i++;
      if (!(k in m.slots)) m.slots[k] = { current: initial };
      return m.slots[k];
    },
    useEffect: (...args: Parameters<typeof real.useEffect>) => { if (montaje) montaje.efectos?.(...args); else real.useEffect(...args); },
    useLayoutEffect: (...args: Parameters<typeof real.useLayoutEffect>) => { if (!montaje) real.useLayoutEffect(...args); },
    useCallback: <T,>(fn: T, deps: readonly unknown[]) => montaje ? fn : real.useCallback(fn as (...args: unknown[]) => unknown, deps),
    useMemo: <T,>(fn: () => T, deps: readonly unknown[]) => montaje ? fn() : real.useMemo(fn, deps),
  };
});
vi.mock('../../auth/AuthContext', async (original) => {
  const real = await original<typeof import('../../auth/AuthContext')>();
  return { ...real, useAuth: () => montaje ? { session: null } : real.useAuth() };
});
vi.mock('../../components/ui', async (original) => {
  const real = await original<typeof import('../../components/ui')>();
  return { ...real, useToast: () => montaje ? avisosPrueba : real.useToast() };
});
vi.mock('../../i18n/idioma', async (original) => {
  const real = await original<typeof import('../../i18n/idioma')>();
  return { ...real, useIdioma: () => montaje ? { idioma: idiomaPrueba, t: (s: string, ...a: unknown[]) => real.traducir(s, idiomaPrueba, ...a) } : real.useIdioma() };
});
vi.mock('../../router', async (original) => {
  const real = await original<typeof import('../../router')>();
  return { ...real, navigate: vi.fn(), replaceRoute: vi.fn() };
});
type NodoPrueba = { type: unknown; props: Record<string, unknown> };
function nodosPrueba(node: unknown): NodoPrueba[] {
  if (Array.isArray(node)) return node.flatMap(nodosPrueba);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const n = node as NodoPrueba;
  return [n, ...nodosPrueba(n.props.children)];
}
function montarPrueba(component: () => unknown, initial: unknown, efectos?: Efectos) {
  const state = { slots: [] as unknown[], i: 0, initial, efectos };
  let tree: unknown;
  const render = () => { state.i = 0; montaje = state; try { tree = component(); } finally { montaje = null; } };
  render();
  return { render, componente: (type: unknown) => nodosPrueba(tree).find((n) => n.type === type)!,
    boton: (text: string) => nodosPrueba(tree).find((n) => n.type === 'button' && n.props.children === text)!,
    nodos: () => nodosPrueba(tree) };
}

afterEach(() => { vi.restoreAllMocks(); avisosPrueba.mockClear(); });
it('K1 · salir del viaje cerrado: espera 350 ms y cerrojo antes del await', () => {
  let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  const enviar = vi.spyOn(api, 'salirDeViaje').mockImplementation(() => new Promise(() => {}));
  const m = montarPrueba(() => ViajeCerradoScreen({ viajeId: 'oax' }), { estado: 'listo', resumen: OAXACA });
  (m.componente(VistaDelViajeCerrado).props.onSalir as () => void)(); m.render();
  const confirmar = m.componente(HojaSalirVista).props.onConfirmar as () => void;
  ahora = 1349; confirmar(); expect(enviar).not.toHaveBeenCalled();
  ahora = 1350; confirmar(); confirmar(); expect(enviar).toHaveBeenCalledTimes(1);
});

for (const cerrar of ['cancelar', 'escape'] as const) it(`salida cerrada: ${cerrar} no cierra mientras envía`, () => {
  let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  vi.spyOn(api, 'salirDeViaje').mockImplementation(() => new Promise(() => {}));
  const m = montarPrueba(() => ViajeCerradoScreen({ viajeId: 'oax' }), { estado: 'listo', resumen: OAXACA });
  (m.componente(VistaDelViajeCerrado).props.onSalir as () => void)(); m.render();
  const cerrarHoja = (cerrar === 'cancelar' ? m.componente(HojaSalirVista).props.onCancelar : m.componente(HojaModal).props.onCerrar) as () => void;
  ahora = 1350; (m.componente(HojaSalirVista).props.onConfirmar as () => void)(); cerrarHoja(); m.render();
  expect(m.componente(HojaModal)).toBeDefined();
});
it('avisa sobre la barra al salir del viaje cerrado', async () => {
  let ahora = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  vi.spyOn(api, 'salirDeViaje').mockResolvedValue(undefined);
  const m = montarPrueba(() => ViajeCerradoScreen({ viajeId: 'oax' }), { estado: 'listo', resumen: OAXACA });
  (m.componente(VistaDelViajeCerrado).props.onSalir as () => void)();
  m.render();
  ahora += 350;
  (m.componente(HojaSalirVista).props.onConfirmar as () => void)();
  await Promise.resolve();
  expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith('Saliste de Oaxaca puente.', { sobreLaBarra: true });
});

it('salida cerrada fallida libera el cerrojo: reintentar y después cancelar', async () => {
  let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  const enviar = vi.spyOn(api, 'salirDeViaje').mockRejectedValue(new Error('red'));
  const m = montarPrueba(() => ViajeCerradoScreen({ viajeId: 'oax' }), { estado: 'listo', resumen: OAXACA });
  (m.componente(VistaDelViajeCerrado).props.onSalir as () => void)(); m.render();
  ahora = 1350; (m.componente(HojaSalirVista).props.onConfirmar as () => void)();
  for (let i = 0; i < 12; i++) await Promise.resolve();
  m.render();
  expect(m.componente(HojaModal)).toBeDefined();
  ahora = 1700; (m.componente(HojaSalirVista).props.onConfirmar as () => void)();
  for (let i = 0; i < 12; i++) await Promise.resolve();
  m.render(); expect(enviar).toHaveBeenCalledTimes(2);
  expect(avisosPrueba).toHaveBeenNthCalledWith(2, 'No pudimos guardarlo. Prueba de nuevo.', { sobreLaBarra: true });
  (m.componente(HojaSalirVista).props.onCancelar as () => void)(); m.render();
  expect(m.componente(HojaModal)).toBeUndefined();
});

function montarViajeCerrado(viajeId: string) {
  // Corre cada efecto al montar y de nuevo cuando cambian sus dependencias.
  let indice = 0;
  const previas: (readonly unknown[] | undefined)[] = [];
  const efectos: Efectos = (efecto, deps) => {
    const i = indice++;
    if (!previas[i] || !deps || deps.some((d, j) => d !== previas[i]?.[j])) efecto();
    previas[i] = deps;
  };
  const pantalla = montarPrueba(() => ViajeCerradoScreen({ viajeId }), { estado: 'cargando' }, efectos);
  const actualizar = async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
    indice = 0;
    pantalla.render();
  };
  const vista = () => pantalla.componente(VistaDelViajeCerrado).props as unknown as Parameters<typeof VistaDelViajeCerrado>[0];
  return { actualizar, vista };
}

function detalleCerrado(miembros: DetalleViaje['miembros']): DetalleViaje {
  return { ...OAXACA, id: 'oax', estado: 'cerrado', creado_en: null, mi_miembro_id: 'm-yo',
    miembros, invitados: [], destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: 0, gasto_del_grupo_cents: 0, tickets: [], sin_repartir: [],
    transferencias: [], transferencias_pendientes: 0, color: null, has_photo: false, hora_cierre: '23:59',
    puedo_cerrar: false, se_cierra_en: null, notas: { escribieron: 0, total: 2, nuevo: false } };
}

it('el detalle del viaje cerrado lleva sus tasas al resumen', async () => {
  const tipos = [{ moneda: 'EUR', tasa: '20.5', fuente: 'manual', editado: true, fecha: null }] as const;
  vi.spyOn(api, 'getViaje').mockResolvedValueOnce({ ...detalleCerrado([]), tipos_de_cambio: [...tipos] });
  vi.spyOn(api, 'getResumenDeViaje').mockResolvedValueOnce(OAXACA);
  const { actualizar, vista } = montarViajeCerrado(OAXACA.viaje_id);
  await actualizar();
  expect(vista().tipos).toEqual(tipos);
  expect(texto(renderToStaticMarkup(<VistaDelViajeCerrado {...vista()} />))).toContain('1 EUR = $20.5 MXN');
});

it('mantiene el viaje indisponible cuando llega el resumen pendiente después del 404', async () => {
  const id = OAXACA.viaje_id;
  let entregarResumen!: (resumen: ResumenDeViaje) => void;
  const pendiente = new Promise<ResumenDeViaje>(resolve => { entregarResumen = resolve; });
  const resumen = vi.spyOn(api, 'getResumenDeViaje').mockReturnValueOnce(pendiente);
  const detalle = vi.spyOn(api, 'getViaje').mockRejectedValueOnce(new MockApiError(404, 'viaje_not_found'));
  const { actualizar, vista } = montarViajeCerrado(id);
  await actualizar();
  expect(detalle.mock.calls).toEqual([[id]]);
  expect(resumen.mock.calls).toEqual([[id]]);
  expect(vista().carga).toEqual({ estado: 'no_disponible' });
  const pantallaSinViaje = renderToStaticMarkup(<VistaDelViajeCerrado {...vista()} />);
  expect(texto(pantallaSinViaje)).toBe('Viajes cerrados Este viaje ya no está disponible. Ver tus viajes');

  entregarResumen(OAXACA);
  await actualizar();
  expect(vista().carga).toEqual({ estado: 'no_disponible' });
  expect(renderToStaticMarkup(<VistaDelViajeCerrado {...vista()} />)).toBe(pantallaSinViaje);
});

it.each([
  [409, 503, 'No puedes quitar a Luna Prado hasta que se resuelvan sus transferencias.'],
  [409, 404, 'No puedes quitar a Luna Prado hasta que se resuelvan sus transferencias.'],
  [404, 404, 'No pudimos quitar a Luna Prado. Prueba de nuevo.'],
  [200, 404, 'Quitaste a Luna Prado del viaje.'],
] as const)('aviso y lista en cerrado al quitar con %i y releer con %i', async (respuesta, status, mensaje) => {
  const luna = { id: 'm-luna', first_name: 'Luna', last_name: 'Prado', username: null, es_yo: false,
    eliminada: false, balance_cents: 0, falta_elegir: 0, has_avatar: false, monedas: [], pagado_cents: 0, puedo_quitar: true };
  const detalle = detalleCerrado([luna]);
  const leer = vi.spyOn(api, 'getViaje').mockResolvedValueOnce(detalle)
    .mockRejectedValueOnce(new MockApiError(status, status === 404 ? 'viaje_not_found' : 'internal'));
  vi.spyOn(api, 'getResumenDeViaje').mockResolvedValue(OAXACA);
  const quitar = vi.spyOn(api, 'quitarMiembro');
  if (respuesta === 200) quitar.mockResolvedValue(undefined);
  else quitar.mockRejectedValue(new MockApiError(respuesta, respuesta === 409 ? 'viaje_member_transfers_pending' : 'viaje_member_not_found'));
  vi.stubGlobal('requestAnimationFrame', () => 1);
  try {
    const { actualizar, vista } = montarViajeCerrado(detalle.id);
    await actualizar();
    expect(vista().miembros).toEqual([luna]);
    const lista = montarPrueba(() => DesplegableMiembros({ viajeId: detalle.id, miembros: vista().miembros!,
      onRefrescar: vista().onRefrescarMiembros }), true);
    (lista.componente(FilaDeslizable).props.onEliminar as () => void)();
    lista.render();
    (lista.boton('Quitar').props.onClick as () => void)();
    await actualizar();
    await actualizar();
    expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith(mensaje, { sobreLaBarra: true });
    expect(leer.mock.calls).toEqual([['oax'], ['oax']]);
    if (status === 404) {
      expect(vista().carga.estado).toBe('no_disponible');
      expect(vista().miembros).toBeUndefined();
    } else {
      expect(vista().carga.estado).toBe('listo');
      expect(vista().miembros).toEqual([luna]);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('v15 · muestra las tasas del detalle después del resumen y antes de Notas', () => {
  const h = renderToStaticMarkup(<VistaDelViajeCerrado carga={{ estado: 'listo', resumen: OAXACA }}
    t={(s, ...a) => traducir(s, 'es', ...a)} idioma="es" abiertos={new Set()} onAlternar={nada}
    onReintentar={nada} onVerViajes={nada} onNotas={nada} tipos={[
      { moneda: 'EUR', tasa: '20.5', fuente: 'manual', editado: true, fecha: null },
      { moneda: 'USD', tasa: '17.829917', fuente: 'bce', editado: false, fecha: '2026-12-18' },
    ]} />);
  expect(texto(h)).toMatch(/Consumiste .*Tipo de cambio 1 EUR = \$20.5 MXN Manual 1 USD = \$17.829917 MXN Tipo de cambio del BCE del 18 dic 2026, calculado con el euro\. Notas/);
});
