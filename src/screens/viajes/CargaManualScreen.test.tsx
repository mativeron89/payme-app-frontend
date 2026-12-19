import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DetalleViaje, MiembroViaje } from '../../api/viajes';
import { CargaManualVista, montoTipeado } from './CargaManualScreen';
import { MockApiError } from '../../api/mock/mockApi';
import { traducir } from '../../i18n/idioma';
import { DesplegableMiembros, mensajeAlQuitarMiembro } from './ViajeScreen';

/** D244 · D245 · la carga manual de un gasto del viaje y el desplegable «Miembros». */
function miembro(id: string, first: string, last: string, extra: Partial<MiembroViaje> = {}): MiembroViaje {
  return { id, first_name: first, last_name: last, username: null, eliminada: false, es_yo: false, balance_cents: 0, falta_elegir: 0, has_avatar: false, monedas: [], pagado_cents: 0, ...extra };
}
const MIEMBROS = [
  miembro('m-yo', 'Ana', 'López', { es_yo: true, username: 'ana.lopez' }),
  miembro('m-luis', 'Luis', 'Pérez', { username: 'luis.perez' }),
  miembro('m-sofia', 'Sofía', 'Ramírez'),
];
const VIAJE = {
  id: 'v-1', nombre: 'Cancún 2026', fecha_desde: null, fecha_hasta: null, estado: 'abierto', creado_en: null,
  mi_miembro_id: 'm-yo', miembros: MIEMBROS, invitados: [], destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: 0, gasto_del_grupo_cents: 0,
  tickets: [], sin_repartir: [], transferencias: [], transferencias_pendientes: 0, color: null, has_photo: false, hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null,
  notas: { escribieron: 0, total: 3, nuevo: false },
} as const satisfies DetalleViaje;

const texto = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('el monto tipeado, en centavos enteros', () => {
  it.each([
    ['1200', 120000], ['1,200', 120000], ['$1,200.50', 120050], ['  85.5 ', 8550], ['0.01', 1],
  ])('«%s» → %i', (entrada, cents) => {
    expect(montoTipeado(entrada)).toBe(cents);
  });

  it.each(['', '0', '0.00', 'abc', '12.345', '1.2.3', '-5', '99999999'])('«%s» no es un monto', (entrada) => {
    expect(montoTipeado(entrada)).toBeNull();
  });

  it('🔴 F-03 · la coma decimal: «12,50» es $12.50, no $1,250; «1.250» es ambiguo y no se acepta', () => {
    expect(montoTipeado('12,50')).toBe(1250);
    expect(montoTipeado('1.250,00')).toBe(125000);
    expect(montoTipeado('1.250')).toBeNull();
  });

  it('el tope del dueño para un gasto a mano: $1,000,000 sí, un centavo más no', () => {
    expect(montoTipeado('1,000,000')).toBe(100_000_000);
    expect(montoTipeado('1000000.01')).toBeNull();
  });
});

describe('D244 · la pantalla de la carga manual', () => {
  const html = renderToStaticMarkup(<CargaManualVista viaje={VIAJE} />);
  const leido = texto(html);

  it('la burbuja dice sólo «Agregar gasto» (respuesta D)', () => {
    // D285 · la tarjeta blanca: el cuadro con el lápiz y el título solo.
    expect(html).toMatch(/<div class="title-card"><div class="title-card-fila"><span class="title-card-cuadro" data-icono="lapiz" aria-hidden="true"><svg[^]*?<\/svg><\/span><div class="title-card-textos"><h1 class="title-card-title">Agregar gasto<\/h1><\/div><\/div><\/div>/);
    expect(leido).not.toContain('Cancún 2026');
  });

  it('descripción, monto, quién pagó y entre quiénes', () => {
    expect(leido).toContain('Descripción');
    expect(html).toContain('placeholder="Por ejemplo: gasolina"');
    expect(leido).toContain('Monto');
    expect(leido).toContain('¿Entre quiénes? Se divide entre los marcados. Desmarca a quien no va.');
  });

  it('🔴 D263 · «¿Quién pagó?»: casillas, «Tú» primero y marcado; los demás sin marcar; ya no un selector', () => {
    const quien = html.slice(html.indexOf('¿Quién pagó?'), html.indexOf('¿Entre quiénes?'));
    expect(texto(quien)).toBe('¿Quién pagó? Tú Luis Pérez Sofía Ramírez');
    expect([...quien.matchAll(/role="checkbox" aria-checked="(true|false)"/g)].map((m) => m[1])).toEqual(['true', 'false', 'false']);
    // Uno solo: sin partes ni «Ajustar montos».
    expect(quien).not.toContain('Ajustar montos');
    expect(html).not.toContain('<select');
    expect(leido).not.toContain('Lo pagaste tú');
  });

  it('todos marcados al empezar, «Tú» primero', () => {
    const presentes = html.slice(html.indexOf('¿Entre quiénes?'));
    expect(presentes.match(/aria-checked="true"/g)).toHaveLength(3);
    const lista = leido.slice(leido.indexOf('¿Entre quiénes?'));
    expect(lista.indexOf('Tú')).toBeLessThan(lista.indexOf('Luis Pérez'));
  });

  it('«Listo» apagado hasta tener descripción y monto', () => {
    expect(html).toMatch(/<button type="button" data-guia="guardar-gasto" class="btn btn-navy" disabled="">Listo<\/button>/);
  });
});

