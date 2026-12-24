import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { FilaDeslizable } from '../../components/FilaDeslizable';
import { HojaDeDecision } from '../../components/HojaDeDecision';
import { api } from '../../api';
import { UltimoVisto, ultimoVisto } from '../../api/ultimoVisto';
import { HttpError, HttpNetworkError } from '../../api/http';
import { Dias, Itinerario } from './Itinerario';
import { EditarActividad } from './EditarActividad';
import { HojaDeLista, HojaDeNota, NotasScreen, PizarronVista } from './NotasScreen';
import { MockApiError } from '../../api/mock/mockApi';
import { IdiomaProvider, traducir } from '../../i18n/idioma';
import type { DetalleViaje, MiembroViaje, TicketEnViaje, TransferenciaViaje, VistaPreviaCierre } from '../../api/viajes';
import { ConfiguracionDelViaje } from './ConfiguracionDelViaje';
import { BalanceVista, LugarAgrupado, PestanasDeBalance } from './BalanceScreen';
import { agruparConsumos } from './consumosPorLugar';
import {
  ViajeScreen, DesplegableMiembros, mensajeAlQuitarMiembro,
  HojaModal,
  MontoDeBalance,
  HojaCerrarVista,
  HojaNoPuedeSalirVista,
  HojaSalirVista,
  ViajeVista,
  type CargaDeViaje,
  type ViajeVistaProps,
} from './ViajeScreen';

/**
 * AF-VIAJES · D242 · las vistas puras del viaje (1g, 1m, 1n, 1o, 1p, 1q) y del
 * balance (1l), renderizadas en Node sin DOM. Los efectos no corren acá: la
 * red y el estado viven en los contenedores. Se mira el TEXTO que ve la
 * persona (sin etiquetas) y, donde importa, el marcado.
 */

const IDS = { yo: 'm-ana', luis: 'm-luis', sofia: 'm-sofia', diego: 'm-diego' } as const;

function miembro(id: string, first: string, last: string, extra: Partial<MiembroViaje> = {}): MiembroViaje {
  return { id, first_name: first, last_name: last, username: null, eliminada: false, es_yo: false, balance_cents: 0, falta_elegir: 0, has_avatar: false, monedas: [], pagado_cents: 0, ...extra };
}

const MIEMBROS: MiembroViaje[] = [
  miembro(IDS.yo, 'Ana', 'López', { es_yo: true, balance_cents: -54200, username: 'ana.lopez', pagado_cents: 96000 }),
  miembro(IDS.luis, 'Luis', 'Pérez', { balance_cents: 181900, username: 'luis.perez', pagado_cents: 404000, has_avatar: true }),
  miembro(IDS.sofia, 'Sofía', 'Ramírez', { balance_cents: -23000, username: 'sofia.ramirez', pagado_cents: 128000 }),
  miembro(IDS.diego, 'Diego', 'Torres', { balance_cents: -104700, falta_elegir: 1, username: 'diego.torres', pagado_cents: 38000 }),
];

function ticket(extra: Partial<TicketEnViaje>): TicketEnViaje {
  const t = {
    id: 'tk-1', lugar: 'Mariscos El Faro', tipo_lugar: 'restaurante', fecha_ticket: '2026-10-08', hora_ticket: '21:40',
    cargado_en: '2026-10-09T03:40:00.000Z', forma: 'consumo', pagado_por: IDS.luis, pagaste_tu: false,
    te_toca_cents: 53000, falta_que_elija: 1, moneda: 'MXN', sin_repartir_cents: 56500, monto_cents: 159000, origen: 'escaneo',
    puede_eliminar: false, presentes: [], personal: false, servicio_cents: 0, descuentos_cents: 0, iva_aparte_cents: 0, ...extra,
  } as const;
  // D278-2 · el total impreso, con la identidad del contrato.
  const total = extra.total_cents ?? t.monto_cents + t.servicio_cents + t.iva_aparte_cents - t.descuentos_cents;
  // D263 · con un solo pagador, uno con el total.
  return { ...t, total_cents: total, pagadores: extra.pagadores ?? [{ miembro_id: t.pagado_por, monto_cents: total }] };
}

const TICKETS: TicketEnViaje[] = [
  ticket({}),
  ticket({ id: 'tk-2', lugar: 'Café Caribe', tipo_lugar: 'cafe', fecha_ticket: '2026-10-07', pagado_por: IDS.diego, forma: 'total', te_toca_cents: 0, falta_que_elija: 0, moneda: 'MXN', sin_repartir_cents: 0, monto_cents: 38000 }),
  ticket({ id: 'tk-3', lugar: null, tipo_lugar: 'bar', fecha_ticket: '2026-10-06', pagado_por: IDS.yo, pagaste_tu: true, forma: 'iguales', te_toca_cents: 24000, falta_que_elija: 0, moneda: 'MXN', sin_repartir_cents: 0, monto_cents: 96000, origen: 'manual' }),
];

function viaje(extra: Partial<DetalleViaje> = {}): DetalleViaje {
  return {
    id: 'v-1', nombre: 'Cancún 2026', fecha_desde: '2026-10-05', fecha_hasta: '2026-10-11', estado: 'abierto',
    creado_en: '2026-10-01T15:00:00.000Z', mi_miembro_id: IDS.yo, miembros: MIEMBROS, invitados: [],
    destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: -54200, gasto_del_grupo_cents: 666000, tickets: TICKETS,
    sin_repartir: [{ moneda: 'MXN', ticket_id: 'tk-1', lugar: 'Mariscos El Faro', fecha_ticket: '2026-10-08', monto_cents: 56500, faltan: [IDS.diego] }],
    transferencias: [], transferencias_pendientes: 0, color: null, has_photo: false, hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null,
    notas: { escribieron: 0, total: 4, nuevo: false }, ...extra,
  };
}

function tr(id: string, de: string, a: string, cents: number, estado: TransferenciaViaje['estado'], mia: TransferenciaViaje['mia']): TransferenciaViaje {
  return { id, de, a, monto_cents: cents, estado, mia };
}

const nada = () => undefined;
const ACCIONES: Omit<ViajeVistaProps, 'carga' | 'marcando'> = {
  onReintentar: nada, onVerViajes: nada, onVerBalance: nada, onCargaManual: nada, onConfiguracion: nada, onAbrirTicket: nada,
  onSalir: nada, onMarcar: nada, onRecibir: nada, onNotas: nada,
};

const listo = (v: DetalleViaje): CargaDeViaje => ({ tipo: 'listo', viaje: v });

