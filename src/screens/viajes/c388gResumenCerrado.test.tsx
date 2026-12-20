import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { CONTRATO_VIAJES, decodeResumenDeViaje } from '../../api/viajes';
import { traducir } from '../../i18n/idioma';
import { VistaDelViajeCerrado } from './ViajeCerradoScreen';

const lugar = {
  ticket_id: 't', lugar: 'Terraza', tipo_lugar: 'cafe', fecha_ticket: null, forma: 'consumo',
  pagaste_tu: true, mi_monto_cents: 1250, asignado_al_cierre_cents: 250,
  items: [{ name: 'Café', fraction_bps: 10000, amount_cents: 1000 }],
};

function leer(fila: unknown, total = 25625) {
  return decodeResumenDeViaje({ contract: CONTRATO_VIAJES, resumen: {
    viaje_id: 'v', nombre: 'Viaje', fecha_desde: null, fecha_hasta: null, personas: 2,
    consumiste_cents: total, pagaste_en_tickets_cents: total, te_transfirieron_cents: 0, transferiste_cents: 0,
    por_tipo_de_lugar: [{ tipo_lugar: 'cafe', monto_cents: total }], lugares: [fila],
  } }, 'v');
}

it('C388G · rechaza un lugar sin moneda', () => {
  expect(() => leer(lugar)).toThrow();
});

it.each(['ZZZ', 'eur', ' EUR', '', null, 15])('C388G · rechaza la moneda ajena al catálogo %j', moneda => {
  expect(() => leer({ ...lugar, moneda })).toThrow();
});

it.each([
  ['EUR', 25625, '$256.25', '€12.50', '€10', '€2.50'],
  ['MXN', 1250, '$12.50', '$12.50', '$10', '$2.50'],
] as const)('C388G · cerrado sin transferencias en %s, totales en pesos y lugar en su moneda',
  (moneda, total, pesos, monto, item, asignado) => {
    const resumen = leer({ ...lugar, moneda }, total);
    const nada = () => undefined;
    const html = renderToStaticMarkup(<VistaDelViajeCerrado carga={{ estado: 'listo', resumen }}
      idioma="es" t={(s, ...a) => traducir(s, 'es', ...a)} abiertos={new Set(['t'])}
      onAlternar={nada} onReintentar={nada} onVerViajes={nada} />);
    expect(html.match(/<dd>[^<]+<\/dd>/g)).toEqual([`<dd>${pesos}</dd>`, `<dd>${pesos}</dd>`]);
    expect(html).toContain(`class="vjd-tipo-monto">${pesos}</span>`);
    expect(html).toContain('Lugares visitados · 1');
    expect(html).toContain(`class="vjd-lugar-monto">${monto}</span>`);
    expect(html).toContain(`class="vjd-item-monto">${item}</span>`);
    expect(html).toContain(`Incluye ${asignado} que se te asignó al cerrar.`);
  });

it('con un lugar en euros, las transferencias recibidas y enviadas se ven en pesos', () => {
  const resumen = { ...leer({ ...lugar, moneda: 'EUR' }), te_transfirieron_cents: 12345, transferiste_cents: 6789 };
  const nada = () => undefined;
  const html = renderToStaticMarkup(<VistaDelViajeCerrado carga={{ estado: 'listo', resumen }}
    idioma="es" t={(s, ...a) => traducir(s, 'es', ...a)} abiertos={new Set(['t'])}
    onAlternar={nada} onReintentar={nada} onVerViajes={nada} />);
  expect(html).toContain('<dt>Te transfirieron</dt><dd>$123.45</dd>');
  expect(html).toContain('<dt>Transferiste</dt><dd>$67.89</dd>');
  expect(html).toContain('€12.50');
});