describe('D245-4 · el desplegable «Miembros»', () => {
  it('abierto: cada persona con sus iniciales, su nombre y su @', () => {
    const leido = texto(renderToStaticMarkup(<DesplegableMiembros miembros={MIEMBROS} abiertoInicial />));
    expect(leido).toBe('Miembros 3 AL Tú @ana.lopez LP Luis Pérez @luis.perez SR Sofía Ramírez');
  });

  it('cerrado: sólo el título y cuántos', () => {
    const html = renderToStaticMarkup(<DesplegableMiembros miembros={MIEMBROS} />);
    expect(html).toContain('aria-expanded="false"');
    expect(texto(html)).toBe('Miembros 3');
  });

  it('D245 · con la foto de quien la tiene, en lugar de sus iniciales', () => {
    const fotoDe = (id: string) => (id === MIEMBROS[1]!.id ? 'blob:foto-de-luis' : null);
    const html = renderToStaticMarkup(<DesplegableMiembros miembros={MIEMBROS} abiertoInicial fotoDe={fotoDe} />);
    expect(html).toContain('<img class="vj-avatar-foto" src="blob:foto-de-luis" alt=""/>');
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(texto(html)).toBe('Miembros 3 AL Tú @ana.lopez Luis Pérez @luis.perez SR Sofía Ramírez');
  });
});

describe('🔴 D276-3 · el gasto a mano personal', () => {
  const PERSONAL = 'Es un gasto personal: sólo lo ves tú y no suma al total del viaje.';

  it('sólo yo en el viaje (todo marcado = sólo yo) y pagué yo: la línea, arriba del botón', () => {
    const html = renderToStaticMarkup(<CargaManualVista viaje={{ ...VIAJE, miembros: [MIEMBROS[0]!] }} />);
    expect(html).toContain(PERSONAL);
    const pie = html.slice(html.indexOf('vj-pie'));
    expect(pie.indexOf(PERSONAL)).toBeGreaterThan(-1);
    expect(pie.indexOf(PERSONAL)).toBeLessThan(pie.indexOf('class="btn btn-navy"'));
  });

  it('control · con todos marcados (más de uno), sin la línea', () => {
    expect(renderToStaticMarkup(<CargaManualVista viaje={VIAJE} />)).not.toContain(PERSONAL);
  });
});

describe('C379 · quitar miembros del viaje', () => {
  it('sólo las filas habilitadas ofrecen Quitar; la propia y la histórica son filas comunes', () => {
    const miembros = [
      miembro('propia', 'Ana', 'López', { es_yo: true, puedo_quitar: false }),
      miembro('activa', 'Luis', 'Pérez', { puedo_quitar: true }),
      miembro('historica', 'Sol', 'Gil', { puedo_quitar: false }),
    ];
    const html = renderToStaticMarkup(<DesplegableMiembros viajeId="viaje" miembros={miembros} abiertoInicial />);
    const filas = html.match(/<li class="vjv-miembro">[\s\S]*?<\/li>/g) ?? [];
    expect(filas).toHaveLength(3);
    expect(filas[0]).not.toMatch(/deslizable|Quitar/);
    expect(filas[1]).toContain('aria-label="Quitar Luis Pérez"');
    expect(filas[2]).toContain('Sol Gil');
    expect(filas[2]).not.toMatch(/deslizable|Quitar/);
    expect(html).not.toMatch(/dias_antes_en_inicio|balance_cents|pagado_cents/);
  });

  it.each([
    [409, 'viaje_member_cannot_be_removed', 'No puedes quitar a Sol porque ya tiene consumos o pagos en este viaje.'],
    [409, 'viaje_member_transfers_pending', 'No puedes quitar a Sol hasta que se resuelvan sus transferencias.'],
    [409, 'viaje_cannot_remove_self', 'No pudimos quitar a Sol. Prueba de nuevo.'],
    [404, 'viaje_member_not_found', 'No pudimos quitar a Sol. Prueba de nuevo.'],
    [403, 'viaje_not_creator', 'No pudimos quitar a Sol. Prueba de nuevo.'],
  ] as const)('muestra el texto de la respuesta %i %s', (status, code, textoEsperado) => {
    expect(mensajeAlQuitarMiembro(new MockApiError(status, code), 'Sol',
      (s, ...args) => traducir(s, 'es', ...args))).toBe(textoEsperado);
  });
});

it('quitar distingue al único presente y conserva el aviso anterior para los demás motivos', () => {
  for (const reason of ['selection', 'paid_ticket', 'present_in_equal_split', 'otro', undefined, 'only_present_in_ticket']) {
    const err = new MockApiError(409, 'viaje_member_cannot_be_removed', { reason });
    const mensaje = (idioma: 'es' | 'en') => mensajeAlQuitarMiembro(err, 'Luna Prado', (s, ...args) => traducir(s, idioma, ...args));
    expect(mensaje('es')).toBe(reason === 'only_present_in_ticket' ? 'Luna Prado es la única persona en un ticket.'
      : 'No puedes quitar a Luna Prado porque ya tiene consumos o pagos en este viaje.');
    expect(mensaje('en')).toBe(reason === 'only_present_in_ticket' ? 'Luna Prado is the only person on a ticket.'
      : 'You cannot remove Luna Prado because they already have expenses or payments on this trip.');
  }
});