/** Lo que se lee: sin etiquetas ni los separadores que mete el SSR entre textos. */
function texto(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const vista = (carga: CargaDeViaje, marcando: string | null = null) =>
  renderToStaticMarkup(<ViajeVista carga={carga} marcando={marcando} {...ACCIONES} />);

describe('D245 · el viaje abierto, más simple', () => {
  const html = vista(listo(viaje()));
  const leido = texto(html);

  it('la burbuja dice sólo el nombre: sin fechas, sin avatares, sin «Tú, Luis…»', () => {
    // D285 · la tarjeta blanca con el cuadro del viaje (sin color ni foto, la inicial sobre el turquesa) y el nombre solo.
    // D297 · y, a la derecha, el divisor y el engranaje de la Configuración.
    expect(html).toMatch(/<div class="title-card vjv-titulo-con-engranaje"><div class="title-card-fila"><span class="title-card-cuadro vj-cuadro" style="background:#0F766E" aria-hidden="true">C<\/span><div class="title-card-textos"><h1 class="title-card-title">Cancún 2026<\/h1><\/div><\/div><span class="vjv-titulo-divisor" aria-hidden="true"><\/span><button type="button" class="vjv-titulo-engranaje" aria-label="Configuración del viaje"><svg[^>]*>[\s\S]*?<\/svg><\/button><\/div>/);
    expect(leido).not.toContain('5–11 oct');
    expect(leido).not.toContain('Tú, Luis');
  });

  it('🔴 D285 · la tarjeta queda blanca aunque el viaje tenga color: el color o la foto van sólo en el cuadro', () => {
    const conColor = renderToStaticMarkup(<ViajeVista carga={listo(viaje({ color: 'rojo' }))} marcando={null} {...ACCIONES} />);
    expect(conColor).toContain('<div class="title-card vjv-titulo-con-engranaje"><div class="title-card-fila"><span class="title-card-cuadro vj-cuadro" style="background:#B91C1C" aria-hidden="true">C</span>');
    expect(conColor).not.toContain('vj-titulo-color');
    const conFoto = renderToStaticMarkup(
      <ViajeVista carga={listo(viaje({ color: 'azul', has_photo: true }))} marcando={null} {...ACCIONES} fotoDelViaje="blob:foto-viaje" />,
    );
    expect(conFoto).toContain('<button type="button" class="vj-abrir-foto" aria-label="Ver la foto del viaje"><span class="title-card-cuadro vj-cuadro" style="background:#1D4ED8" aria-hidden="true"><img class="vj-insignia-foto" src="blob:foto-viaje" alt=""/></span></button><div class="title-card-textos"><h1 class="title-card-title">Cancún 2026</h1></div>');
    // Esperando pagos, también: blanca, con el color en el cuadro.
    const esperando = renderToStaticMarkup(
      <ViajeVista carga={listo(viaje({ color: 'naranja', estado: 'esperando_pagos', transferencias_pendientes: 1 }))} marcando={null} {...ACCIONES} />,
    );
    expect(esperando).toContain('<div class="title-card"><div class="title-card-fila"><span class="title-card-cuadro vj-cuadro" style="background:#C2410C" aria-hidden="true">C</span>');
    expect(esperando).not.toContain('vj-titulo-color');
  });

  it('🔴 enseguida el balance como monto: la deuda en rojo con «−», sin «Debes» a la vista', () => {
    expect(html).toContain('<p data-guia="mi-balance" class="vjv-monto vjv-monto-deuda"><span aria-hidden="true">\u2212$542</span><span class="vj-oculto">Debes $542</span></p>');
    expect(leido.indexOf('\u2212$542')).toBeLessThan(leido.indexOf('Miembros'));
  });

  it('🔴 a favor en verde y cero en negro; el lector de pantalla oye «Te deben» o «Estás a mano»', () => {
    expect(vista(listo(viaje({ mi_balance_cents: 120000 }))))
      .toContain('<p data-guia="mi-balance" class="vjv-monto vjv-monto-a-favor"><span aria-hidden="true">$1,200</span><span class="vj-oculto">Te deben $1,200</span></p>');
    expect(vista(listo(viaje({ mi_balance_cents: 0 }))))
      .toContain('<p data-guia="mi-balance" class="vjv-monto vjv-monto-cero"><span aria-hidden="true">$0</span><span class="vj-oculto">Estás a mano</span></p>');
  });

  it('se van «Tu balance», «Gasto del grupo», «Tickets · N» y la lista de tickets', () => {
    for (const fuera of ['Tu balance', 'Gasto del grupo', 'Tickets ·', 'Todavía no hay tickets', 'Mariscos El Faro', 'Te toca', 'Estás a mano', 'Te deben']) {
      expect(leido, fuera).not.toContain(fuera);
    }
  });

  it('«Miembros» cerrado: el título y cuántos, sin la lista', () => {
    expect(html).toContain('aria-expanded="false"');
    expect(leido).toContain('Miembros 4');
    expect(leido).not.toContain('Sofía Ramírez');
  });

  it('🔴 D250 · D255-7 · D279 · D290 · D297 · el orden: monto, Miembros, «Agregar gasto» a todo el ancho (sin «Escanear ticket»), «Ver balance», «Notas» y el aviso', () => {
    // «Debes $542» es el texto oculto para el lector de pantalla, junto al monto. D297: la fila «Configuración» pasó al
    // engranaje de la tarjeta de título.
    expect(leido).toMatch(/\u2212\$542 Debes \$542 Miembros 4 Agregar gasto Ver balance del viaje Notas 0 de 4 escribieron Toca el para cargar un ticket$/);
    expect(html).toMatch(/<div class="vjv-acciones vjv-acciones-una"><button[^>]*>.*?Agregar gasto<\/button><\/div>/);
    expect(leido).not.toContain('Escanear ticket');
  });

  it('🔴 D279 · sin «Cerrar viaje» ni «Salir del viaje» (pasaron a Configuración): en su lugar, el aviso con la cámara', () => {
    expect(leido).not.toMatch(/Cerrar viaje|Salir del viaje/);
    expect(html).not.toContain('vjv-pie-abierto');
    expect(html).toMatch(/<div class="vjv-aviso-cargar"><div class="aviso-sin-mesas-cuerpo"><span>Toca el<\/span><span class="aviso-sin-mesas-camara" role="img" aria-label="ícono de cámara"><svg/);
    // Es lo último del viaje: va en el medio del espacio libre de ahí hasta el círculo de Nueva.
    expect(html).toMatch(/para cargar un ticket<\/span><\/div><\/div><\/div>$/);
    expect(html).toContain('class="scroll vj-scroll vjv-scroll-abierto"');
    expect(html).toMatch(/class="btn btn-primary"[^>]*>.*?Agregar gasto<\/button>/);
  });

  it('🔴 D279 · el aviso toma el resto del alto y centra la línea; nunca fijo; nada se encoge', () => {
    const css = readFileSync(new URL('./viaje.css', import.meta.url), 'utf8');
    const regla = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
    for (const m of ['flex: 1 0 auto;', 'justify-content: center;', 'padding: var(--sp-3) var(--sp-4);']) expect(regla('.vjv-aviso-cargar'), m).toContain(m);
    expect(regla('.vjv-aviso-cargar')).not.toMatch(/position:\s*(fixed|absolute)/);
    expect(regla('.vjv-scroll-abierto > *')).toContain('flex-shrink: 0;');
    // El aire de abajo sigue medido contra el círculo de Nueva.
    expect(regla('.has-appbar .scroll.vjv-scroll-abierto')).toContain('padding-bottom: calc(56px + var(--appbar-pie) + 26px + var(--sp-3));');
  });
});

describe('estados sin viaje', () => {
  it('cargando: esqueleto, sin datos inventados', () => {
    const html = vista({ tipo: 'cargando' });
    expect(html).toContain('aria-busy="true"');
    expect(texto(html)).toBe('Viajes');
  });
  it('sin red: «No pudimos cargar el viaje» con «Reintentar»', () => {
    expect(texto(vista({ tipo: 'error' }))).toContain('No pudimos cargar el viaje Revisa la conexión y prueba de nuevo. Reintentar');
  });
  it('404 uniforme: «Este viaje ya no está disponible.» con «Ver tus viajes»', () => {
    expect(texto(vista({ tipo: 'no_disponible' }))).toContain('Este viaje ya no está disponible. Ver tus viajes');
  });
});

describe('1n · debo: transferencias sugeridas', () => {
  const esperando = (mia: TransferenciaViaje) => viaje({
    estado: 'esperando_pagos', sin_repartir: [], transferencias_pendientes: 3,
    transferencias: [
      mia,
      tr('t2', IDS.sofia, IDS.luis, 23000, 'pendiente', null),
      tr('t3', IDS.diego, IDS.luis, 161200, 'marcada', null),
    ],
  });

  it('título con el gasto del grupo y «Esperando pagos · faltan 3»; la mía primero, con «Ya pagué»', () => {
    const html = vista(listo(esperando(tr('t1', IDS.yo, IDS.luis, 54200, 'pendiente', 'debo'))));
    const leido = texto(html);
    expect(leido).toContain('Cancún 2026 Gasto del grupo $6,660 Esperando pagos · faltan 3');
    expect(leido).toContain('Transferencias sugeridas · 3 AL Tú le transfieres $542 a Luis Pérez Hazla desde tu banco y márcala aquí. Ya pagué');
    expect(html).toContain('<strong>$542</strong>');
    expect(leido).toContain('Sofía Ramírez le transfiere $230 a Luis Pérez Pendiente');
    // La marcada ajena sigue «Pendiente» hasta que confirma quien recibe.
    expect(leido).toContain('Diego Torres le transfiere $1,612 a Luis Pérez Pendiente');
    expect(leido).toContain('PayMe no mueve dinero. Cada uno transfiere desde su banco y lo marca aquí.');
    // En esperando pagos no se cargan tickets ni se cierra.
    expect(leido).not.toContain('Escanear ticket');
    expect(leido).not.toContain('Cerrar viaje');
  });

  it('marcada: «Esperando que Luis confirme» y «Deshacer»', () => {
    const leido = texto(vista(listo(esperando(tr('t1', IDS.yo, IDS.luis, 54200, 'marcada', 'debo')))));
    expect(leido).toContain('Tú le transfieres $542 a Luis Pérez Esperando que Luis confirme Deshacer');
    expect(leido).not.toContain('Ya pagué');
  });

  it('mientras se manda una marca, los botones quedan apagados', () => {
    const html = vista(listo(esperando(tr('t1', IDS.yo, IDS.luis, 54200, 'pendiente', 'debo'))), 't1');
    expect(html).toMatch(/<button type="button" class="btn btn-navy" disabled="">Ya pagué<\/button>/);
  });

  it('anulada por una baja: lo dice con palabras', () => {
    const v = viaje({ estado: 'esperando_pagos', sin_repartir: [], transferencias_pendientes: 1, transferencias: [
      tr('t1', IDS.yo, IDS.luis, 54200, 'pendiente', 'debo'),
      tr('t2', IDS.sofia, 'm-baja', 100, 'anulada_por_baja', null),
    ] });
    expect(texto(vista(listo(v)))).toContain('Sofía Ramírez le transfiere $1 a Cuenta eliminada Anulada: una de las cuentas se dio de baja.');
  });
});

describe('1o · me deben', () => {
  const v = viaje({
    estado: 'esperando_pagos', mi_miembro_id: IDS.luis, sin_repartir: [], transferencias_pendientes: 3,
    miembros: MIEMBROS.map((m) => ({ ...m, es_yo: m.id === IDS.luis })),
    transferencias: [
      tr('t1', IDS.yo, IDS.luis, 54200, 'marcada', 'me_deben'),
      tr('t2', IDS.sofia, IDS.luis, 23000, 'pendiente', 'me_deben'),
      tr('t3', IDS.diego, IDS.luis, 161200, 'pagada', 'me_deben'),
    ],
  });
  const html = vista(listo(v));
  const leido = texto(html);

  it('«Te transfieren»: quien marcó trae la nota, «No me llegó» y «Recibí»', () => {
    expect(leido).toContain('Te transfieren AL Ana López @ana.lopez $542 Ana marcó que te pagó. Revisa tu banco y confírmalo. No me llegó Recibí');
    expect(leido).not.toContain('Transferencias sugeridas');
  });

  it('pendiente: «Pendiente» y un «Recibí» chico (D242-1 deja confirmar sin marca); pagada: «Pagado»', () => {
    expect(leido).toContain('Sofía Ramírez @sofia.ramirez $230 Pendiente Recibí');
    expect(leido).toContain('Diego Torres @diego.torres $1,612 Pagado');
  });

  it('la marcada va destacada sola; las demás comparten tarjeta', () => {
    expect(html.match(/vjv-tr vjv-tr-destacada/g)).toHaveLength(1);
    expect(html.match(/vjv-tr-grupo/g)).toHaveLength(1);
  });
});

describe('1p · lo mío ya está', () => {
  const v = viaje({
    estado: 'esperando_pagos', sin_repartir: [], transferencias_pendientes: 2,
    transferencias: [
      tr('t1', IDS.yo, IDS.luis, 54200, 'pagada', 'debo'),
      tr('t2', IDS.sofia, IDS.luis, 23000, 'pendiente', null),
      tr('t3', IDS.diego, IDS.luis, 161200, 'marcada', null),
    ],
  });
  const html = vista(listo(v));
  const leido = texto(html);

  it('H02 · también acá, con lo mío ya confirmado, «Salir del viaje» al pie', () => {
    expect(leido).toMatch(/Salir del viaje$/);
  });

  it('«Faltan 2 de 3 transferencias» con la barra partida y sin chip repetido en el título', () => {
    expect(leido).toContain('Cancún 2026 Gasto del grupo $6,660 Miembros 4 Faltan 2 de 3 transferencias');
    expect(leido).not.toContain('Esperando pagos · faltan');
    expect(html.match(/class="vjv-parte vjv-parte-llena"/g)).toHaveLength(1);
    expect(html.match(/class="vjv-parte"/g)).toHaveLength(2);
  });

  it('«Tú → Luis Pérez $542 Pagado», los demás por su nombre de pila', () => {
    expect(leido).toContain('AL Tú → Luis Pérez $542 Pagado');
    expect(leido).toContain('SR Sofía → Luis Pérez $230 Pendiente');
    expect(leido).toContain('DT Diego → Luis Pérez $1,612 Pendiente');
    expect(leido).toContain('Cuando todas estén pagadas, el viaje pasa a Cerrados. PayMe no mueve dinero.');
  });
});

describe('1m · la hoja de cierre', () => {
  const preview: VistaPreviaCierre = {
    todos_eligieron: false, tickets: 3,
    asignaciones: [{ ticket_id: 'tk-1', lugar: 'Mariscos El Faro', fecha_ticket: '2026-10-08', miembro_id: IDS.diego, monto_cents: 56500 }],
    balances: [], transferencias: [],
  };
  const hoja = (p: VistaPreviaCierre | null, fallo = false, enviando = false) => renderToStaticMarkup(
    <HojaCerrarVista viaje={viaje()} preview={p} fallo={fallo} enviando={enviando} onConfirmar={nada} onRevisar={nada} onReintentar={nada} />);

  it('el texto del diseño, con quién no eligió y a quién se le asigna', () => {
    expect(texto(hoja(preview))).toBe(
      '¿Cerrar Cancún 2026? Ya no se pueden cargar tickets. PayMe calcula lo que debe cada uno y sugiere quién le transfiere a quién. '
      + 'Diego Torres todavía no eligió en Mariscos El Faro del 8 oct. Si cierras ahora, los $565 que faltan se le asignan a Diego. '
      + 'Les avisamos a todos que cerraste el viaje. Cerrar viaje Revisar tickets');
  });

  it('todos eligieron: la frase en positivo', () => {
    expect(texto(hoja({ ...preview, todos_eligieron: true, asignaciones: [] }))).toContain('Todos eligieron lo suyo en los 3 tickets.');
  });

  it('mientras carga no se puede cerrar a ciegas; si falla, «Reintentar»', () => {
    expect(hoja(null)).toMatch(/<button type="button" class="btn btn-navy" disabled="">Cerrar viaje<\/button>/);
    expect(texto(hoja(null, true))).toContain('Revisa la conexión y prueba de nuevo. Reintentar');
  });
});

describe('salir y 1q', () => {
  it('la confirmación: «¿Salir de Cancún 2026?»', () => {
    expect(texto(renderToStaticMarkup(<HojaSalirVista nombre="Cancún 2026" enviando={false} onConfirmar={nada} onCancelar={nada} />)))
      .toBe('¿Salir de Cancún 2026? Ya no vas a ver los tickets de este viaje. Salir del viaje Cancelar');
  });

  it('la hoja de salir explica que eres la única persona en un ticket', () => {
    const razon = { tipo: 'motivo', motivo: 'only_present_in_ticket' } as const;
    expect(texto(renderToStaticMarkup(<HojaNoPuedeSalirVista viaje={viaje()} razon={razon} onEntendido={nada} />)))
      .toBe('Todavía no puedes salir de Cancún 2026 Eres la única persona en un ticket. Pide que marquen a alguien más. Entendido');
  });

  it('1q: «Todavía no puedes salir de Cancún 2026» con el motivo del dueño', () => {
    const tickets = [ticket({ id: 'a' }), ticket({ id: 'b' }), ticket({ id: 'c' }), ticket({ id: 'd' })];
    const razon = { tipo: 'motivo', motivo: 'selection' } as const;
    expect(texto(renderToStaticMarkup(<HojaNoPuedeSalirVista viaje={viaje({ tickets })} razon={razon} onEntendido={nada} />)))
      .toBe('Todavía no puedes salir de Cancún 2026 Ya elegiste consumos en 4 tickets. Podrás salir cuando se cierre el viaje '
        + 'y tus transferencias estén confirmadas. Entendido');
  });

  it('H02 · con transferencias tuyas sin confirmar, la hoja dice cuántas', () => {
    const razon = { tipo: 'pendientes', pendientes: 2 } as const;
    expect(texto(renderToStaticMarkup(<HojaNoPuedeSalirVista viaje={viaje()} razon={razon} onEntendido={nada} />)))
      .toBe('Todavía no puedes salir de Cancún 2026 Tienes 2 transferencias sin confirmar. '
        + 'Podrás salir cuando todas estén confirmadas. Entendido');
  });

  it('🔴 H02 · «Salir del viaje» también con el viaje en esperando pagos, al pie', () => {
    const v = viaje({ estado: 'esperando_pagos', sin_repartir: [], transferencias_pendientes: 1, transferencias: [
      tr('t1', IDS.yo, IDS.luis, 54200, 'pendiente', 'debo'),
    ] });
    const leido = texto(vista(listo(v)));
    expect(leido).toMatch(/Salir del viaje$/);
  });
});

describe('D245 · Balance: «Consumos» y «Miembros»', () => {
  const balance = (carga: CargaDeViaje, opcion: 'consumos' | 'miembros' = 'consumos', fotoDe?: (id: string) => string | null) =>
    renderToStaticMarkup(
      <BalanceVista carga={carga} opcion={opcion} onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} fotoDe={fotoDe} />,
    );

  it('🔴 D255-3 · sin la burbuja «Balance»: el contenido va en la tarjeta montada, pegada a la pestaña elegida', () => {
    const html = balance(listo(viaje()));
    expect(html).not.toContain('title-card');
    expect(texto(html)).not.toMatch(/^Balance/);
    expect(html).toMatch(/^<div class="scroll"><div class="mounted-card seam-left vjb-tarjeta">/);
    expect(balance(listo(viaje()), 'miembros')).toMatch(/^<div class="scroll"><div class="mounted-card seam-right vjb-tarjeta">/);
    expect(texto(html)).not.toContain('se actualiza con cada ticket');
    expect(texto(html)).not.toContain('Ves cuánto debe');
  });

  it('🔴 D255-3 · las dos opciones son el BubbleTabs de Inicio, a medias: «Consumos» primero y elegida', () => {
    const html = renderToStaticMarkup(<PestanasDeBalance opcion="consumos" onOpcion={nada} />);
    expect(html).toMatch(/^<div class="btabs btabs-2" role="tablist">/);
    expect(texto(html)).toBe('Consumos Miembros');
    expect(html).toMatch(/<button data-guia="tab-consumos" type="button" role="tab" aria-selected="true" class="btab on">Consumos<\/button>/);
  });

  it('🔴 D255-3 · la pantalla lleva las pestañas en la cabecera con «Volver», no en el contenido', () => {
    const fuente = readFileSync(new URL('./BalanceScreen.tsx', import.meta.url), 'utf8');
    expect(fuente).toMatch(/<AppHeaderBack\s+nombreDePila=\{[^}]+\}\s+onBack=\{[^}]+\}\s+tabs=\{<PestanasDeBalance opcion=\{opcion\} onOpcion=\{setOpcion\} \/>\}/);
  });

  it('🔴 Consumos: los tickets del dueño, el más nuevo arriba, con el lugar y el total; nunca qué eligió nadie', () => {
    const leido = texto(balance(listo(viaje())));
    // Respuesta A: el total de cada uno (`monto_cents`), no lo que me toca.
    // D262 · sólo el ítem: sin la fecha ni quién pagó (eso se ve al entrar).
    expect(leido).toContain('Mariscos El Faro Falta que elija 1 $1,590');
    expect(leido).toContain('Café Caribe $380');
    expect(leido).toContain('Bar $960');
    expect(leido).not.toMatch(/\d+ oct|Pagó|Pagaste tú/);
    expect(leido).not.toContain('$530');
    expect(leido).not.toContain('$240');
    expect(leido.indexOf('Mariscos')).toBeLessThan(leido.indexOf('Café Caribe'));
    expect(leido.indexOf('Café Caribe')).toBeLessThan(leido.indexOf('Bar $960'));
    // Sin el «Debe / Le deben» de cada uno ni el aviso de «sin repartir» (respuesta C).
    expect(leido).not.toMatch(/Le deben|Debe \$|sin repartir/);
  });

  it('🔴 D276-3 · en Consumos, mi gasto personal lleva el chip «Personal»; los demás, no', () => {
    const v = viaje({ tickets: TICKETS.map((tk) => (tk.id === 'tk-3' ? { ...tk, personal: true } : tk)) });
    const html = balance(listo(v));
    expect(html.match(/vjv-chip vjv-chip-personal/g)).toHaveLength(1);
    const filas = html.split('<li>').slice(1);
    expect(filas.map((f) => f.includes('>Personal<'))).toEqual([false, false, true]);
    expect(balance(listo(viaje()))).not.toContain('vjv-chip-personal');
  });

  it('🔴 D256 · deslizar para eliminar sólo donde el dueño dice `puede_eliminar`; las demás filas no se deslizan', () => {
    const v = viaje({ tickets: TICKETS.map((tk) => (tk.id === 'tk-3' ? { ...tk, puede_eliminar: true } : tk)) });
    const deslizar = { abierta: null, onAbrir: nada, onCerrar: nada, onEliminar: nada };
    const html = renderToStaticMarkup(
      <BalanceVista carga={listo(v)} opcion="consumos" onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} deslizar={deslizar} />,
    );
    // Una sola fila con el gesto, la del bar que pagué, y su «Eliminar» con el nombre del lugar.
    expect(html.match(/class="deslizable[ "]/g)).toHaveLength(1);
    expect(html.match(/aria-label="Eliminar [^"]*"/g)).toEqual(['aria-label="Eliminar Bar"']);
    const filas = html.split('<li>').slice(1);
    expect(filas.map((f) => f.includes('deslizable'))).toEqual([false, false, true]);
    // Abierta, la marca la pantalla (una sola a la vez).
    const abierta = renderToStaticMarkup(
      <BalanceVista carga={listo(v)} opcion="consumos" onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada}
        deslizar={{ ...deslizar, abierta: 'tk-3' }} />,
    );
    expect(abierta).toContain('deslizable deslizable--abierta');
  });

  it('control · sin `puede_eliminar` en ninguno, o sin el gesto, ninguna fila se desliza', () => {
    const deslizar = { abierta: null, onAbrir: nada, onCerrar: nada, onEliminar: nada };
    const sin = renderToStaticMarkup(
      <BalanceVista carga={listo(viaje())} opcion="consumos" onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} deslizar={deslizar} />,
    );
    expect(sin).not.toContain('deslizable');
    const todos = viaje({ tickets: TICKETS.map((tk) => ({ ...tk, puede_eliminar: true })) });
    expect(balance(listo(todos))).not.toContain('deslizable');
  });

  it('sin consumos: «Todavía no hay consumos.»', () => {
    expect(texto(balance(listo(viaje({ tickets: [], sin_repartir: [] }))))).toContain('Todavía no hay consumos.');
  });

  it('Miembros: cada uno con «Pagó» y el monto del dueño (`pagado_cents`; la app no lo calcula)', () => {
    const leido = texto(balance(listo(viaje()), 'miembros'));
    expect(leido).toContain('AL Tú Pagó $960');
    expect(leido).toContain('LP Luis Pérez Pagó $4,040');
    expect(leido).toContain('SR Sofía Ramírez Pagó $1,280');
    expect(leido).toContain('DT Diego Torres Pagó $380');
    expect(leido).not.toContain('Mariscos');
    // Un `null` (de los demás, sólo en un viaje cerrado) no se inventa: «—».
    const sinDato = viaje({ miembros: MIEMBROS.map((m) => (m.es_yo ? m : { ...m, pagado_cents: null, balance_cents: null })) });
    expect(texto(balance(listo(sinDato), 'miembros'))).toContain('LP Luis Pérez Pagó —');
  });

  it('D245 · Miembros con la foto de quien la tiene; los demás, iniciales', () => {
    const fotoDe = (id: string) => (id === IDS.luis ? 'blob:foto-de-luis' : null);
    const html = balance(listo(viaje()), 'miembros', fotoDe);
    expect(html).toContain('<img class="vj-avatar-foto" src="blob:foto-de-luis" alt=""/>');
    expect(html.match(/<img /g)).toHaveLength(1);
    const leido = texto(html);
    expect(leido).toContain('Luis Pérez Pagó $4,040');
    expect(leido).not.toContain('LP Luis');
    expect(leido).toContain('AL Tú');
  });

  it('404: «Este viaje ya no está disponible.»', () => {
    expect(texto(balance({ tipo: 'no_disponible' }))).toBe('Este viaje ya no está disponible. Ver tus viajes');
  });
});

