import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DetalleViaje, TicketEnViaje, ViajeEnLista } from '../../api/viajes';
import { AppBottomBar } from '../../components/AppBottomBar';
import { BubbleTabs } from '../../components/AppHeader';
import { traducir } from '../../i18n/idioma';
import { AvisoSinMesas } from '../AvisoSinMesas';
import {
  etiquetaDeLaBurbuja,
  etiquetaDelPendiente,
  hayRestaurantesPendientes,
  MONTO_MINIMO_PX,
  MONTO_PX,
  montoDeLaBurbuja,
  restaurantesPendientes,
  textoDeFaltan,
  tamanoDelMonto,
  ViajesAbiertosVista,
  type PendientesDeViajes,
} from './ViajesEnInicio';

/**
 * D265 · cada viaje abierto en Inicio. D275 · con el diseño de Claude Design (`PANTALLA-burbuja-del-viaje.md`): la foto,
 * el nombre y el monto; debajo, separada, cada restaurante con gente por elegir (D271); y «No tienes mesas abiertas» al
 * pie, sobre la barra.
 */
const t = (s: string, ...a: unknown[]) => traducir(s, 'es', ...a);
const en = (s: string, ...a: unknown[]) => traducir(s, 'en', ...a);
const nada = () => undefined;
const MENOS = '−';

function enLista(extra: Partial<ViajeEnLista>): ViajeEnLista {
  return {
    id: 'v-1', nombre: 'Cancún 2026', fecha_desde: '2026-10-05', fecha_hasta: '2026-10-11', estado: 'abierto', personas: 4,
    destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: -54200, transferencias_pendientes: null, consumiste_cents: null, terminado_en: null,
    color: null, has_photo: false, hora_cierre: '23:59', dias_antes_en_inicio: 30, ...extra,
  };
}

const vista = (viajes: ViajeEnLista[] | null, extra: {
  fallo?: boolean; fotoDe?: (id: string) => string | null; pendientes?: PendientesDeViajes | null;
} = {}) => renderToStaticMarkup(
  <ViajesAbiertosVista viajes={viajes} pendientes={extra.pendientes} fallo={extra.fallo ?? false} onReintentar={nada} fotoDe={extra.fotoDe} />,
);

const texto = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** Cada burbuja de viaje: su `aria-label` y su texto. */
const burbujas = (html: string) => [...html.matchAll(/<button type="button" class="viaje-burbuja" aria-label="([^"]*)">([\s\S]*?)<\/button>/g)]
  .map((m) => ({ aria: m[1], texto: texto(m[2]!) }));
const pendientesEn = (html: string) => [...html.matchAll(/<button type="button" class="viaje-pendiente" aria-label="([^"]*)">([\s\S]*?)<\/button>/g)]
  .map((m) => ({ aria: m[1], texto: texto(m[2]!) }));

describe('🔴 D275 · el monto de la burbuja: tres colores, el «−» y los centavos sólo si los hay', () => {
  it.each([
    [1056568, 'a-favor', '$10,565.68'],
    [0, 'cero', '$0'],
    [-54200, 'deuda', `${MENOS}$542`],
    [-54250, 'deuda', `${MENOS}$542.50`],
    [181900, 'a-favor', '$1,819'],
    [-1, 'deuda', `${MENOS}$0.01`],
  ])('%i → %s, «%s»', (cents, tono, monto) => {
    expect(montoDeLaBurbuja(cents)).toEqual({ tono, texto: monto });
  });

  it('nunca «.00», nunca el guion común ni «+», nunca «saldo»', () => {
    for (const cents of [-54200, 0, 181900, 100]) {
      const { texto: m } = montoDeLaBurbuja(cents);
      expect(m).not.toContain('.00');
      expect(m).not.toMatch(/^[-+]/);
      expect(m).not.toMatch(/saldo/i);
    }
  });

  it('el `aria-label`: «Holbox, te deben $10,565.68» / «Holbox, debes $542» / «Holbox, estás al día»', () => {
    expect(etiquetaDeLaBurbuja('Holbox', 1056568, t)).toBe('Holbox, te deben $10,565.68');
    expect(etiquetaDeLaBurbuja('Holbox', -54200, t)).toBe('Holbox, debes $542');
    expect(etiquetaDeLaBurbuja('Holbox', 0, t)).toBe('Holbox, estás al día');
    expect(etiquetaDeLaBurbuja('Holbox', -54200, en)).toBe('Holbox, you owe $542');
  });
});

