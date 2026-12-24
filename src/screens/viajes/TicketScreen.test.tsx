import * as React from 'react';
import * as foto from '../../api/fotoDelTicket';
import * as fotos from '../../api/fotosDeTickets';
import * as visor from '../../components/VisorDelTicket';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ItemDelTicket, MiembroViaje, PersonaDelTicket, TicketDelViaje } from '../../api/viajes';
import { IdiomaProvider, traducir } from '../../i18n/idioma';
import { avisoDelTicket, seleccionDelBorrador, textoYaEligio, TicketScreen, TicketEstadoVista, TicketVista, type TicketVistaProps } from './TicketScreen';
import { ausentesDelTicket, pedidoDeSeleccion, seleccionGuardada } from './ticketView';

const nada = () => undefined;

const miembro = (id: string, first: string, last: string, extra: Partial<MiembroViaje> = {}): MiembroViaje => ({
  id, first_name: first, last_name: last, username: `${first.toLowerCase()}.${last.toLowerCase()}`, eliminada: false,
  es_yo: false, balance_cents: 0, falta_elegir: 0, has_avatar: false, monedas: [], pagado_cents: 0, ...extra,
});
const MIEMBROS = [
  miembro('m-ana', 'Ana', 'Lopez', { es_yo: true }),
  miembro('m-luis', 'Luis', 'Perez'),
  miembro('m-sofia', 'Sofia', 'Ramirez'),
  miembro('m-diego', 'Diego', 'Torres'),
];
const persona = (miembro_id: string, ya_eligio = true, presente = true): PersonaDelTicket => ({ miembro_id, ya_eligio, presente });
const item = (id: string, name: string, line: number, extra: Partial<ItemDelTicket> = {}): ItemDelTicket => ({
  id, name, price_cents: line, quantity: 1, line_cents: line, remaining_bps: 10000, my_bps: 0, my_amount_cents: 0, ...extra,
});

/** El ticket del 8 oct del diseño (1i), con lo que publica el dueño. */
const MARISCOS: TicketDelViaje = {
  id: 'tk', lugar: 'Mariscos El Faro', tipo_lugar: 'restaurante', fecha_ticket: '2026-10-08', hora_ticket: '21:40',
  cargado_en: null, forma: 'consumo', monto_cents: 220000, pagado_por: 'm-luis', pagaste_tu: false,
  items: [
    item('i1', 'Ceviche de camarón', 32000, { remaining_bps: 0 }),
    item('i2', 'Tacos de pescado (3)', 28500),
    item('i3', 'Aguachile', 31000, { remaining_bps: 0, my_bps: 10000, my_amount_cents: 31000 }),
    item('i5', 'Guacamole', 16000, { remaining_bps: 0, my_bps: 5000, my_amount_cents: 8000 }),
    item('i6', 'Margarita', 56000, { price_cents: 14000, quantity: 4, remaining_bps: 5000, my_bps: 2500, my_amount_cents: 14000 }),
  ],
  personas: [persona('m-ana'), persona('m-luis'), persona('m-sofia'), persona('m-diego', false)],
  te_toca_cents: 53000, moneda: 'MXN', sin_repartir_cents: 56500, puedo_elegir: true, puedo_marcar_presentes: false, personal: false,
  pagadores: [{ miembro_id: 'm-luis', monto_cents: 220000 }],
  servicio_cents: 0, descuentos_cents: 0, iva_aparte_cents: 0, total_cents: 220000, te_toca_platos_cents: 53000,
  puedo_corregir: false,
};

function render(ticket: TicketDelViaje, extra: Partial<TicketVistaProps> = {}) {
  return renderToStaticMarkup(
    <IdiomaProvider><TicketVista
      ticket={ticket}
      miembros={MIEMBROS}
      seleccion={seleccionGuardada(ticket.items)}
      abierto={null}
      ausentes={ausentesDelTicket(ticket.personas)}
      guardando={false}
      onTomar={nada}
      onSoltar={nada}
      onAbrir={nada}
      onPorcion={nada}
      onListo={nada}
      onPresente={nada}
      onGuardarPresentes={nada}
      {...extra}
    /></IdiomaProvider>,
  );
}