describe('los textos de estas pantallas', () => {
  const fuentes = ['./ViajeScreen.tsx', './BalanceScreen.tsx', './CargaManualScreen.tsx', './viajeView.ts', '../../i18n/viajes/viaje.ts']
    .map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');

  it('nunca «saldo» (D242: PayMe no guarda ni mueve dinero)', () => {
    expect(fuentes).not.toMatch(/saldo/i);
  });

  it('montos de centavos enteros: nada de «.00»', () => {
    expect(texto(vista(listo(viaje())))).not.toMatch(/\.00\b/);
  });
});

describe('🔴 D281 · Balance › Consumos: el mismo lugar en una fila que se abre', () => {
  const consumos = (tickets: TicketEnViaje[], deslizar?: Parameters<typeof BalanceVista>[0]['deslizar']) => renderToStaticMarkup(
    <BalanceVista carga={listo(viaje({ tickets }))} opcion="consumos" onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} deslizar={deslizar} />,
  );
  // El dueño los manda del más reciente al más viejo: Mariscos (8 oct), Café (7 oct), el bar sin lugar (6 oct) y Mariscos (5 oct).
  const OTRA_VEZ = ticket({ id: 'tk-4', lugar: 'MARISCOS  el faro ', fecha_ticket: '2026-10-05', falta_que_elija: 0, monto_cents: 41000, puede_eliminar: true });
  const CON_REPETIDO = [...TICKETS, OTRA_VEZ];

  it('una fila por lugar en la posición de su visita más reciente: lugar, «2 veces», el total y la flecha; cerrada', () => {
    const html = consumos(CON_REPETIDO);
    const filas = html.split('<li>').slice(1);
    expect(filas).toHaveLength(3);
    expect(filas[0]).toMatch(/^<button type="button" class="vjb-consumo vjb-lugar" aria-expanded="false" aria-controls="vjb-lugar-tk-1">/);
    expect(texto(filas[0]!)).toBe('Mariscos El Faro 2 veces Falta que elijan $2,000');
    expect(filas[0]).toContain('vjb-lugar-chev');
    expect(filas[0]).not.toContain('vjb-visitas');
    // Los que fueron una sola vez, como siempre.
    expect(filas[1]).toMatch(/^<button type="button" class="vjb-consumo">/);
    expect(texto(filas[1]!)).toBe('Café Caribe $380');
    expect(texto(filas[2]!)).toBe('Bar $960');
  });

  it('sin repetidos, Consumos queda como antes', () => {
    const html = consumos(TICKETS);
    expect(html).not.toContain('vjb-lugar');
    expect(html.split('<li>').slice(1).map((f) => f.startsWith('<button type="button" class="vjb-consumo">'))).toEqual([true, true, true]);
  });

  it('la fila del lugar no se desliza (eliminar es de cada visita); sin pendientes no lleva el chip', () => {
    const deslizar = { abierta: null, onAbrir: nada, onCerrar: nada, onEliminar: nada };
    const sinPendientes = CON_REPETIDO.map((tk) => ({ ...tk, falta_que_elija: 0, puede_eliminar: true }));
    const filas = consumos(sinPendientes, deslizar).split('<li>').slice(1);
    expect(filas[0]).toMatch(/^<button type="button" class="vjb-consumo vjb-lugar"/);
    expect(filas[0]).not.toContain('Falta que elijan');
    expect(filas[1]).toContain('deslizable');
  });

  it('abierta: cada visita con su fecha y su monto, de la más reciente a la más vieja (W-01), y la que se puede eliminar se desliza', () => {
    const lugar = agruparConsumos(CON_REPETIDO)[0]!;
    const deslizar = { abierta: null, onAbrir: nada, onCerrar: nada, onEliminar: nada };
    const html = renderToStaticMarkup(
      <LugarAgrupado lugar={lugar} abierto onAlternar={nada} onAbrirTicket={nada} deslizar={deslizar} />,
    );
    expect(html).toMatch(/aria-expanded="true" aria-controls="vjb-lugar-tk-1"/);
    expect(html).toContain('class="vjb-lugar-chev abierto"');
    expect(html).toContain('<ul class="vjb-visitas" id="vjb-lugar-tk-1" aria-label="Las veces en Mariscos El Faro">');
    const visitas = html.split('<ul class="vjb-visitas"')[1]!.split('<li>').slice(1);
    // La segunda se desliza: su «Eliminar» viene detrás.
    expect(visitas.map((v) => texto(v))).toEqual(['8 oct Falta que elija 1 $1,590', '5 oct $410 Eliminar']);
    expect(visitas[0]).not.toContain('deslizable');
    expect(visitas[1]).toContain('deslizable');
  });

  it('en un viaje en MXN, el total del lugar y las dos visitas en EUR conservan los euros', () => {
    const lugar = agruparConsumos([
      ticket({ moneda: 'EUR' }),
      { ...OTRA_VEZ, moneda: 'EUR' },
    ])[0]!;
    const html = renderToStaticMarkup(
      <LugarAgrupado lugar={lugar} monedaViaje="MXN" abierto onAlternar={nada} onAbrirTicket={nada} />,
    );
    const [total, ...visitas] = html.split('<li>').map(texto);
    expect(total).toContain('€2,000');
    expect(visitas).toEqual(['8 oct Falta que elija 1 €1,590', '5 oct €410']);
    expect(texto(html)).not.toContain('$');
  });

  it('el personal lleva su chip en la fila del lugar', () => {
    // W-01 · con la misma visita, desempata la carga: «Oxxo» se cargó después, así que es el más reciente y nombra la fila.
    const personales = [ticket({ id: 'p1', lugar: 'Oxxo', personal: true, falta_que_elija: 0, monto_cents: 5000, cargado_en: '2026-10-09T04:00:00.000Z' }),
      ticket({ id: 'p2', lugar: 'OXXO', personal: true, falta_que_elija: 0, monto_cents: 7000 })];
    const filas = consumos(personales).split('<li>').slice(1);
    expect(filas).toHaveLength(1);
    expect(texto(filas[0]!)).toBe('Oxxo 2 veces Personal $120');
  });
});