describe('🔴 D275 · la burbuja del viaje: sólo la foto, el nombre y el monto', () => {
  it('una por viaje, en el orden del dueño; sin «Tu viaje abierto», «Te deben» ni «Ver viaje →»', () => {
    const html = vista([enLista({}), enLista({ id: 'v-2', nombre: 'Monterrey', mi_balance_cents: 105000 })]);
    expect(burbujas(html)).toEqual([
      { aria: 'Cancún 2026, debes $542', texto: `C Cancún 2026 ${MENOS}$542` },
      { aria: 'Monterrey, te deben $1,050', texto: 'M Monterrey $1,050' },
    ]);
    // Lo que se VE (el `aria-label` sí dice «debes»: es lo que oye el lector de pantalla).
    expect(texto(html)).not.toMatch(/Tu viaje abierto|Te deben|Debes|Ver viaje|Estás a mano|saldo/i);
    expect(html).toMatch(/^<section class="home-viajes" aria-label="Tus viajes abiertos">/);
  });

  it('🔴 un viaje que espera pagos se ve igual que uno abierto, con su monto (D275, «Igual que abierto»)', () => {
    const html = vista([enLista({ estado: 'esperando_pagos', mi_balance_cents: -54200, transferencias_pendientes: 2 })]);
    expect(burbujas(html)).toEqual([{ aria: 'Cancún 2026, debes $542', texto: `C Cancún 2026 ${MENOS}$542` }]);
    expect(html).not.toContain('Esperando pagos');
  });

  it('🔴 el color va en el monto, por tono', () => {
    const html = vista([enLista({}), enLista({ id: 'v-2', mi_balance_cents: 1 }), enLista({ id: 'v-3', mi_balance_cents: 0 })]);
    expect([...html.matchAll(/class="viaje-burbuja-monto viaje-burbuja-monto--([a-z-]+)"/g)].map((m) => m[1]))
      .toEqual(['deuda', 'a-favor', 'cero']);
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    expect(css).toContain('.viaje-burbuja-monto--a-favor { color: var(--success); }');
    expect(css).toContain('.viaje-burbuja-monto--cero { color: var(--text); }');
    expect(css).toContain('.viaje-burbuja-monto--deuda { color: var(--danger); }');
  });

  it('🔴 D291 · adenda 03:09:12Z: si a 26 no entra, baja sólo lo necesario, con 16 de mínimo; si entra, 26', () => {
    expect(MONTO_PX).toBe(26);
    expect(MONTO_MINIMO_PX).toBe(16);
    // Entra (o justo): 26.
    expect(tamanoDelMonto(154, 154)).toBe(26);
    expect(tamanoDelMonto(169, 60)).toBe(26);
    // No entra: proporcional, redondeado hacia abajo a la décima (−$10,565.68 a 320: 141 en 99).
    expect(tamanoDelMonto(99, 141)).toBe(18.2);
    expect(tamanoDelMonto(99, 141) * 141 / 26).toBeLessThanOrEqual(99);
    // Nunca menos de 16.
    expect(tamanoDelMonto(50, 400)).toBe(16);
    // Sin medida (todavía sin layout), el de siempre.
    expect(tamanoDelMonto(0, 141)).toBe(26);
    expect(tamanoDelMonto(Number.NaN, 141)).toBe(26);
  });

  it('🔴 D291 · el monto va en una línea y lo mide su componente', () => {
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    const regla = css.slice(css.indexOf('.viaje-burbuja-monto {'), css.indexOf('}', css.indexOf('.viaje-burbuja-monto {')));
    expect(regla).toContain('white-space: nowrap;');
    const fuente = readFileSync(new URL('./ViajesEnInicio.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain('<MontoDeLaBurbuja tono={monto.tono} texto={monto.texto} />');
    expect(fuente).toMatch(/const useEfectoDeMedida = typeof window === 'undefined' \? useEffect : useLayoutEffect;/);
  });

  it('🔴 D291 · el monto, opción 3a: Plus Jakarta Sans 26/600, alto de línea 1.2, interletra −0.01em y cifras tabulares', () => {
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    const regla = css.slice(css.indexOf('.viaje-burbuja-monto {'), css.indexOf('}', css.indexOf('.viaje-burbuja-monto {')));
    for (const m of ['font-family: var(--font-display);', 'font-size: 26px;', 'line-height: 1.2;', 'font-weight: 600;',
      'letter-spacing: -0.01em;', 'font-variant-numeric: tabular-nums;']) {
      expect(regla, m).toContain(m);
    }
  });

  it('🔴 la foto, cuadrada redondeada, sobre el color del viaje; sin foto, la inicial; sin color, el teal de la app', () => {
    const html = vista([
      enLista({ color: 'violeta', has_photo: true }),
      enLista({ id: 'v-2', nombre: 'Monterrey', color: 'verde' }),
      enLista({ id: 'v-3', nombre: 'Oaxaca' }),
    ], { fotoDe: (id) => (id === 'v-1' ? 'blob:foto-cancun' : 'blob:no') });
    expect(html).toContain('<span class="vj-insignia vj-insignia--burbuja vj-insignia--color" style="background:#6D28D9" aria-hidden="true"><img class="vj-insignia-foto" src="blob:foto-cancun" alt=""/></span>');
    expect(html).toContain('<span class="vj-insignia vj-insignia--burbuja vj-insignia--color" style="background:#15803D" aria-hidden="true">M</span>');
    expect(html).toContain('<span class="vj-insignia vj-insignia--burbuja" aria-hidden="true">O</span>');
    expect(html).not.toContain('blob:no');
    // El color del viaje no tiñe la burbuja: sólo el `style` de la insignia. Los demás son los de los íconos («+ Gasto»,
    // D280), que nunca llevan fondo.
    const estilos = html.match(/style="[^"]*"/g) ?? [];
    expect(estilos.filter((x) => x.includes('background'))).toEqual(['style="background:#6D28D9"', 'style="background:#15803D"']);
    expect(estilos.filter((x) => !x.includes('background'))).toEqual(Array(3).fill('style="flex-shrink:0;display:block"'));
    const css = readFileSync(new URL('./viajes.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.vj-insignia--burbuja \{\s*width: 64px;\s*height: 64px;\s*border-radius: 18px;\s*font-size: 28px;/);
  });

  it('🔴 el nombre largo: dos líneas como mucho, después «…»', () => {
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    const regla = css.slice(css.indexOf('.viaje-burbuja-nombre {'), css.indexOf('}', css.indexOf('.viaje-burbuja-nombre {')));
    expect(regla).toContain('-webkit-line-clamp: 2;');
    expect(regla).toContain('overflow: hidden;');
    expect(regla).toContain('font-size: 18px;');
  });

  it('🔴 las medidas de la especificación', () => {
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    const de = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
    expect(de('.home-viajes')).toMatch(/gap: 20px;[\s\S]*margin: 28px var\(--sp-4\) 0;/);
    expect(de('.viaje-grupo')).toContain('gap: 8px;');
    // D291 (2a) · el borde, el radio, la sombra y el alto pasan a la tarjeta; la zona del viaje conserva padding y gap.
    for (const m of ['min-height: 96px;', 'display: flex;', 'align-items: stretch;', 'overflow: hidden;', 'background: var(--surface);',
      'border: 1px solid var(--border);', 'border-radius: 22px;', 'box-shadow: var(--sh-1), var(--sh-3);']) {
      expect(de('.viaje-tarjeta'), m).toContain(m);
    }
    for (const m of ['flex: 1;', 'min-width: 0;', 'padding: 16px;', 'gap: 14px;', 'background: transparent;', 'border: 0;']) {
      expect(de('.viaje-burbuja'), m).toContain(m);
    }
    expect(de('.viaje-burbuja')).not.toMatch(/box-shadow|border-radius|min-height/);
    for (const m of ['margin-left: 24px;', 'width: calc(100% - 24px);', 'min-height: 60px;', 'padding: 10px 12px 10px 10px;', 'gap: 12px;', 'border-radius: 16px;']) {
      expect(de('.viaje-pendiente'), m).toContain(m);
    }
  });

  it('sin viajes abiertos, o mientras carga: nada; sin poder preguntar, el error con «Reintentar»', () => {
    expect(vista([])).toBe('');
    expect(vista(null)).toBe('');
    const html = vista(null, { fallo: true });
    expect(html).toContain('No pudimos cargar tus viajes');
    expect(html).toContain('Reintentar');
    expect(burbujas(html)).toEqual([]);
  });
});

// ─── D271 · el restaurante con gente por elegir ─────────────────────────────

function ticket(extra: Partial<TicketEnViaje>): TicketEnViaje {
  return {
    id: 'tk-1', lugar: 'La Parolaccia', tipo_lugar: 'restaurante', fecha_ticket: '2026-10-08', hora_ticket: '21:40',
    cargado_en: '2026-10-09T03:40:00.000Z', forma: 'consumo', pagado_por: 'm-luis', pagaste_tu: false,
    te_toca_cents: 53000, falta_que_elija: 2, moneda: 'MXN', sin_repartir_cents: 56500, monto_cents: 159000, origen: 'escaneo',
    puede_eliminar: false, pagadores: [{ miembro_id: 'm-luis', monto_cents: 159000 }], presentes: [], personal: false,
    servicio_cents: 0, descuentos_cents: 0, iva_aparte_cents: 0, total_cents: 159000, ...extra,
  };
}

function detalle(tickets: TicketEnViaje[], extra: Partial<DetalleViaje> = {}): DetalleViaje {
  return {
    id: 'v-1', nombre: 'Cancún 2026', fecha_desde: null, fecha_hasta: null, estado: 'abierto', creado_en: null,
    mi_miembro_id: 'm-ana', miembros: [], invitados: [], destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: 0, gasto_del_grupo_cents: 0, tickets,
    sin_repartir: [], transferencias: [], transferencias_pendientes: 0, color: null, has_photo: false, hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null,
    notas: { escribieron: 0, total: 1, nuevo: false }, ...extra,
  };
}

describe('🔴 D271 · qué ticket es un restaurante pendiente', () => {
  it('los escaneados por lo que pidió cada uno, con alguien sin elegir; en el orden del dueño (el más reciente primero)', () => {
    const d = detalle([
      ticket({ id: 'tk-3', lugar: 'Tacos El Güero', falta_que_elija: 1 }),
      ticket({ id: 'tk-2', lugar: 'Café Tacuba', falta_que_elija: 0 }),
      ticket({ id: 'tk-1' }),
    ]);
    expect(restaurantesPendientes(d)).toEqual([
      { ticket_id: 'tk-3', lugar: 'Tacos El Güero', tipo_lugar: 'restaurante', faltan: 1 },
      { ticket_id: 'tk-1', lugar: 'La Parolaccia', tipo_lugar: 'restaurante', faltan: 2 },
    ]);
  });

  it('🔴 un gasto a mano, «en partes iguales» o «pagar el total», no esperan a nadie: no aparecen', () => {
    const d = detalle([
      ticket({ id: 'g-1', origen: 'manual', falta_que_elija: 3 }),
      ticket({ id: 'tk-i', forma: 'iguales', falta_que_elija: 3 }),
      ticket({ id: 'tk-t', forma: 'total', falta_que_elija: 3 }),
    ]);
    expect(restaurantesPendientes(d)).toEqual([]);
  });

  it('🔴 con todos los platos asignados y alguien sin «Listo», sigue pendiente (no está en `sin_repartir`, D271)', () => {
    const d = detalle([ticket({ falta_que_elija: 1, sin_repartir_cents: 0 })], { sin_repartir: [] });
    expect(restaurantesPendientes(d)).toHaveLength(1);
  });

  it('sólo de un viaje abierto: esperando pagos o cerrado, nada', () => {
    expect(restaurantesPendientes(detalle([ticket({})], { estado: 'esperando_pagos' }))).toEqual([]);
    expect(restaurantesPendientes(detalle([ticket({})], { estado: 'cerrado' }))).toEqual([]);
  });

  it('«Faltan N por elegir»; con uno, «Falta 1 por elegir»; y su `aria-label`', () => {
    expect(textoDeFaltan(2, t)).toBe('Faltan 2 por elegir');
    expect(textoDeFaltan(1, t)).toBe('Falta 1 por elegir');
    expect(textoDeFaltan(2, en)).toBe('2 left to choose');
    expect(etiquetaDelPendiente('La Parolaccia', 2, t)).toBe('La Parolaccia, faltan 2 por elegir');
    expect(etiquetaDelPendiente('Tacos El Güero', 1, t)).toBe('Tacos El Güero, falta 1 por elegir');
  });
});

describe('🔴 D271 · D275 · el restaurante pendiente, debajo de su viaje y separado', () => {
  const pendientes: PendientesDeViajes = {
    'v-1': [
      { ticket_id: 'tk-3', lugar: 'Tacos El Güero', tipo_lugar: 'restaurante', faltan: 1 },
      { ticket_id: 'tk-1', lugar: null, tipo_lugar: 'bar', faltan: 2 },
    ],
  };

  it('cada uno con su lugar (o el tipo) y cuántos faltan, en su orden; sólo bajo SU viaje', () => {
    const html = vista([enLista({}), enLista({ id: 'v-2', nombre: 'Monterrey', mi_balance_cents: 0 })], { pendientes });
    expect(pendientesEn(html)).toEqual([
      { aria: 'Tacos El Güero, falta 1 por elegir', texto: 'Tacos El Güero Falta 1 por elegir' },
      { aria: 'Bar, faltan 2 por elegir', texto: 'Bar Faltan 2 por elegir' },
    ]);
    // Cada viaje en su grupo: los pendientes de Cancún están en el primero, y el de Monterrey no tiene ninguno.
    const grupos = html.split('<div class="viaje-grupo">').slice(1);
    expect(grupos).toHaveLength(2);
    expect(grupos[0]).toContain('class="viaje-burbuja"');
    expect(pendientesEn(grupos[0]!)).toHaveLength(2);
    expect(grupos[0]!.indexOf('class="viaje-burbuja"')).toBeLessThan(grupos[0]!.indexOf('class="viaje-pendiente"'));
    expect(pendientesEn(grupos[1]!)).toEqual([]);
  });

  it('los cubiertos, en su cuadro, y el chevron; nada del dinero', () => {
    const html = vista([enLista({})], { pendientes });
    expect(html).toContain('<span class="viaje-pendiente-ico" aria-hidden="true"><svg');
    expect(html).toContain('<span class="viaje-pendiente-ir" aria-hidden="true"><svg');
    expect(pendientesEn(html).map((p) => p.texto).join(' ')).not.toMatch(/\$/);
  });

  it('sin pendientes, o sin poder preguntar por ellos: sólo la burbuja del viaje', () => {
    for (const p of [null, {}, { 'v-1': [] }] as Array<PendientesDeViajes | null>) {
      const html = vista([enLista({})], { pendientes: p });
      expect(pendientesEn(html), JSON.stringify(p)).toEqual([]);
      expect(burbujas(html)).toHaveLength(1);
    }
  });

  it('🔴 tocarlo abre la elección de ESE ticket (la misma pantalla que abre Balance)', () => {
    const fuente = readFileSync(new URL('./ViajesEnInicio.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain("onClick={() => navigate('viaje-ticket', parametroDeTicket(v.id, p.ticket_id))}");
    expect(readFileSync(new URL('./BalanceScreen.tsx', import.meta.url), 'utf8'))
      .toContain("navigate('viaje-ticket', parametroDeTicket(viajeId, ticketId))");
  });
});

describe('🔴 D265 · D271 · el cableado en Inicio', () => {
  const home = readFileSync(new URL('../HomeScreen.tsx', import.meta.url), 'utf8');
  const visto = readFileSync(new URL('../../api/ultimoVisto.ts', import.meta.url), 'utf8');

  it('sólo con Viajes encendido, con los abiertos del dueño, y los pendientes con el MISMO turno de la lista', () => {
    expect(home).toMatch(/\{conViajes && \(\s*<ViajesAbiertosEnInicio/);
    expect(home).toContain(".getViajes('abiertos')");
    const f = home.slice(home.indexOf('const cargarViajes = useCallback'), home.indexOf('}, []);', home.indexOf('const cargarViajes = useCallback')));
    expect(f.match(/ultimoVisto\.turno\(\)/g)).toHaveLength(1);
    expect(f).toContain("ultimoVisto.guardar(turno, 'inicio.viajesAbiertos', r)");
    expect(f).toContain("ultimoVisto.guardar(turno, 'inicio.pendientesDeViajes', pendientes)");
    // Sólo se pregunta por los pendientes si la lista se guardó (era de esta cuenta), y sólo de los abiertos.
    expect(f.indexOf('if (!g) return undefined;')).toBeLessThan(f.indexOf('api.getViaje('));
    expect(f).toContain("r.viajes.filter((v) => v.estado === 'abierto')");
    // Un detalle que falla queda afuera, no tira la lista.
    expect(f).toMatch(/api\.getViaje\(v\.id\)\.then\(\s*\(d\) => \[v\.id, restaurantesPendientes\(d\)\] as const,\s*\(\) => null,\s*\)/);
    // El error de la lista olvida los dos, mirando antes el turno (T-01).
    expect(f).toMatch(/\.catch\(\(\) => \{\s*if \(!ultimoVisto\.esDeAhora\(turno\)\) return;\s*ultimoVisto\.olvidar\('inicio\.viajesAbiertos', 'inicio\.pendientesDeViajes'\);/);
  });

  it('🔴 olvidarLoDeViajes() olvida también los pendientes', () => {
    expect(visto).toMatch(/export function olvidarLoDeViajes\(\): void \{\s*ultimoVisto\.olvidar\('inicio\.viajesAbiertos', 'inicio\.pendientesDeViajes'\);/);
  });

  it('debajo de la sección de las mesas (el orden de D265)', () => {
    expect(home.indexOf('<ViajesAbiertosEnInicio')).toBeGreaterThan(home.indexOf('<section className="home-mesa"'));
  });

  it('🔴 lo guardado se olvida después de crear, aceptar, salir y cerrar un viaje', () => {
    const fuente = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
    const despues = (codigo: string, llamada: string) => {
      const i = codigo.indexOf(llamada);
      expect(i, llamada).toBeGreaterThan(0);
      const siguientes = codigo.slice(i).split('\n').slice(1, 4).map((l) => l.trim()).filter((l) => !l.startsWith('//'));
      expect(siguientes[0], llamada).toBe('olvidarLoDeViajes();');
    };
    despues(fuente('./CrearViajeScreen.tsx'), 'await api.crearViaje(');
    despues(fuente('../AvisosScreen.tsx'), 'await api.aceptarViaje(viajeId);');
    despues(fuente('./ViajeScreen.tsx'), 'await api.salirDeViaje(viajeId);');
    despues(fuente('./ViajeScreen.tsx'), 'await api.cerrarViaje(viajeId, tipos);');
  });
});

/**
 * 🔴 D275 §3 (pantalla 1g) · el aviso «No tienes mesas abiertas» no aparece con un restaurante pendiente de un viaje
 * abierto. Mati lo vio en su iPhone: Holbox con «LAS HAMACAS · Falta 1 por elegir» y el aviso igual.
 */
describe('🔴 D275 §3 · ¿hay restaurantes pendientes en los viajes de Inicio?', () => {
  const v = (id: string, estado: ViajeEnLista['estado'] = 'abierto') => ({ id, estado });
  const hamacas = [{ ticket_id: 't1', lugar: 'LAS HAMACAS', tipo_lugar: 'restaurante' as const, faltan: 1 }];

  it('con un restaurante pendiente, sí (aunque otro viaje no se haya podido leer)', () => {
    expect(hayRestaurantesPendientes([v('holbox')], { holbox: hamacas }, false)).toBe(true);
    expect(hayRestaurantesPendientes([v('holbox'), v('cancun')], { holbox: hamacas }, false)).toBe(true);
  });

  it('leídos todos y sin pendientes, no; tampoco sin viajes abiertos (esperando pagos no espera a nadie)', () => {
    expect(hayRestaurantesPendientes([v('holbox'), v('cancun')], { holbox: [], cancun: [] }, false)).toBe(false);
    expect(hayRestaurantesPendientes([], null, false)).toBe(false);
    expect(hayRestaurantesPendientes([v('mty', 'esperando_pagos')], {}, false)).toBe(false);
    expect(hayRestaurantesPendientes([v('mty', 'esperando_pagos')], null, false)).toBe(false);
  });

  it('todavía no se sabe (null): la lista sin leer, los pendientes sin leer, un detalle que falló, o la lista con error', () => {
    expect(hayRestaurantesPendientes(null, null, false)).toBeNull();
    expect(hayRestaurantesPendientes([v('holbox')], null, false)).toBeNull();
    expect(hayRestaurantesPendientes([v('holbox'), v('cancun')], { holbox: [] }, false)).toBeNull();
    expect(hayRestaurantesPendientes([v('holbox')], { holbox: [] }, true)).toBeNull();
    // Una clave del prototipo de los objetos no es un viaje leído.
    expect(hayRestaurantesPendientes([v('constructor')], {}, false)).toBeNull();
  });
});

describe('🔴 D275 · D277 · «No tienes mesas abiertas», con la cámara y en el medio del espacio libre', () => {
  const home = readFileSync(new URL('../HomeScreen.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8');
  const de = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));

  it('el título solo conserva el nombre accesible de la acción', () => {
    const html = renderToStaticMarkup(<AvisoSinMesas accion={{ label: 'Escanear', icon: 'camera', onClick: () => undefined }} />);
    expect(texto(html)).toBe('No tienes mesas abiertas');
    expect(html).toMatch(/^<button type="button" class="aviso-sin-mesas btn" aria-label="No tienes mesas abiertas. Escanear un ticket"><span class="aviso-sin-mesas-titulo">/);
    expect(html).not.toContain('aviso-sin-mesas-cuerpo');
    expect(html).not.toContain('+');
  });

  it('🔴 sólo con la lista de mesas leída y vacía (ni cargando ni con error), y no en la pestaña Viajes (D246)', () => {
    expect(home).toContain("const avisoSinMesas = openMesas !== null && !mesasFallaron && porUrgencia.length === 0 && tab !== 'viajes'\n    && sinPendientesDeViajes && !ejemploEnInicio;");
    // D275 §3 (1g) · con un restaurante pendiente, o mientras los pendientes no se leyeron, tampoco. D302 · sin contar los
    // viajes que todavía no empezaron (`viajesEnInicio`).
    expect(home).toContain("const sinPendientesDeViajes = !conViajes\n    || hayRestaurantesPendientes(viajesEnInicio, pendientesDeViajes, viajesFallaron) === false;");
    expect(home).toContain('{avisoSinMesas && <AvisoSinMesas accion={accionDelCentro} />}');
    // Ya no vive en la sección de la mesa.
    expect(home).not.toContain('mesa-empty');
    expect(home).not.toContain("t('Toca el + para abrir una')");
  });

  it('🔴 D277 · va al final del contenido de Inicio (en el flujo), y la barra ya no lo cuelga', () => {
    // Lo último del `.scroll`, después de todo lo demás.
    const scroll = home.slice(home.indexOf("<div className={`scroll${avisoSinMesas ? ' con-aviso-sin-mesas' : ''}`}>"));
    const cierre = scroll.indexOf('<AppBottomBar');
    expect(scroll.slice(0, cierre)).toMatch(/\{avisoSinMesas && <AvisoSinMesas accion=\{accionDelCentro\} \/>\}\s*<\/div>\s*$/);
    expect(home).toContain('<AppBottomBar active="home" center={accionDelCentro} centerRef={escanearRef} />');
    // La barra es la de siempre: sin la franja de D275.
    expect(renderToStaticMarkup(<AppBottomBar active="home" />)).toMatch(/^<div class="appbar-block">/);
    expect(css).not.toContain('.appbar-aviso');
  });

  it('🔴 D277 · la columna: el aviso toma el resto del alto y centra el texto; abajo, la barra y el círculo de Nueva', () => {
    const columna = de('.has-appbar .scroll.con-aviso-sin-mesas');
    for (const m of ['display: flex;', 'flex-direction: column;', 'padding-bottom: calc(var(--appbar-alto) + 32px);']) {
      expect(columna, m).toContain(m);
    }
    // Lo que sobresale el círculo es lo mismo que suma la columna.
    expect(de('.appbar-fab')).toContain('top: -26px;');
    const aviso = de('.aviso-sin-mesas');
    for (const m of ['flex: 1 0 auto;', 'justify-content: center;', 'padding: var(--sp-6) var(--sp-4);']) {
      expect(aviso, m).toContain(m);
    }
    expect(aviso).not.toMatch(/position:\s*(fixed|absolute)/);
    // En columna cada uno conserva su alto, y la sección de la mesa vacía no suma margen (no colapsa).
    expect(de('.has-appbar .scroll.con-aviso-sin-mesas > *')).toContain('flex-shrink: 0;');
    expect(de('.has-appbar .scroll.con-aviso-sin-mesas > .home-mesa:empty')).toContain('display: none;');
    expect(home).toContain("<div className={`scroll${avisoSinMesas ? ' con-aviso-sin-mesas' : ''}`}>");
  });
});

describe('🔴 D265 → D283 · las pestañas del encabezado en negrita, en toda la clase', () => {
  const tabs = [{ id: 'cuenta', label: 'Pago' }, { id: 'estadisticas', label: 'Estadísticas' }, { id: 'viajes', label: 'Viajes' }];

  it('D283 supersede «sólo Inicio» (D265): `BubbleTabs` ya no tiene la prop ni la clase `btabs--negrita`; el peso es de `.btab`', () => {
    expect(renderToStaticMarkup(<BubbleTabs tabs={tabs} active="cuenta" onSelect={nada} />)).toMatch(/^<div class="btabs" role="tablist">/);
    const fuente = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
    for (const ruta of ['../HomeScreen.tsx', '../SocialScreen.tsx', './BalanceScreen.tsx', '../../components/AppHeader.tsx']) {
      expect(fuente(ruta), ruta).not.toMatch(/negrita\s*[=/}]|btabs--negrita/);
    }
  });
});

describe('🔴 D291 · «+ Gasto», opción 2a: unido a la burbuja, a la derecha', () => {
  const gastos = (html: string) => [...html.matchAll(/<button type="button" class="viaje-gasto" aria-label="([^"]*)">([\s\S]*?)<\/button>/g)]
    .map((m) => ({ aria: m[1], texto: texto(m[2]!) }));
  const tarjetas = (html: string) => html.split('<div class="viaje-tarjeta">').slice(1).map((t) => t.split('<div class="viaje-grupo">')[0]!);

  it('un cuadrado por viaje abierto, con «Gasto» a la vista y «Cargar un gasto a mano en {viaje}» para el lector de pantalla', () => {
    const html = vista([enLista({}), enLista({ id: 'v-2', nombre: 'Holbox', mi_balance_cents: 0 })]);
    expect(gastos(html)).toEqual([
      { aria: 'Cargar un gasto a mano en Cancún 2026', texto: 'Gasto' },
      { aria: 'Cargar un gasto a mano en Holbox', texto: 'Gasto' },
    ]);
    // El «+» es el ícono de la app, a 22 px.
    expect(html).toMatch(/class="viaje-gasto"[^>]*><svg width="22" height="22"[^>]*><path d="M12 5v14"/);
    expect(traducir('Cargar un gasto a mano en {0}', 'en', 'Holbox')).toBe('Add a manual expense to Holbox');
  });

  it('🔴 en la misma tarjeta: el botón del viaje, el divisor y el de gasto, hermanos (nunca un botón dentro de otro)', () => {
    const tarjeta = tarjetas(vista([enLista({})]))[0]!;
    expect(tarjeta).toMatch(/^<button type="button" class="viaje-burbuja"[^>]*>[\s\S]*?<\/button><span class="viaje-tarjeta-divisor" aria-hidden="true"><\/span><button type="button" class="viaje-gasto"[^>]*>[\s\S]*?<\/button><\/div>/);
    // Ninguno de los dos tiene otro botón adentro.
    for (const boton of tarjeta.split('</button>').slice(0, 2)) expect(boton.match(/<button/g)).toHaveLength(1);
    // La burbuja sigue con sus tres cosas: el gasto no está adentro de ella.
    expect(burbujas(vista([enLista({})]))[0]!.texto).not.toContain('Gasto');
  });

  it('🔴 un viaje esperando pagos no lo lleva: sin divisor ni botón, la burbuja ocupa toda la tarjeta', () => {
    const html = vista([enLista({ estado: 'esperando_pagos', transferencias_pendientes: 2 }), enLista({ id: 'v-2', nombre: 'Holbox' })]);
    expect(gastos(html)).toEqual([{ aria: 'Cargar un gasto a mano en Holbox', texto: 'Gasto' }]);
    const [esperando, abierto] = tarjetas(html);
    expect(esperando).toMatch(/^<button type="button" class="viaje-burbuja"[^>]*>[\s\S]*?<\/button><\/div>/);
    expect(esperando).not.toContain('viaje-tarjeta-divisor');
    expect(abierto).toContain('viaje-tarjeta-divisor');
  });

  it('🔴 el orden en el grupo: la tarjeta y después los restaurantes pendientes, afuera de ella', () => {
    const p: PendientesDeViajes = { 'v-1': [{ ticket_id: 'tk-3', lugar: 'Tacos El Güero', tipo_lugar: 'restaurante', faltan: 1 }] };
    const grupo = vista([enLista({})], { pendientes: p }).split('<div class="viaje-grupo">')[1]!;
    const clases = [...grupo.matchAll(/<button type="button" class="([^"]+)"/g)].map((m) => m[1]);
    expect(clases).toEqual(['viaje-burbuja', 'viaje-gasto', 'viaje-pendiente']);
    expect(grupo.indexOf('</div><button type="button" class="viaje-pendiente"')).toBeGreaterThan(0);
  });

  it('abre la Carga manual de ESE viaje', () => {
    const fuente = readFileSync(new URL('./ViajesEnInicio.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain("onClick={() => navigate('viaje-gasto', v.id)}");
  });

  it('las medidas de la especificación (§1 bis): 76 de ancho, columna centrada con gap 4, 14/700; divisor de 1 px; el foco por dentro', () => {
    const css = readFileSync(new URL('./inicio.css', import.meta.url), 'utf8');
    const regla = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
    for (const m of ['flex: none;', 'width: 76px;', 'flex-direction: column;', 'align-items: center;', 'justify-content: center;', 'gap: 4px;',
      'background: transparent;', 'border: 0;', 'font-family: var(--font-display);', 'font-size: 14px;', 'font-weight: 700;', 'color: var(--text);']) {
      expect(regla('.viaje-gasto'), m).toContain(m);
    }
    expect(regla('.viaje-gasto')).not.toMatch(/border-radius|box-shadow|align-self/);
    expect(regla('.viaje-gasto svg path')).toContain('stroke-width: 2.2;');
    for (const m of ['flex: none;', 'width: 1px;', 'background: var(--border);']) expect(regla('.viaje-tarjeta-divisor'), m).toContain(m);
    expect(regla('.viaje-tarjeta > button:focus-visible')).toMatch(/outline: 2px solid var\(--action\);\s*outline-offset: -3px;/);
  });
});

it('la burbuja cuenta las otras monedas y lee el saldo con separadores de México', () => {
  const [burbuja] = burbujas(vista([enLista({ moneda: 'EUR', monedas: [
    { moneda: 'MXN', gasto_del_grupo_cents: 666000, mi_balance_cents: -54200 },
    { moneda: 'EUR', gasto_del_grupo_cents: 250100, mi_balance_cents: 125050 },
  ] })]));
  expect(burbuja!.texto).toContain('€1,250.50 +1');
  expect(burbuja!.aria).toContain('1,250.50 euros');
  expect(burbuja!.aria).toContain('542 pesos mexicanos');
});

it('C426 · al esperar pagos manda el cierre en pesos aunque la moneda principal tenga otro signo', () => {
  for (const mi_balance_cents of [-54200, 0, 100]) {
    const viaje = enLista({ estado: 'esperando_pagos', transferencias_pendientes: 2, mi_balance_cents });
    expect(burbujas(vista([{ ...viaje, moneda: 'EUR', monedas: [
      { moneda: 'EUR', gasto_del_grupo_cents: 5000, mi_balance_cents: 2300 },
      { moneda: 'MXN', gasto_del_grupo_cents: 120000, mi_balance_cents: -92000 },
    ] }]))).toEqual(burbujas(vista([viaje])));
  }
});