describe('C413 · porciones tras un choque', () => {
  it.each([0, 2500])('respeta lo releído (%i bps), otro cambio y una renuncia expresa', guardado => {
    const items = [item('a', 'Sopa', 12000, { my_bps: guardado, remaining_bps: 0 }),
      item('b', 'Tacos', 8000), item('c', 'Pan', 1000, { my_bps: 5000 })];
    const cambios = new Map([['b', 5000], ['c', 0]]);
    const seleccion = seleccionDelBorrador(items, cambios);
    expect(pedidoDeSeleccion(items, seleccion)).toEqual([
      ...(guardado ? [{ item_id: 'a', fraction_bps: 2500 }] : []),
      { item_id: 'b', fraction_bps: 5000 },
    ]);
    expect(cambios.has('a')).toBe(false);
  });
});

describe('AF-VIAJES · 1i · elegir lo que consumí', () => {
  it('título y subtítulo: lugar · fecha · quién pagó · cómo se divide', () => {
    const html = render(MARISCOS);
    expect(html).toContain('Mariscos El Faro');
    expect(html).toContain('8 oct · Pagó Luis Perez · Por lo que pidió cada uno');
  });

  it('«Quién ya eligió»: tilde para quien eligió y «Diego · falta elegir»; nunca qué eligió cada uno', () => {
    const html = render(MARISCOS);
    expect(html).toContain('Quién ya eligió');
    expect(html).toContain('Diego · falta elegir');
    expect(html).toMatch(/vjt-eligio"><svg[^]*?<\/svg>Tú</);
    expect(html).not.toContain('Luis · falta elegir');
  });

  it('🔴 la lista se ve como la de la mesa: lo mío con píldora y mi parte; libre con precio; lo de otros con candado', () => {
    const html = render(MARISCOS);
    expect(html).toContain('¿Qué consumiste?');
    expect(html).toContain('qc-lista');
    // Aguachile entero, Guacamole ½ y Margarita ¼: lo mío, con mi parte en pesos.
    expect((html.match(/qc-fila qc-mia"/g) ?? []).length).toBe(3);
    expect(html).toContain('aria-label="Cambiar la porción de Aguachile: Entero"');
    expect(html).toMatch(/Guacamole[^]*?½[^]*?\$80</);
    expect(html).toMatch(/4 ×<\/span><span class="qc-nombre qc-nombre--mio">Margarita/);
    // Tacos: libre, botón con su precio.
    expect(html).toMatch(/class="qc-fila qc-libre"[^>]*aria-label="Tacos de pescado \(3\)"/);
    // Ceviche: lo eligió otro, sin nombre de quién.
    expect(html).toMatch(/qc-fila qc-otro[^]*?Ceviche de camarón[^]*?Lo eligió otro/);
  });

  it('el pie: «Te toca» con «Total del ticket $2,200» y «Listo»', () => {
    const html = render(MARISCOS);
    expect(html).toContain('vj-pie');
    expect(html).toContain('Te toca');
    expect(html).toContain('Total del ticket $2,200');
    expect(html).toContain('$530');
    expect(html).toContain('>Listo</button>');
  });

  it('🔴 eligiendo, «Te toca» es la vista previa (½ de los tacos suma $142.50)', () => {
    const seleccion = seleccionGuardada(MARISCOS.items);
    seleccion.set('i2', 5000);
    const html = render(MARISCOS, { seleccion });
    expect(html).toContain('$672.50');
  });

  it('con la píldora abierta, el selector Entero · ½ · ⅓ · ¼ y «Soltar» debajo del plato', () => {
    const seleccion = seleccionGuardada(MARISCOS.items);
    seleccion.set('i2', 10000);
    const html = render(MARISCOS, { seleccion, abierto: 'i2' });
    expect(html).toMatch(/Tacos de pescado .*?aria-expanded="true".*?class="qc-parte".*?class="qc-porciones"/);
    expect(html).toMatch(/role="radiogroup" aria-label="Porción de Tacos de pescado \(3\)"/);
    expect([...html.matchAll(/class="qc-opcion[^"]*">([^<]+)</g)].map((m) => m[1])).toEqual(['Entero', '½', '⅓', '¼']);
    expect(html).toContain('>Soltar</button>');
  });

  it('🔴 sin poder elegir: sólo se ve (sin «Listo» ni botones en la lista) y con la barra de abajo', () => {
    const html = render({ ...MARISCOS, puedo_elegir: false });
    expect(html).not.toContain('vj-pie');
    expect(html).not.toContain('>Listo<');
    expect(html).not.toContain('qc-libre');
    expect(html).not.toContain('Soltar');
    expect(html).toContain('Total del ticket');
  });
});

describe('AF-VIAJES · 1j · «Pagar el total»', () => {
  const CAFE: TicketDelViaje = {
    ...MARISCOS, lugar: 'Café Caribe', tipo_lugar: 'cafe', fecha_ticket: '2026-10-07', forma: 'total', monto_cents: 38000, total_cents: 38000,
    pagado_por: 'm-diego', items: [], te_toca_cents: 0, puedo_elegir: false, pagadores: [{ miembro_id: 'm-diego', monto_cents: 38000 }],
  };

  it('invita quien pagó: su nombre de pila, el total y «Te toca» $0', () => {
    const html = render(CAFE);
    expect(html).toContain('7 oct · Pagó Diego Torres · Pagar el total');
    expect(html).toContain('Invita Diego');
    expect(html).toContain('Diego Torres pagó el total de este ticket. No te toca nada.');
    expect(html).toContain('Total del ticket');
    expect(html).toContain('$380');
    expect(html).toContain('$0');
    expect(html).not.toContain('vj-pie');
  });

  it('si lo pagué yo: «Invitas tú»', () => {
    const html = render({ ...CAFE, pagado_por: 'm-ana', pagaste_tu: true, te_toca_cents: 38000 });
    expect(html).toContain('Invitas tú');
    expect(html).toContain('Pagaste el total de este ticket. Nadie te debe nada.');
    expect(html).not.toContain('Invita Diego');
  });
});

describe('AF-VIAJES · «En partes iguales»', () => {
  const BAR: TicketDelViaje = {
    ...MARISCOS, lugar: 'Bar La Ola', tipo_lugar: 'bar', forma: 'iguales', monto_cents: 96000, total_cents: 96000, pagado_por: 'm-ana',
    pagaste_tu: true, items: [], te_toca_cents: 24000, puedo_elegir: false,
    personas: [persona('m-ana'), persona('m-luis'), persona('m-sofia'), persona('m-diego', true, false)],
    pagadores: [{ miembro_id: 'm-ana', monto_cents: 96000 }],
  };

  it('entre quiénes se divide, el total y lo que te toca', () => {
    const html = render(BAR);
    expect(html).toContain('Se divide entre los que estuvieron');
    expect(html).toContain('Tú, Luis y Sofia');
    expect(html).toContain('$960');
    expect(html).toContain('$240');
    expect(html).not.toContain('¿Quiénes estuvieron?');
  });

  it('🔴 si lo pagué y el viaje sigue abierto: la lista editable y «Guardar» (apagado sin cambios)', () => {
    const html = render({ ...BAR, puedo_marcar_presentes: true });
    expect(html).toContain('¿Quiénes estuvieron?');
    expect([...html.matchAll(/role="checkbox" aria-checked="(true|false)"/g)].map((m) => m[1])).toEqual(['true', 'true', 'true', 'false']);
    expect(html).toMatch(/<button type="button" class="btn btn-navy vjt-guardar" disabled="">Guardar<\/button>/);
    const cambiado = render({ ...BAR, puedo_marcar_presentes: true }, { ausentes: new Set() });
    expect(cambiado).toMatch(/<button type="button" class="btn btn-navy vjt-guardar">Guardar<\/button>/);
  });
});

describe('🔴 D263 · al entrar a un ticket que pagaron varios', () => {
  const leer = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const tarjeta = (html: string) => (html.includes('Quiénes pagaron')
    ? leer(html.slice(html.indexOf('Quiénes pagaron'), html.indexOf('</section>', html.indexOf('Quiénes pagaron')))) : null);
  const VARIOS: TicketDelViaje = {
    ...MARISCOS, pagado_por: 'm-luis', pagaste_tu: true,
    pagadores: [{ miembro_id: 'm-luis', monto_cents: 120000 }, { miembro_id: 'm-ana', monto_cents: 70000 }, { miembro_id: null, monto_cents: 30000 }],
  };

  it('la línea de arriba dice cuántos pagaron, no «Pagaste tú» ni «Pagó Luis»', () => {
    const html = render(VARIOS);
    expect(html).toContain('8 oct · Pagaron 3 personas · Por lo que pidió cada uno');
    expect(html).not.toContain('Pagaste tú');
    expect(html).not.toContain('Pagó Luis');
  });

  it('«Quiénes pagaron»: cada uno con lo que pagó, en el orden del dueño; yo como «Tú» y una cuenta que ya no está', () => {
    expect(tarjeta(render(VARIOS))).toBe('Quiénes pagaron Luis Perez $1,200 Tú $700 Cuenta eliminada $300');
  });

  it('también en partes iguales y en «Pagar el total»', () => {
    const iguales = render({ ...VARIOS, forma: 'iguales', items: [], puedo_elegir: false });
    expect(tarjeta(iguales)).toBe('Quiénes pagaron Luis Perez $1,200 Tú $700 Cuenta eliminada $300');
    const total = render({ ...VARIOS, forma: 'total', items: [], puedo_elegir: false, te_toca_cents: 70000 });
    expect(tarjeta(total)).toBe('Quiénes pagaron Luis Perez $1,200 Tú $700 Cuenta eliminada $300');
    expect(total).toContain('Invitan quienes pagaron');
    expect(total).toContain('Cada uno pone lo que pagó. Nadie les debe nada.');
    expect(total).not.toContain('Invita Luis');
    const sinMi = render({ ...VARIOS, forma: 'total', items: [], puedo_elegir: false, pagaste_tu: false, te_toca_cents: 0,
      pagadores: [{ miembro_id: 'm-luis', monto_cents: 120000 }, { miembro_id: 'm-sofia', monto_cents: 100000 }] });
    expect(sinMi).toContain('Cada uno pone lo que pagó. No te toca nada.');
  });

  it('control · uno solo: sin la tarjeta, la línea de siempre', () => {
    const html = render(MARISCOS);
    expect(tarjeta(html)).toBeNull();
    expect(html).toContain('Pagó Luis Perez');
  });
});

describe('AF-VIAJES · el ticket · cargando, 404 y red', () => {
  it('los tres estados', () => {
    expect(renderToStaticMarkup(<TicketEstadoVista estado="cargando" onReintentar={nada} />)).toContain('aria-busy="true"');
    const no = renderToStaticMarkup(<TicketEstadoVista estado="no_disponible" onReintentar={nada} />);
    expect(no).toContain('Este viaje ya no está disponible.');
    expect(no).toContain('Ver tus viajes');
    expect(renderToStaticMarkup(<TicketEstadoVista estado="error" onReintentar={nada} />)).toContain('Reintentar');
  });
});

describe('🔴 D276 · el detalle de un ticket: quiénes estuvieron en las tres formas, el personal y el no presente', () => {
  const es = (x: string, ...a: unknown[]) => traducir(x, 'es', ...a);
  const PERSONAL = 'Es tu gasto personal: sólo lo ves tú y no suma al total del viaje.';
  const NO_ESTUVE = 'No estuviste en este ticket: no eliges nada.';
  const casillas = (html: string) => [...html.slice(html.indexOf('¿Quiénes estuvieron?')).matchAll(/role="checkbox" aria-checked="(true|false)"/g)]
    .map((m) => m[1] === 'true');

  it('🔴 D276-2 · con `puedo_marcar_presentes`, la lista editable y «Guardar» también en «consumo», con su ayuda', () => {
    const html = render({ ...MARISCOS, puedo_marcar_presentes: true });
    expect(html).toContain('¿Quiénes estuvieron?');
    expect(html).toContain('Sólo eligen los que estuvieron. Desmarca a quien no estuvo.');
    expect(casillas(html)).toEqual([true, true, true, true]);
    expect(html).toMatch(/<button type="button" class="btn btn-navy vjt-guardar" disabled="">Guardar<\/button>/);
    // Y elegir sigue ahí: estuve y puedo elegir.
    expect(html).toContain('¿Qué consumiste?');
  });

  it('🔴 D276-2 · y en «Pagar el total», sin texto de ayuda (el plan)', () => {
    const TOTAL: TicketDelViaje = { ...MARISCOS, forma: 'total', items: [], puedo_elegir: false, puedo_marcar_presentes: true,
      pagado_por: 'm-ana', pagaste_tu: true, pagadores: [{ miembro_id: 'm-ana', monto_cents: 220000 }] };
    const html = render(TOTAL);
    expect(html).toContain('¿Quiénes estuvieron?');
    expect(html).toContain('vjt-guardar');
    expect(html).not.toContain('vjt-texto--ayuda');
  });

  it('control · sin `puedo_marcar_presentes`, en «consumo» no hay lista para editar', () => {
    expect(render(MARISCOS)).not.toContain('¿Quiénes estuvieron?');
  });

  it('🔴 D276-4 · en «consumo», si no estuve: la línea y la lista se ve sin poder elegir', () => {
    const NO: TicketDelViaje = { ...MARISCOS, puedo_elegir: false,
      personas: [persona('m-ana', false, false), persona('m-luis'), persona('m-sofia'), persona('m-diego', false)] };
    const html = render(NO);
    expect(html).toContain(NO_ESTUVE);
    expect(html).toMatch(/<section class="vj-card vjt-aviso-ticket" role="note"><p class="vjt-texto">No estuviste/);
    expect(avisoDelTicket(NO, MIEMBROS, es)).toBe(NO_ESTUVE);
    // Estuve: no hay línea.
    expect(render(MARISCOS)).not.toContain(NO_ESTUVE);
    expect(avisoDelTicket(MARISCOS, MIEMBROS, es)).toBeNull();
  });

  it('🔴 D276-4 · «Quién ya eligió» lista sólo a los que estuvieron: quien no estuvo no «falta elegir»', () => {
    const SIN_DIEGO: TicketDelViaje = { ...MARISCOS,
      personas: [persona('m-ana'), persona('m-luis'), persona('m-sofia'), persona('m-diego', false, false)] };
    const html = render(SIN_DIEGO);
    expect(html).toContain('Quién ya eligió');
    expect(html).not.toContain('Diego');
    // Control: presente y sin elegir, sí.
    expect(render(MARISCOS)).toContain('Diego · falta elegir');
  });

  it('🔴 D276-3 · en un gasto personal en «consumo», no hay «Quién ya eligió», lista para elegir ni «Listo»', () => {
    const P: TicketDelViaje = { ...MARISCOS, personal: true, puedo_elegir: false, pagado_por: 'm-ana', pagaste_tu: true,
      pagadores: [{ miembro_id: 'm-ana', monto_cents: 220000 }],
      personas: [persona('m-ana', false), persona('m-luis', false, false), persona('m-sofia', false, false), persona('m-diego', false, false)] };
    const html = render(P);
    expect(html).not.toContain('Quién ya eligió');
    expect(html).not.toContain('falta elegir');
    expect(html).not.toContain('>Listo<');
    expect(html).not.toContain('¿Qué consumiste?');
    expect(html).not.toContain('qc-lista');
    // Quedan el total y lo que me toca (todo).
    expect(html).toContain('Total del ticket');
    expect(html).toContain('Te toca');
  });

  it('D276-4 · la línea del no presente es sólo de «consumo» (en iguales o total no hay nada que elegir)', () => {
    const fuera = [persona('m-ana', false, false), persona('m-luis')];
    expect(avisoDelTicket({ ...MARISCOS, forma: 'iguales', personas: fuera }, MIEMBROS, es)).toBeNull();
    expect(avisoDelTicket({ ...MARISCOS, forma: 'total', personas: fuera }, MIEMBROS, es)).toBeNull();
  });

  it('🔴 D276-3 · un gasto personal: «Es tu gasto personal…», arriba y en su color, en las tres formas', () => {
    for (const forma of ['consumo', 'iguales', 'total'] as const) {
      const P: TicketDelViaje = { ...MARISCOS, forma, personal: true, puedo_elegir: false, puedo_marcar_presentes: true,
        pagado_por: 'm-ana', pagaste_tu: true, te_toca_cents: 220000, pagadores: [{ miembro_id: 'm-ana', monto_cents: 220000 }],
        personas: [persona('m-ana'), persona('m-luis', false, false), persona('m-sofia', false, false), persona('m-diego', false, false)] };
      const html = render(P);
      expect(html, forma).toContain(PERSONAL);
      expect(html, forma).toContain('vjt-aviso-ticket vjt-personal');
      // Manda el personal: nunca dice además que no estuve.
      expect(html, forma).not.toContain(NO_ESTUVE);
      // Lo cargué yo: puedo cambiar quiénes estuvieron y compartirlo.
      expect(html, forma).toContain('¿Quiénes estuvieron?');
      expect(avisoDelTicket(P, MIEMBROS, es), forma).toBe(PERSONAL);
    }
  });

  it('D276-2 · el 409 de quien ya eligió, dicho con su nombre; si soy yo, en segunda persona; sin nombre, «Alguien»', () => {
    expect(textoYaEligio('m-luis', MIEMBROS, es)).toBe('Luis Perez ya eligió: no se puede desmarcar.');
    expect(textoYaEligio('m-ana', MIEMBROS, es)).toBe('Ya elegiste: no te puedes desmarcar.');
    expect(textoYaEligio(null, MIEMBROS, es)).toBe('Alguien ya eligió: no se puede desmarcar.');
    expect(textoYaEligio('m-otro', MIEMBROS, es)).toBe('Alguien ya eligió: no se puede desmarcar.');
  });
});

describe('🔴 V-02 · el ticket de un viaje cerrado (desde Estadísticas), sólo para ver', () => {
  const es = (x: string, ...a: unknown[]) => traducir(x, 'es', ...a);
  const CERRADO = 'Este viaje ya se cerró: el ticket es sólo para ver.';
  const FROZEN: TicketDelViaje = { ...MARISCOS, puedo_elegir: false, puedo_marcar_presentes: false, sin_repartir_cents: 0 };

  it('🔴 la línea arriba, y nada para elegir, marcar ni borrar', () => {
    const html = render(FROZEN, { cerrado: true });
    expect(html).toContain(CERRADO);
    expect(html).not.toContain('>Listo<');
    expect(html).not.toContain('¿Quiénes estuvieron?');
    expect(html).not.toContain('Eliminar');
    // «Falta elegir» ya no es cierto: al cerrar se repartió.
    expect(html).not.toContain('Quién ya eligió');
    expect(html).not.toContain('falta elegir');
    // Lo mío se sigue viendo, con el total y lo que me toca.
    expect(html).toContain('Total del ticket');
    expect(html).toContain('Te toca');
  });

  it('manda sobre las otras líneas (el personal, el que no estuvo), sin el color del personal', () => {
    expect(avisoDelTicket({ ...FROZEN, personal: true }, MIEMBROS, es, true)).toBe(CERRADO);
    expect(avisoDelTicket({ ...FROZEN, personas: [persona('m-ana', false, false)] }, MIEMBROS, es, true)).toBe(CERRADO);
    expect(render({ ...FROZEN, personal: true }, { cerrado: true })).toContain('<section class="vj-card vjt-aviso-ticket" role="note">');
  });

  it('control: con el viaje abierto, ninguna línea de cerrado', () => {
    expect(render(MARISCOS)).not.toContain(CERRADO);
    expect(avisoDelTicket(MARISCOS, MIEMBROS, es)).toBeNull();
  });

  it('la pantalla le pasa si el viaje ya no está abierto', () => {
    const fuente = readFileSync(new URL('./TicketScreen.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain("cerrado={viaje.estado !== 'abierto'}");
  });
});

describe('🔴 D278-2 · D284 · el total impreso en el ticket del viaje', () => {
  const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // Renglones $2,200, IVA aparte $352, servicio $150 y descuento $100: total $2,602.
  const CON_AJUSTES: TicketDelViaje = {
    ...MARISCOS, puedo_elegir: false, iva_aparte_cents: 35200, servicio_cents: 15000, descuentos_cents: 10000, total_cents: 260200,
    te_toca_cents: 62700, te_toca_platos_cents: 53000, pagadores: [{ miembro_id: 'm-luis', monto_cents: 260200 }],
  };

  it('con ajustes: platos, IVA, cargo por servicio y descuento, el total impreso, «Te toca» y su detalle', () => {
    const html = render(CON_AJUSTES);
    const totales = html.slice(html.indexOf('vjt-totales'));
    expect(totales).toContain('<dl class="vjt-ajustes">');
    expect(texto(totales)).toMatch(/Platos \$2,200 IVA \$352 Cargo por servicio \$150 Descuento −\$100 Total del ticket \$2,602 Te toca \$627 Este ticket tiene un descuento de \$100 que se reparte entre todos\. Tus platos \$530 · Tu parte del resto \$97/);
  });

  it('el resto puede ser negativo (descuentos mayores que el servicio y el IVA): con el signo menos', () => {
    const html = render({ ...CON_AJUSTES, iva_aparte_cents: 0, servicio_cents: 0, descuentos_cents: 20000, total_cents: 200000,
      te_toca_cents: 48200, pagadores: [{ miembro_id: 'm-luis', monto_cents: 200000 }] });
    expect(texto(html)).toContain('Tus platos $530 · Tu parte del resto −$48');
  });

  it('sin ajustes, como antes: ni filas ni detalle, y el total es la suma de los renglones', () => {
    const html = render({ ...MARISCOS, puedo_elegir: false });
    expect(html).not.toContain('vjt-ajustes');
    expect(html).not.toContain('vjt-toca-detalle');
    expect(texto(html)).toContain('Total del ticket $2,200');
  });

  it('eligiendo, el pie dice el total impreso', () => {
    const html = render({ ...CON_AJUSTES, puedo_elegir: true });
    expect(html).toContain('<span class="vjt-sub">Total del ticket $2,602</span>');
  });
});

// D816: el aviso describe el ticket, sin cambiar los importes por persona.
describe('C191D D816 · descuento del ticket por espectador e idioma', () => {
  for (const idioma of ['es', 'en'] as const) for (const descuento of [0, 150]) for (const eligio of [false, true]) {
    const caso = `${idioma} · descuento ${descuento} · eligió ${eligio}`;
    const ticket: TicketDelViaje = { ...MARISCOS, puedo_elegir: false,
      servicio_cents: 200, descuentos_cents: descuento, total_cents: 220200 - descuento,
      personas: MARISCOS.personas.map(p => ({ ...p, ya_eligio: p.miembro_id === 'm-ana' ? eligio : p.ya_eligio })),
      items: eligio ? MARISCOS.items : MARISCOS.items.map(i => ({ ...i, my_bps: 0, my_amount_cents: 0 })),
      te_toca_cents: eligio ? 53000 : 1350, te_toca_platos_cents: eligio ? 53000 : 1350 };
    const obtener = () => {
      vi.stubGlobal('localStorage', { getItem: () => idioma });
      try { return render(ticket); } finally { vi.unstubAllGlobals(); }
    };
    it(`aviso D816 · ${caso}`, () => {
      const h = obtener().replace(/&#x27;/g, "'");
      const aviso = idioma === 'es'
        ? 'Este ticket tiene un descuento de $1.50 que se reparte entre todos.'
        : "This receipt has a $1.50 discount that's shared by everyone.";
      expect(h.includes(aviso)).toBe(descuento > 0);
      expect(h.includes(idioma === 'es' ? 'Este ticket tiene un descuento de' : 'This receipt has a')).toBe(descuento > 0);
      expect(h).not.toContain('con descuento');
      expect(h).not.toContain('with discount');
      if (descuento > 0) {
        expect(h.indexOf(aviso)).toBeGreaterThan(h.indexOf('vjt-total-fila--toca'));
        expect(h.indexOf(aviso)).toBeLessThan(h.lastIndexOf('vjt-toca-detalle'));
      }
    });
    it(`importes idénticos a la base · ${caso}`, () => {
      const h = obtener();
      const importes = [...h.matchAll(/class="vjt-total-monto">([^<]+)</g)].map(m => m[1]);
      expect(importes).toEqual([descuento ? '$2,200.50' : '$2,202', eligio ? '$530' : '$13.50']);
      expect(h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).toContain(idioma === 'es'
        ? `Tus platos ${eligio ? '$530' : '$13.50'} · Tu parte del resto $0`
        : `Your dishes ${eligio ? '$530' : '$13.50'} · Your share of the rest $0`);
    });
  }
});

it('el total del ticket conserva la moneda del escaneo', () => {
  const html = render({ ...MARISCOS, moneda: 'EUR', puedo_elegir: false });
  expect(html).toContain('class="vjt-total-monto">€2,200<');
  expect(render({ ...MARISCOS, moneda: 'EUR' })).toContain('Total del ticket €2,200');
});

vi.mock('react', async original => ({ ...await original<typeof import('react')>() }));
vi.mock('../../auth/AuthContext', async original => ({
  ...await original<typeof import('../../auth/AuthContext')>(), useAuth: () => ({ session: null }),
}));

it('el visor recibe el total en la moneda del ticket, incluido el servicio', () => {
  const ticket = { ...MARISCOS, moneda: 'EUR', servicio_cents: 150, total_cents: 220150,
    ticket_image: { thumb: true, full: true } };
  const viaje = { estado: 'abierto', miembros: MIEMBROS, tickets: [], moneda: 'MXN' };
  const ver = vi.spyOn(visor, 'VisorDelTicket').mockReturnValue(null);
  vi.spyOn(foto, 'useCapacidadFotoDelTicket').mockReturnValue({
    modo: 'full_retained', guardaCompleta: true, diasDeLaCompleta: 90,
  });
  vi.spyOn(fotos, 'useFotoDelTicket').mockReturnValue({ url: null, estado: 'lista', reintentar: nada });
  // Renderizar sólo la foto que la pantalla entrega a la vista, con el visor abierto.
  function FotoAbierta() {
    const estado = vi.spyOn(React, 'useState');
    estado.mockReturnValueOnce([{ fase: 'listo', ticket, viaje }, nada]);
    const pantalla = TicketScreen({ viajeId: 'viaje', ticketId: ticket.id });
    const vista = React.Children.toArray(pantalla.props.children)
      .find((el): el is React.ReactElement<TicketVistaProps> => React.isValidElement(el) && el.type === TicketVista);
    estado.mockReturnValueOnce([true, nada]);
    return <>{vista?.props.foto}</>;
  }
  try {
    renderToStaticMarkup(<IdiomaProvider><FotoAbierta /></IdiomaProvider>);
    expect(ver.mock.calls[0]?.[0].tickets).toMatchObject([{ clave: ticket.id, monto: '€2,201.50' }]);
  } finally {
    vi.restoreAllMocks();
  }
});