describe('🔴 D278-2 · Balance › Consumos usa el total impreso', () => {
  const consumos = (tickets: TicketEnViaje[]) => renderToStaticMarkup(
    <BalanceVista carga={listo(viaje({ tickets }))} opcion="consumos" onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} />,
  );
  it('una visita y la fila del lugar suman `total_cents`, no los renglones', () => {
    const conServicio = ticket({ id: 'tk-9', lugar: 'Café Caribe', monto_cents: 38000, servicio_cents: 3800, falta_que_elija: 0 });
    expect(conServicio.total_cents).toBe(41800);
    const sola = consumos([conServicio]);
    expect(texto(sola)).toContain('Café Caribe $418');
    const lugar = consumos([conServicio, ticket({ id: 'tk-10', lugar: 'CAFÉ CARIBE', monto_cents: 10000, falta_que_elija: 0 })]);
    expect(texto(lugar)).toContain('Café Caribe 2 veces $518');
  });
});

/**
 * 🔴 D297 · la Configuración del viaje pasa al engranaje de la tarjeta de título (Mati eligió «Sólo el engranaje
 * (Recomendada)»), en el formato de «+ Gasto» de la burbuja de Inicio: el divisor de 1 px y el cuadrado a todo el alto.
 */
describe('🔴 D297 · el engranaje de la Configuración, en la tarjeta del viaje', () => {
  const fuente = readFileSync(new URL('./ViajeScreen.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./viaje.css', import.meta.url), 'utf8');
  const abierto = vista(listo(viaje()));

  it('abierto: el engranaje sin texto, con «Configuración del viaje» como nombre accesible, después del divisor', () => {
    expect(abierto.match(/class="vjv-titulo-engranaje"/g)).toHaveLength(1);
    expect(abierto).toMatch(/<span class="vjv-titulo-divisor" aria-hidden="true"><\/span><button type="button" class="vjv-titulo-engranaje" aria-label="Configuración del viaje"><svg[^>]*>[\s\S]*?<\/svg><\/button>/);
    // Sólo el ícono: el botón no tiene texto propio.
    const boton = abierto.slice(abierto.indexOf('class="vjv-titulo-engranaje"'), abierto.indexOf('</button>', abierto.indexOf('class="vjv-titulo-engranaje"')));
    expect(texto(`<b ${boton}`)).toBe('');
  });

  it('🔴 la fila «Configuración» de abajo ya no está', () => {
    expect(abierto).not.toContain('vjv-configuracion');
    expect(texto(abierto)).not.toContain('Configuración');
    expect(fuente).not.toContain("t('Configuración')");
  });

  it('esperando pagos (y cerrado) no había fila: tampoco hay engranaje', () => {
    const esperando = vista(listo(viaje({ estado: 'esperando_pagos', transferencias_pendientes: 1 })));
    expect(esperando).not.toContain('vjv-titulo-engranaje');
    expect(esperando).not.toContain('vjv-titulo-con-engranaje');
    expect(esperando).toContain('<div class="title-card"><div class="title-card-fila">');
  });

  it('tocarlo abre la Configuración, como la fila: el mismo `onConfiguracion` de la pantalla', () => {
    expect(fuente).toContain('<TarjetaDeTitulo viaje={v} foto={props.fotoDelViaje ?? null} onConfiguracion={props.onConfiguracion} />');
    expect(fuente).toContain('<button type="button" className="vjv-titulo-engranaje" aria-label={t(\'Configuración del viaje\')} onClick={onConfiguracion}>');
    expect(fuente).toContain('onConfiguracion={() => setConfiguracion(true)}');
  });

  it('la traducción: «Trip settings»', () => {
    expect(traducir('Configuración del viaje', 'en')).toBe('Trip settings');
  });

  it('CSS: la tarjeta flex con su caja de D285, el divisor de 1 px en --border y el cuadrado de 76 a todo el alto', () => {
    const regla = (selector: string) => {
      const i = css.indexOf(`\n${selector} {`);
      expect(i, selector).toBeGreaterThan(0);
      return css.slice(i, css.indexOf('}', i));
    };
    expect(regla('.title-card.vjv-titulo-con-engranaje')).toMatch(/flex-direction: row;\s*align-items: stretch;\s*gap: 0;\s*overflow: hidden;/);
    expect(regla('.title-card.vjv-titulo-con-engranaje')).not.toContain('padding');
    expect(regla('.vjv-titulo-divisor')).toMatch(/width: 1px;\s*margin: -16px 0 -16px 12px;\s*background: var\(--border\);/);
    expect(regla('.vjv-titulo-engranaje')).toMatch(/width: 76px;\s*margin: -16px -18px -16px 0;/);
  });
});


describe('texto de confirmar lo recibido', () => {
  it('traduce la confirmación exacta y conserva el formato de moneda de la pantalla', () => {
    expect(traducir('¿Recibiste {0} de {1}?', 'es', '$1,819.50', 'Luis')).toBe('¿Recibiste $1,819.50 de Luis?');
    expect(traducir('¿Recibiste {0} de {1}?', 'en', '$1,819.50', 'Luis')).toBe('Did you receive $1,819.50 from Luis?');
    expect(traducir('Queda como pagado y no se puede deshacer.', 'en')).toBe("It will be marked as paid and can't be undone.");
    expect(traducir('Sí, recibí', 'en')).toBe('Yes, I received it');
    expect(traducir('Cancelar', 'en')).toBe('Cancel');
  });
});

// B4: Recibí sólo se puede ofrecer por onRecibir (la hoja), nunca por onMarcar.
function comprobarAccionesDirectas(onMarcar: ViajeVistaProps['onMarcar']) {
  onMarcar('transferencia-fixture', 'pague');
  onMarcar('transferencia-fixture', 'deshacer');
  onMarcar('transferencia-fixture', 'no-llego');
  // @ts-expect-error Recibí requiere su hoja de confirmación.
  onMarcar('transferencia-fixture', 'recibi');
}
void comprobarAccionesDirectas;

// Ciclo mínimo de hooks, sin DOM ni reemplazar los handlers de producción.
let montaje: { slots: unknown[]; i: number; initial: unknown } | null = null;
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
    useEffect: (...args: Parameters<typeof real.useEffect>) => { if (!montaje) real.useEffect(...args); },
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
function montarPrueba(component: () => unknown, initial: unknown, slots: unknown[] = []) {
  const state = { slots, i: 0, initial };
  let tree: unknown;
  const render = () => { state.i = 0; montaje = state; try { tree = component(); } finally { montaje = null; } };
  render();
  return { render, componente: (type: unknown) => nodosPrueba(tree).find((n) => n.type === type)!,
    boton: (text: string) => nodosPrueba(tree).find((n) => n.type === 'button' && n.props.children === text)!,
    nodos: () => nodosPrueba(tree) };
}
const microtareas = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

afterEach(() => { vi.restoreAllMocks(); avisosPrueba.mockClear(); idiomaPrueba = 'es'; });
const hojaPesos = { tipos_de_cambio: [], vista_previa: {
  todos_eligieron: true, tickets: 1, asignaciones: [], balances: [], transferencias: [],
} };

describe('K1 · cerrar y salir: espera y un solo POST por confirmación', () => {
  for (const accion of ['cerrar', 'salir'] as const) it(accion, async () => {
    let ahora = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    const enviar = accion === 'cerrar'
      ? vi.spyOn(api, 'cerrarViaje').mockImplementation(() => new Promise<DetalleViaje>(() => {}))
      : vi.spyOn(api, 'salirDeViaje').mockImplementation(() => new Promise<void>(() => {}));
    vi.spyOn(api, 'getCierreDeViaje').mockResolvedValue(hojaPesos);
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje()));
    if (accion === 'cerrar') {
      (m.componente(ViajeVista).props.onConfiguracion as () => void)(); m.render();
      (m.nodos().find((n) => typeof n.type === 'function' && n.type.name === 'ConfiguracionDelViaje')!.props.onCerrarViaje as () => void)();
    } else {
      (m.componente(ViajeVista).props.onConfiguracion as () => void)(); m.render();
      (m.nodos().find((n) => typeof n.type === 'function' && n.type.name === 'ConfiguracionDelViaje')!.props.onSalirDelViaje as () => void)();
    }
    await microtareas(); m.render();
    const confirmar = m.componente(accion === 'cerrar' ? HojaCerrarVista : HojaSalirVista).props.onConfirmar as () => void;
    ahora = 1349; confirmar(); expect(enviar).not.toHaveBeenCalled();
    ahora = 1350; confirmar(); confirmar();
    expect(enviar).toHaveBeenCalledTimes(1);
  });
});
it.each([
  ['cerrado', 'Este viaje ya se cerró.'],
  ['no_creador', 'Sólo quien creó el viaje puede cerrarlo.'],
  ['salida', 'Saliste de Cancún 2026.'],
] as const)('aviso tras confirmar · %s', async (caso, mensaje) => {
  let ahora = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  vi.spyOn(api, 'getViaje').mockResolvedValue(viaje());
  vi.spyOn(api, 'getCierreDeViaje').mockResolvedValue(hojaPesos);
  if (caso === 'salida') vi.spyOn(api, 'salirDeViaje').mockResolvedValue(undefined);
  else vi.spyOn(api, 'cerrarViaje').mockRejectedValue(caso === 'cerrado'
    ? new MockApiError(409, 'viaje_not_open') : new MockApiError(403, 'viaje_not_creator'));

  const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje()));
  (m.componente(ViajeVista).props.onConfiguracion as () => void)();
  m.render();
  const config = m.componente(ConfiguracionDelViaje);
  (config.props[caso === 'salida' ? 'onSalirDelViaje' : 'onCerrarViaje'] as () => void)();
  await microtareas(); m.render();
  ahora += 350;
  (m.componente(caso === 'salida' ? HojaSalirVista : HojaCerrarVista).props.onConfirmar as () => void)();
  await microtareas();
  expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith(mensaje, { sobreLaBarra: true });
});

describe('reintento tras fallar al cerrar o salir del viaje', () => {
  it.each(['cerrar', 'salir'] as const)('%s libera el envío después del error', async accion => {
    let ahora = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    vi.spyOn(api, 'getCierreDeViaje').mockResolvedValue(hojaPesos);
    const enviar = vi.spyOn(api, accion === 'cerrar' ? 'cerrarViaje' : 'salirDeViaje').mockRejectedValue(new Error('red'));
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje()));
    (m.componente(ViajeVista).props.onConfiguracion as () => void)();
    m.render();
    const configuracion = m.nodos().find(n => typeof n.type === 'function' && n.type.name === 'ConfiguracionDelViaje')!;
    (configuracion.props[accion === 'cerrar' ? 'onCerrarViaje' : 'onSalirDelViaje'] as () => void)();
    await microtareas(); m.render();
    ahora = 1350;
    for (const intento of [1, 2]) {
      (m.componente(accion === 'cerrar' ? HojaCerrarVista : HojaSalirVista).props.onConfirmar as () => void)();
      await microtareas();
      m.render();
      expect(enviar).toHaveBeenCalledTimes(intento);
      expect(avisosPrueba).toHaveBeenNthCalledWith(intento, 'No pudimos guardarlo. Prueba de nuevo.', { sobreLaBarra: true });
      expect(m.componente(accion === 'cerrar' ? HojaCerrarVista : HojaSalirVista).props.enviando).toBe(false);
    }
  });
});

describe('K2 · No me llegó confirma, espera, cancela y no duplica', () => {
  for (const cancelar of [true, false]) it(cancelar ? 'cancelar no manda' : 'confirmar manda una vez', async () => {
    let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    const enviar = vi.spyOn(api, 'marcarTransferenciaDeViaje').mockImplementation(() => new Promise(() => {}));
    const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
    (m.componente(ViajeVista).props.onMarcar as (id: string, accion: string) => void)('tr-1', 'no-llego'); m.render();
    expect(enviar).not.toHaveBeenCalled();
    expect(m.componente(HojaModal).props.etiqueta).toBe('¿No te llegaron $750 de Luis?');
    if (cancelar) { (m.boton('Cancelar').props.onClick as () => void)(); m.render(); expect(m.componente(HojaModal)).toBeUndefined(); }
    else {
      const confirmar = m.boton('Sí, no me llegó').props.onClick as () => void;
      ahora = 1349; confirmar(); expect(enviar).not.toHaveBeenCalled();
      ahora = 1350; confirmar(); confirmar(); expect(enviar).toHaveBeenCalledTimes(1);
      expect(enviar).toHaveBeenCalledWith('v-1', 'tr-1', 'no-llego');
    }
    if (cancelar) expect(enviar).not.toHaveBeenCalled();
  });
});
describe('K3 · aviso al confirmar Recibí', () => {
  for (const idioma of ['es', 'en'] as const) for (const resultado of ['exito', 'error', 'cerrado'] as const) it(`${idioma} ${resultado}`, async () => {
    idiomaPrueba = idioma; let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    vi.spyOn(api, 'getViaje').mockImplementation(() => new Promise(() => {}));
    vi.spyOn(api, 'marcarTransferenciaDeViaje').mockImplementation(() => resultado === 'error' ? Promise.reject(new Error('sintetico')) : Promise.resolve({ viaje_estado: resultado === 'cerrado' ? 'cerrado' : 'esperando_pagos' } as Awaited<ReturnType<typeof api.marcarTransferenciaDeViaje>>));
    const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
    (m.componente(ViajeVista).props.onRecibir as (tr: TransferenciaViaje, b: HTMLButtonElement) => void)(transferencia, { focus: () => {} } as HTMLButtonElement); m.render();
    ahora = 1350;
    (m.boton(idioma === 'es' ? 'Sí, recibí' : 'Yes, I received it').props.onClick as () => void)(); await microtareas();
    const listoTexto = idioma === 'es' ? 'Listo, quedó guardado' : "Done, it's saved";
    if (resultado === 'exito') expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith(listoTexto, { sobreLaBarra: true });
    else {
      const mensaje = resultado === 'cerrado'
        ? traducir('{0} quedó cerrado. Todos pagaron y ya está en Cerrados.', idioma, 'Cancún 2026')
        : traducir('No pudimos guardarlo. Prueba de nuevo.', idioma);
      expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith(mensaje, { sobreLaBarra: true });
    }
  });
});


it('Recibí permite cancelar y volver a confirmar tras un conflicto con la lectura caída', async ({ onTestFinished }) => {
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 1; });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  let ahora = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  vi.spyOn(api, 'getViaje').mockRejectedValue(new Error('red'));
  const enviar = vi.spyOn(api, 'marcarTransferenciaDeViaje').mockRejectedValue(new MockApiError(409, 'viaje_not_waiting_payments'));
  const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
  const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
  const abrir = () => {
    (m.componente(ViajeVista).props.onRecibir as (tr: TransferenciaViaje, b: HTMLButtonElement) => void)(transferencia, { focus: vi.fn() } as unknown as HTMLButtonElement);
    m.render();
  };
  for (const intento of [1, 2]) {
    abrir();
    const confirmar = m.boton('Sí, recibí').props.onClick as () => void;
    ahora += 349;
    confirmar();
    expect(enviar).toHaveBeenCalledTimes(intento - 1);
    ahora += 1;
    confirmar();
    await microtareas();
    m.render();
    expect(m.componente(HojaModal)).toBeUndefined();
    expect(enviar).toHaveBeenCalledTimes(intento);
    abrir();
    (m.boton('Cancelar').props.onClick as () => void)();
    m.render();
    expect(m.componente(HojaModal)).toBeUndefined();
  }
});

describe('salidas de la hoja No me llegó', () => {
  for (const error of ['viaje_not_waiting_payments', 'viaje_not_found', 'red']) it(`cierra tras ${error} y no repite el POST`, async () => {
    let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    // El refresco caído conserva el viaje viejo: no simula un desmontaje inexistente.
    vi.spyOn(api, 'getViaje').mockRejectedValue(new Error('red'));
    const enviar = vi.spyOn(api, 'marcarTransferenciaDeViaje').mockRejectedValue(error === 'red' ? new Error('red') : new MockApiError(error === 'viaje_not_found' ? 404 : 409, error));
    const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
    const disparador = { focus: vi.fn() } as unknown as HTMLButtonElement;
    (m.componente(ViajeVista).props.onMarcar as (id: string, accion: string, b: HTMLButtonElement) => void)('tr-1', 'no-llego', disparador); m.render();
    ahora = 1350;
    (m.boton('Sí, no me llegó').props.onClick as () => void)();
    await microtareas(); m.render();
    expect(m.componente(HojaModal)).toBeUndefined();
    expect(m.boton('Sí, no me llegó')).toBeUndefined();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(avisosPrueba.mock.calls.map(([texto]) => texto)).not.toContain('Listo, quedó guardado');
  });

  for (const cerrar of ['cancelar', 'escape'] as const) it(`no permite ${cerrar} con el POST en vuelo`, () => {
    let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    vi.spyOn(api, 'marcarTransferenciaDeViaje').mockImplementation(() => new Promise(() => {}));
    const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
    (m.componente(ViajeVista).props.onMarcar as (id: string, accion: string) => void)('tr-1', 'no-llego'); m.render();
    const cerrarHoja = (cerrar === 'cancelar' ? m.boton('Cancelar').props.onClick : m.componente(HojaModal).props.onCerrar) as () => void;
    ahora = 1350; (m.boton('Sí, no me llegó').props.onClick as () => void)();
    // Conserva el cierre del render que recibió confirmar, para ejercer la ref síncrona.
    cerrarHoja(); m.render();
    expect(m.componente(HojaModal)).toBeDefined();
  });

  it('No me llegó exitoso no muestra Listo', async () => {
    let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    vi.spyOn(api, 'getViaje').mockImplementation(() => new Promise(() => {}));
    vi.spyOn(api, 'marcarTransferenciaDeViaje').mockResolvedValue({ viaje_estado: 'esperando_pagos' } as Awaited<ReturnType<typeof api.marcarTransferenciaDeViaje>>);
    const transferencia = tr('tr-1', IDS.luis, IDS.yo, 75000, 'marcada', 'me_deben');
    const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos', transferencias: [transferencia] })));
    (m.componente(ViajeVista).props.onMarcar as (id: string, accion: string) => void)('tr-1', 'no-llego'); m.render();
    ahora = 1350; (m.boton('Sí, no me llegó').props.onClick as () => void)(); await microtareas();
    expect(avisosPrueba).not.toHaveBeenCalled();
  });
});
it('K1 · Salir del pie de esperando pagos también cuenta la espera desde abrir', () => {
  let ahora = 1000; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  const enviar = vi.spyOn(api, 'salirDeViaje').mockImplementation(() => new Promise(() => {}));
  const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje({ estado: 'esperando_pagos' })));
  (m.componente(ViajeVista).props.onSalir as () => void)(); m.render();
  const confirmar = m.componente(HojaSalirVista).props.onConfirmar as () => void;
  ahora = 1349; confirmar(); expect(enviar).not.toHaveBeenCalled();
  ahora = 1350; confirmar(); confirmar(); expect(enviar).toHaveBeenCalledTimes(1);
});

describe('U11 · nombre accesible del saldo del viaje', () => {
  it.each([
    ['es', 120000, '$1,200', 'Te deben $1,200'],
    ['es', -54200, '−$542', 'Debes $542'],
    ['es', 0, '$0', 'Estás a mano'],
    ['en', 120000, '$1,200', 'You are owed $1,200'],
    ['en', -54200, '−$542', 'You owe $542'],
    ['en', 0, '$0', "You&#x27;re even"],
  ] as const)('%s con %i centavos', (idioma, cents, visible, leido) => {
    vi.stubGlobal('localStorage', { getItem: () => idioma });
    try {
      const html = renderToStaticMarkup(<IdiomaProvider><MontoDeBalance cents={cents} /></IdiomaProvider>);
      expect(html).toContain(`<span aria-hidden="true">${visible}</span>`);
      expect(html).toContain(`<span class="vj-oculto">${leido}</span>`);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('quitar desde la lista de miembros', () => {
  it('al quitar al único presente el aviso queda sobre la barra y relee la lista', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const luna = miembro('m-luna', 'Luna', 'Prado', { puedo_quitar: true });
    const refrescar = vi.fn();
    vi.spyOn(api, 'quitarMiembro').mockRejectedValue(new MockApiError(409, 'viaje_member_cannot_be_removed',
      { reason: 'only_present_in_ticket' }));
    const lista = montarPrueba(() => DesplegableMiembros({ viajeId: 'v-1', miembros: [luna], onRefrescar: refrescar }), true);
    (lista.componente(FilaDeslizable).props.onEliminar as () => void)();
    lista.render();
    (lista.boton('Quitar').props.onClick as () => void)();
    await microtareas();
    expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith('Luna Prado es la única persona en un ticket.', { sobreLaBarra: true });
    expect(refrescar).toHaveBeenCalledTimes(1);
  });

  it.each([
    [200, '', 'Quitaste a Luna Prado del viaje.'],
    [404, 'viaje_member_not_found', 'No pudimos quitar a Luna Prado. Prueba de nuevo.'],
    [503, 'internal', 'No pudimos quitar a Luna Prado. Prueba de nuevo.'],
    [409, 'viaje_member_cannot_be_removed', 'No puedes quitar a Luna Prado porque ya tiene consumos o pagos en este viaje.'],
    [409, 'viaje_member_transfers_pending', 'No puedes quitar a Luna Prado hasta que se resuelvan sus transferencias.'],
  ] as const)('confirma con el nombre, avisa sobre la barra y actualiza cuando corresponde · %i %s', async (status, codigo, mensaje) => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const luna = miembro('m-luna', 'Luna', 'Prado', { puedo_quitar: true });
    const detalle = viaje({ miembros: [...MIEMBROS, luna] });
    const leer = vi.spyOn(api, 'getViaje').mockResolvedValue(detalle);
    const quitar = vi.spyOn(api, 'quitarMiembro');
    if (status === 200) quitar.mockResolvedValue(undefined);
    else quitar.mockRejectedValue(new MockApiError(status, codigo));
    const pantalla = montarPrueba(() => ViajeScreen({ viajeId: detalle.id }), listo(detalle));
    const onRefrescar = pantalla.componente(ViajeVista).props.onRefrescarMiembros as () => void;
    const lista = montarPrueba(() => DesplegableMiembros({ viajeId: detalle.id, miembros: detalle.miembros, onRefrescar }), true);
    (lista.componente(FilaDeslizable).props.onEliminar as () => void)();
    lista.render();
    expect(lista.componente(HojaDeDecision).props.detalle).toBe('Ya no verá el viaje. Puedes volver a invitar a Luna Prado cuando quieras.');
    (lista.boton('Quitar').props.onClick as () => void)();
    await microtareas();
    lista.render();
    expect(quitar).toHaveBeenCalledWith(detalle.id, luna.id);
    expect(avisosPrueba).toHaveBeenCalledExactlyOnceWith(mensaje, { sobreLaBarra: true });
    if (status === 503) expect(leer).not.toHaveBeenCalled();
    else expect(leer).toHaveBeenCalledExactlyOnceWith(detalle.id);
  });

  it.each([
    [503, 'internal', 'No pudimos quitar a Luna Prado. Prueba de nuevo.'],
    [409, 'viaje_member_cannot_be_removed', 'No puedes quitar a Luna Prado porque ya tiene consumos o pagos en este viaje.'],
    [409, 'viaje_member_transfers_pending', 'No puedes quitar a Luna Prado hasta que se resuelvan sus transferencias.'],
  ] as const)('explica %s %s para la persona elegida', (status, code, mensaje) => {
    expect(mensajeAlQuitarMiembro(new MockApiError(status, code), 'Luna Prado', (s, ...args) => traducir(s, 'es', ...args))).toBe(mensaje);
  });
});

it('balance del viaje con euros y pesos muestra ambas filas', () => {
  const html = vista(listo(viaje({ moneda: 'EUR', monedas: [
    { moneda: 'MXN', mi_balance_cents: -54200, gasto_del_grupo_cents: 666000 },
    { moneda: 'EUR', mi_balance_cents: 938, gasto_del_grupo_cents: 1250 },
  ] })));
  expect(html).toContain('>€9.38<');
  expect(html).toContain('>−$542<');
  expect(html).toContain('Gasto del grupo €12.50');
});

it('el balance secundario en libras muestra el chip con el código GBP', () => {
  const html = renderToStaticMarkup(<MontoDeBalance cents={1250} moneda="GBP" secundario />);
  expect(html).toContain('<span class="vjv-codigo" aria-hidden="true">GBP</span>');
});

it('cierre bloqueado por monedas sin opción de reintento', () => {
  const html = renderToStaticMarkup(<HojaCerrarVista viaje={viaje()} preview={null} fallo={false}
    monedas={['EUR', 'USD']} enviando={false} onConfirmar={nada} onRevisar={nada} onReintentar={nada} />);
  expect(html).toContain('no se puede cerrar');
  expect(html).not.toMatch(/Reintentar|personal/);
});

it.each(['vista previa', 'confirmación'])('409 por moneda al cerrar en %s conserva el aviso propio', async paso => {
  let ahora = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  const error = new MockApiError(409, 'viaje_currency_rates_required', { monedas: ['EUR', 'GBP'] });
  const previa = vi.spyOn(api, 'getCierreDeViaje');
  if (paso === 'vista previa') previa.mockRejectedValue(error);
  else previa.mockResolvedValue(hojaPesos);
  const enviar = vi.spyOn(api, 'cerrarViaje').mockRejectedValue(error);
  const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje()));
  (m.componente(ViajeVista).props.onConfiguracion as () => void)();
  m.render();
  (m.componente(ConfiguracionDelViaje).props.onCerrarViaje as () => void)();
  await microtareas();
  m.render();
  if (paso === 'confirmación') {
    expect(m.componente(HojaCerrarVista).props.preview).toMatchObject({ tickets: 1 });
    ahora += 350;
    (m.componente(HojaCerrarVista).props.onConfirmar as () => void)();
    await microtareas();
    m.render();
  }
  expect(enviar).toHaveBeenCalledTimes(paso === 'confirmación' ? 1 : 0);
  expect(m.componente(HojaCerrarVista).props).toMatchObject({
    monedas: ['EUR', 'GBP'], preview: null, fallo: false, enviando: false,
  });
  expect(avisosPrueba).not.toHaveBeenCalled();
});

it('saldo hablado en español de México con separadores iguales al importe visible', () => {
  const html = renderToStaticMarkup(<MontoDeBalance cents={125050} moneda="EUR" />);
  expect(html).toContain('>€1,250.50<');
  expect(html).toContain('>Te deben 1,250.50 euros<');
});

it('consumos y pagos de miembros conservan el código de cada importe', () => {
  const v = viaje({ moneda: 'EUR', tickets: [ticket({ moneda: 'EUR' })],
    miembros: [miembro(IDS.yo, 'Ana', 'López', { es_yo: true, pagado_cents: 500, monedas: [
      { moneda: 'MXN', balance_cents: 0, pagado_cents: 500 },
      { moneda: 'EUR', balance_cents: 0, pagado_cents: 1250 },
    ] })] });
  const ver = (opcion: 'consumos' | 'miembros') => renderToStaticMarkup(
    <BalanceVista carga={listo(v)} opcion={opcion} onReintentar={nada} onVerViajes={nada} onAbrirTicket={nada} />,
  );
  expect(ver('consumos')).toContain('>€1,590<');
  const pagos = ver('miembros');
  expect(pagos).toContain('>€12.50<');
  expect(pagos).toContain('>$5<');
});

for (const idioma of ['es', 'en'] as const) {
  it.each([
    [['EUR'], 'EUR', 'EUR'],
    [['EUR', 'USD'], 'EUR y USD', 'EUR and USD'],
    [['EUR', 'GBP', 'USD'], 'EUR, GBP y USD', 'EUR, GBP and USD'],
  ] as const)('aviso de cierre en ' + idioma + ' con %j', (monedas, es, en) => {
    vi.stubGlobal('localStorage', { getItem: () => idioma });
    try {
      const html = renderToStaticMarkup(<IdiomaProvider><HojaCerrarVista viaje={viaje()} preview={null} fallo={false}
        monedas={[...monedas]} enviando={false} onConfirmar={nada} onRevisar={nada} onReintentar={nada} /></IdiomaProvider>);
      const aviso = html.match(/role="alert">([^<]+)</)?.[1];
      expect(aviso?.replace(/&#x27;/g, "'")).toBe(idioma === 'es'
        ? 'Este viaje tiene gastos en ' + es + '. Todavía no se pueden pasar a pesos, así que por ahora no se puede cerrar.'
        : "This trip has expenses in " + en + ". They can't be converted to pesos yet, so it can't be closed for now.");
      expect(html).not.toMatch(/Reintentar|Retry|Try again|personal/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });
}

const eurBce = { moneda: 'EUR', tasa: '21.3959', fuente: 'bce', fecha: '2026-12-18' } as const;
const usdBce = { ...eurBce, moneda: 'USD', tasa: '17.829917' } as const;
const sinReferencia = { moneda: 'EUR', fuente: null, tasa: null, fecha: null } as const;

async function abrirCambio(sinBce = false) {
  let ahora = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  const pedir = vi.spyOn(api, 'getCierreDeViaje').mockResolvedValue(sinBce
    ? { tipos_de_cambio: [sinReferencia], vista_previa: null }
    : { ...hojaPesos, tipos_de_cambio: [eurBce, usdBce] });
  const enviar = vi.spyOn(api, 'cerrarViaje').mockImplementation(() => new Promise(() => {}));
  const m = montarPrueba(() => ViajeScreen({ viajeId: 'v-1' }), listo(viaje()));
  (m.componente(ViajeVista).props.onConfiguracion as () => void)();
  m.render();
  (m.componente(ConfiguracionDelViaje).props.onCerrarViaje as () => void)();
  await microtareas();
  const hoja = () => { m.render(); return m.componente(HojaCerrarVista).props; };
  const escribir = (moneda: string, texto: string) => (hoja().onEscribir as (m: string, t: string) => void)(moneda, texto);
  const confirmar = () => { ahora += 350; (hoja().onConfirmar as () => void)(); };
  return { pedir, enviar, hoja, escribir, confirmar };
}

it('v15 · envía las dos sugerencias como texto íntegro en el orden de la hoja', async () => {
  const { enviar, confirmar } = await abrirCambio();
  confirmar();
  expect(enviar).toHaveBeenCalledExactlyOnceWith('v-1', [
    { moneda: 'EUR', tasa: '21.3959' }, { moneda: 'USD', tasa: '17.829917' },
  ]);
});

it('v15 · conserva sólo las monedas vigentes tras el 422, sin aviso genérico', async () => {
  const { pedir, enviar, hoja, escribir, confirmar } = await abrirCambio();
  escribir('USD', '20,5');
  escribir('EUR', '21.39590');
  enviar.mockRejectedValueOnce(new MockApiError(422, 'viaje_currency_rates_invalid'));
  pedir.mockResolvedValueOnce({ tipos_de_cambio: [{ ...sinReferencia, moneda: 'GBP' }, usdBce], vista_previa: null });
  confirmar();
  expect(enviar).toHaveBeenCalledExactlyOnceWith('v-1', [
    { moneda: 'EUR', tasa: '21.3959' }, { moneda: 'USD', tasa: '20.5' },
  ]);
  await microtareas();
  expect(pedir).toHaveBeenCalledTimes(2);
  expect(hoja().escritos).toEqual({ GBP: '', USD: '20,5' });
  expect(hoja().revisar).toBe(true);
  expect(avisosPrueba).not.toHaveBeenCalled();
  confirmar();
  expect(enviar).toHaveBeenCalledTimes(1);
});

it('v15 · sin referencia no hay valor de relleno ni envío inválido', async () => {
  const { enviar, hoja, escribir, confirmar } = await abrirCambio(true);
  expect(hoja().escritos).toEqual({ EUR: '' });
  for (const texto of ['', '0', 'abc', '€21', '1e2', '.5', '1.', '1.0000001', '100000.000001']) {
    escribir('EUR', texto);
    confirmar();
  }
  expect(enviar).not.toHaveBeenCalled();
  escribir('EUR', ' $ 21,30 ');
  confirmar();
  expect(enviar).toHaveBeenCalledExactlyOnceWith('v-1', [{ moneda: 'EUR', tasa: '21.3' }]);
});

it.each(['pendiente', 'pagada'] as const)('v15 · antes de Notas con mi transferencia %s', estado => {
  const v = viaje({ estado: 'esperando_pagos', transferencias_pendientes: 1, sin_repartir: [],
    tipos_de_cambio: [{ ...eurBce, editado: false }, { moneda: 'USD', tasa: '20.5', fecha: null, fuente: 'manual', editado: true }],
    transferencias: [tr('t1', IDS.yo, IDS.luis, 54200, estado, 'debo'), tr('t2', IDS.sofia, IDS.luis, 23000, 'pendiente', null)] });
  expect(texto(vista(listo(v)))).toContain('Tipo de cambio 1 EUR = $21.3959 MXN Tipo de cambio del BCE del 18 dic 2026. 1 USD = $20.5 MXN Manual Notas');
  expect(texto(vista(listo({ ...v, tipos_de_cambio: [] })))).not.toContain('Tipo de cambio');
});

it('reintentar tras el 422 y la lectura fallida conserva el cambio y su aviso', async () => {
  const { pedir, enviar, hoja, escribir, confirmar } = await abrirCambio();
  escribir('USD', '20,50');
  enviar.mockRejectedValueOnce(new MockApiError(422, 'viaje_currency_rates_invalid'));
  pedir.mockRejectedValueOnce(new Error('sin conexión'));
  confirmar();
  await microtareas();
  expect(hoja().fallo).toBe(true);
  (hoja().onReintentar as () => void)();
  await microtareas();
  expect(pedir).toHaveBeenCalledTimes(3);
  const actual = hoja() as unknown as Parameters<typeof HojaCerrarVista>[0];
  expect(actual.fallo).toBe(false);
  expect(actual.escritos).toEqual({ EUR: '21.3959', USD: '20,50' });
  expect(texto(renderToStaticMarkup(<IdiomaProvider><HojaCerrarVista {...actual} /></IdiomaProvider>)))
    .toContain('Algo cambió en el viaje. Revisa los tipos de cambio.');
});

it('una lectura de cierre anterior no pisa la hoja más reciente', async () => {
  const { pedir, hoja, escribir } = await abrirCambio();
  let entregar!: (datos: Awaited<ReturnType<typeof api.getCierreDeViaje>>) => void;
  pedir.mockImplementationOnce(() => new Promise(resolve => { entregar = resolve; }))
    .mockResolvedValueOnce({ ...hojaPesos, tipos_de_cambio: [usdBce] });
  const reintentar = hoja().onReintentar as () => void;
  reintentar();
  reintentar();
  await microtareas();
  expect(hoja().tipos).toEqual([usdBce]);
  escribir('USD', '18,4');
  entregar({ ...hojaPesos, tipos_de_cambio: [eurBce] });
  await microtareas();
  expect(hoja().tipos).toEqual([usdBce]);
  expect(hoja().escritos).toEqual({ USD: '18,4' });
});

it('entrada sin itinerario en abierto y en ambas vistas de pagos pendientes', () => {
  for (const v of [viaje(), viaje({ estado: 'esperando_pagos' }), viaje({ estado: 'esperando_pagos',
    transferencias: [tr('a', IDS.yo, IDS.luis, 100, 'pendiente', 'debo')], transferencias_pendientes: 1 })]) {
    const html = renderToStaticMarkup(<ViajeVista carga={listo(v)} marcando={null} {...ACCIONES} onVisitar={nada} />);
    expect(html.match(/visita-fila/g)).toHaveLength(1);
    expect(html).not.toContain('iti-fila');
  }
});

describe('C413 · respuestas tardías en el viaje', () => {
  for (const caso of ['red', 'timeout', '500', 'otra', 'lectura fallida']) {
    it('reconcilia el alta sólo si falta la respuesta · ' + caso, async () => {
      const campos = { fecha: '2027-01-03', titulo: 'Museo', hora: '11:00', notas: null, lugar: null };
      const item = { ...campos, id: 'a', tipo: 'actividad' as const, origen: 'manual' as const, fila_origen: null,
        link: null, moneda: null, monto_cents: null, realizado: false, puedo_editar: true };
      const plan = { en_inicio: false, items: [item] };
      const error = caso === '500' ? new HttpError(500, null)
        : caso === 'timeout' ? new DOMException('', 'AbortError') : new HttpNetworkError(null);
      const enviar = vi.spyOn(api, 'guardarActividad').mockRejectedValue(error);
      const leer = vi.spyOn(api, 'getItinerario').mockResolvedValue({ ...plan,
        items: [item, { ...item, id: 'b', notas: caso === 'otra' ? 'Otra' : null }] });
      if (caso === 'lectura fallida') leer.mockRejectedValue(new HttpNetworkError(null));
      const alCambiar = vi.fn(async () => {});
      // Versión y primera lectura del plan. El resto de los estados pertenece al componente.
      const m = montarPrueba(() => Itinerario({ id: 'v', volver: vi.fn(), abierto: true, agregar: true, alCambiar }),
        0, [0, { plan }]);
      const guardar = m.componente(EditarActividad).props.guardar as (c: typeof campos) => void;
      guardar(campos);
      guardar(campos);
      await microtareas();
      m.render();
      expect(enviar).toHaveBeenCalledTimes(1);
      expect(leer).toHaveBeenCalledTimes(caso === '500' ? 0 : 1);
      if (caso === 'red' || caso === 'timeout') {
        expect(m.componente(EditarActividad)).toBeUndefined();
        expect(alCambiar).toHaveBeenCalledTimes(1);
        expect(avisosPrueba).not.toHaveBeenCalled();
      } else {
        expect(m.componente(EditarActividad)).toBeDefined();
        expect(m.componente(EditarActividad).props.ocupado).toBe(false);
        expect(alCambiar).not.toHaveBeenCalled();
        expect(avisosPrueba).toHaveBeenCalledWith('No pude guardarlo. Prueba de nuevo.', { sobreLaBarra: true });
        if (caso === 'otra') {
          (m.componente(EditarActividad).props.cancelar as () => void)();
          m.render();
          expect(m.componente(Dias).props.items).toEqual([item, { ...item, id: 'b', notas: 'Otra' }]);
        }
      }
    });
  }

  it('una edición sin respuesta conserva el formulario sin reconciliar un alta', async () => {
    const item = { id: 'a', fecha: '2027-01-03', titulo: 'Museo', hora: null, notas: null, lugar: null,
      tipo: 'actividad' as const, origen: 'manual' as const, fila_origen: null, link: null, moneda: null, monto_cents: null,
      realizado: false, puedo_editar: true };
    const enviar = vi.spyOn(api, 'guardarActividad').mockRejectedValue(new HttpNetworkError(null));
    const leer = vi.spyOn(api, 'getItinerario').mockResolvedValue({ en_inicio: true, items: [item] });
    const m = montarPrueba(() => Itinerario({ id: 'v', volver: vi.fn(), abierto: true }), 0,
      [0, { plan: { en_inicio: true, items: [item] } }]);
    const acciones = m.componente(Dias).props.acciones as { editar: (a: typeof item) => void };
    acciones.editar(item);
    m.render();
    (m.componente(EditarActividad).props.guardar as (a: typeof item) => void)({ ...item, titulo: 'Parque' });
    await microtareas();
    m.render();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar.mock.calls[0]?.[1]).toBe(item.id);
    expect(leer).not.toHaveBeenCalled();
    expect(m.componente(EditarActividad).props.item).toBe(item);
    expect(m.componente(EditarActividad).props.ocupado).toBe(false);
  });

  it.each(['editar', 'borrar'])('404 al %s solicita otra lectura y cierra la operación', async accion => {
    const item = { id: 'a', fecha: '2027-01-03', titulo: 'Museo', hora: '11:00', notas: null, lugar: null,
      tipo: 'actividad', origen: 'manual', fila_origen: null, link: null, moneda: null, monto_cents: null,
      realizado: false, puedo_editar: true };
    const plan = { en_inicio: true, items: [item] };
    const estados = [0, { plan }];
    const rechazo = new MockApiError(404, 'itinerario_item_no_encontrado');
    vi.spyOn(api, 'guardarActividad').mockRejectedValue(rechazo);
    vi.spyOn(api, 'borrarActividad').mockRejectedValue(rechazo);
    const m = montarPrueba(() => Itinerario({ id: 'v', volver: vi.fn(), abierto: true }), 0, estados);
    const acciones = m.componente(Dias).props.acciones as Record<string, (a: typeof item) => void>;
    acciones[accion]!(item);
    m.render();
    if (accion === 'editar') (m.componente(EditarActividad).props.guardar as (a: typeof item) => void)(item);
    else (m.boton('Borrar').props.onClick as () => void)();
    await microtareas();
    m.render();
    expect(estados[0]).toBe(1); // La versión es la dependencia de useLectura.
    expect(avisosPrueba).toHaveBeenCalledWith('Ya no estaba', { sobreLaBarra: true });
    expect(m.componente(EditarActividad)).toBeUndefined();
    expect(m.componente(HojaDeDecision)).toBeUndefined();
  });

  it.each(['sin acceso', 'nota ausente', '409 sin entrada', '409 con entrada'] as const)(
    'un error tardío deja intacta la segunda hoja · %s', async caso => {
      const cuenta = new UltimoVisto(() => 'cuenta-de-prueba');
      vi.spyOn(ultimoVisto, 'turno').mockImplementation(() => cuenta.turno());
      vi.spyOn(ultimoVisto, 'esDeAhora').mockImplementation(turno => cuenta.esDeAhora(turno));
      const fecha = '2026-10-05T12:00:00Z';
      const entrada = { tipo: 'nota', id: 'n', version: 1, texto: 'Original', creado_en: fecha, actualizado_en: fecha };
      const apartado = { miembro_id: 'm', es_yo: true, entradas: [entrada], first_name: null, last_name: null,
        username: null, eliminada: false, has_avatar: false, actualizado_en: fecha };
      const pizarron = { viaje_id: 'v', nombre: 'Viaje', estado: 'abierto', apartados: [apartado], limites: { caracteres_nota: 500 } };
      const actual = caso === '409 sin entrada' ? { ...apartado, entradas: [], actualizado_en: null }
        : { ...apartado, entradas: [{ ...entrada, version: 2, texto: 'Cambio' }] };
      const error = caso === 'sin acceso' ? new MockApiError(404, 'viaje_not_found')
        : caso === 'nota ausente' ? new MockApiError(404, 'viaje_nota_not_found')
        : new MockApiError(409, 'viaje_nota_version_conflict', { apartado: actual });
      const leer = vi.spyOn(api, 'getNotasDeViaje').mockRejectedValue(new HttpNetworkError(null));
      const enviar = vi.spyOn(api, 'editarNotaDeViaje').mockRejectedValue(error);
      // Al perder acceso, el pizarrón se oculta junto con las hojas. Medir también la identidad en el estado.
      const estados: unknown[] = [{ tipo: 'listo', pizarron }, { current: null }, { tipo: 'nota', entrada }];
      const m = montarPrueba(() => NotasScreen({ viajeId: 'v', miembroId: null }), estados[0], estados);
      const guardar = m.componente(HojaDeNota).props.onGuardar as (texto: string, clave: string) => Promise<unknown>;
      const respuesta = guardar('Primera', 'clave');
      (m.componente(PizarronVista).props.onNueva as (s: string) => void)('lista');
      m.render();
      expect(m.componente(HojaDeLista)).toBeDefined();
      const segunda = estados[2];
      await respuesta;
      await microtareas();
      m.render();
      expect(enviar).toHaveBeenCalledTimes(1);
      expect(estados[2]).toBe(segunda);
      expect(leer).toHaveBeenCalledTimes(caso === 'nota ausente' ? 1 : 0);
      if (caso === 'sin acceso') {
        expect(m.componente(PizarronVista).props.carga).toEqual({ tipo: 'no_disponible' });
        expect(m.componente(HojaDeLista)).toBeUndefined();
      } else {
        expect(m.componente(HojaDeLista)).toBeDefined();
        if (caso.startsWith('409')) {
          expect(m.componente(PizarronVista).props.carga).toMatchObject({ pizarron: { apartados: [actual] } });
        }
      }
    },
  );

  it.each(['nota', 'lista'])('el éxito de la primera %s no cierra otra hoja', async tipo => {
    const cuenta = new UltimoVisto(() => 'cuenta-de-prueba');
    vi.spyOn(ultimoVisto, 'turno').mockImplementation(() => cuenta.turno());
    vi.spyOn(ultimoVisto, 'esDeAhora').mockImplementation(turno => cuenta.esDeAhora(turno));
    const apartado = { miembro_id: 'm', es_yo: true, entradas: [], first_name: null, last_name: null,
      username: null, eliminada: false, has_avatar: false, actualizado_en: null };
    const pizarron = { viaje_id: 'v', nombre: 'Viaje', estado: 'abierto', apartados: [apartado], limites: { caracteres_nota: 500 } };
    const enviar = vi.spyOn(api, 'crearNotaDeViaje').mockResolvedValue({ apartado, entrada_id: 'n' });
    const m = montarPrueba(() => NotasScreen({ viajeId: 'v', miembroId: null }), { tipo: 'listo', pizarron });
    const abrir = (clase: string) => {
      (m.componente(PizarronVista).props.onNueva as (s: string) => void)(clase);
      m.render();
    };
    abrir(tipo);
    const primera = m.componente(tipo === 'nota' ? HojaDeNota : HojaDeLista);
    const guardar = primera.props.onGuardar as (...args: unknown[]) => Promise<unknown>;
    const respuesta = tipo === 'nota' ? guardar('Una', 'clave') : guardar('Una', [{ texto: 'Pan' }], 'clave');
    abrir('nota');
    await respuesta;
    m.render();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(avisosPrueba).toHaveBeenCalledTimes(1);
    expect(m.componente(HojaDeNota)).toBeDefined();
  });
});
