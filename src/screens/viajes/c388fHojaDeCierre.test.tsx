import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { IdiomaProvider } from '../../i18n/idioma';
import type { DetalleViaje, TipoSugerido, VistaPreviaCierre } from '../../api/viajes';
import { HojaCerrarVista, TiposAplicados } from './ViajeScreen';

const eur = { moneda: 'EUR', tasa: '21.3959', fuente: 'bce', fecha: '2026-12-18' } as const;
const usd = { ...eur, moneda: 'USD', tasa: '17.829917' } as const;
const falta = { moneda: 'EUR', tasa: null, fuente: null, fecha: null } as const;
const viaje = { nombre: 'Costa', miembros: [], tickets: [], mi_miembro_id: 'm1' } as unknown as DetalleViaje;
const previa: VistaPreviaCierre = {
  todos_eligieron: false, tickets: 2,
  asignaciones: [{ ticket_id: 'a', lugar: 'Sol', fecha_ticket: '2026-12-17', miembro_id: 'm1', monto_cents: 12345 }],
  balances: [{ miembro_id: 'otro', balance_cents: 9876543 }],
  transferencias: [{ de: 'otro', a: 'm1', monto_cents: 8765432 }],
};
const nada = () => undefined;
function hoja(tipos: readonly TipoSugerido[], escritos: Record<string, string>, revisar = false) {
  return renderToStaticMarkup(<IdiomaProvider><HojaCerrarVista viaje={viaje} tipos={tipos} escritos={escritos}
    preview={tipos.some(f => f.tasa === null) ? null : previa} revisar={revisar} fallo={false}
    enviando={false} onConfirmar={nada} onReintentar={nada} onRevisar={nada} /></IdiomaProvider>).replaceAll('&#x27;', "'");
}
afterEach(() => vi.unstubAllGlobals());

it.each(['es', 'en'])('v15 · %s · atribución exacta, edición por valor y privacidad', idioma => {
  vi.stubGlobal('localStorage', { getItem: () => idioma });
  const es = idioma === 'es';
  const t3 = es ? 'Tipo de cambio del BCE del 18 dic 2026.' : 'ECB exchange rate of Dec 18, 2026.';
  const t4 = es ? 'Tipo de cambio del BCE del 18 dic 2026, calculado con el euro.' : 'ECB exchange rate of Dec 18, 2026, calculated via the euro.';
  const t10 = es ? 'Al cerrar, PayMe pasa los gastos a pesos con estos tipos de cambio.' : 'When you close, PayMe converts the expenses to pesos with these exchange rates.';
  const h = hoja([eur, usd], { EUR: '21.39590', USD: '17.829917' });
  expect(h).toContain(t3);
  expect(h).toContain(t4);
  expect(h).toContain('value="17.829917"');
  expect(h).toContain(es ? 'aria-label="Tipo de cambio de USD"' : 'aria-label="USD exchange rate"');
  expect(h).toContain('$123.45');
  expect(h).not.toMatch(/98,765|87,654|9876543|8765432|Manual/);
  const editada = hoja([eur, usd], { EUR: '21.39590', USD: '20,5' }, true);
  expect(editada).toContain(t3);
  expect(editada).not.toContain(t4);
  expect(editada).not.toContain('$123.45');
  expect(editada).toContain(t10);
  expect(editada).toContain(es ? 'Manual (editado)' : 'Manual (edited)');
  expect(editada).toContain(es ? 'Algo cambió en el viaje. Revisa los tipos de cambio.' : 'Something changed in the trip. Check the exchange rates.');
  const vacia = hoja([falta], { EUR: '' });
  expect(vacia).toContain(es ? 'No pudimos obtener el tipo de cambio. Escríbelo tú.' : "We couldn't get the exchange rate. Enter it yourself.");
  expect(vacia).toContain(t10);
  expect(vacia).toContain('value=""');
  expect(vacia).toContain('class="btn btn-navy" disabled=""');
  expect(vacia).toContain(es ? 'Revisar tickets' : 'Review tickets');
  const lectura = renderToStaticMarkup(<IdiomaProvider><TiposAplicados tipos={[
    { ...eur, editado: false }, { ...usd, editado: false },
  ]} /></IdiomaProvider>);
  expect(lectura).toContain(es ? 'Tipo de cambio' : 'Exchange rate');
  expect(lectura).toContain(t3);
  expect(lectura).toContain(t4);
  expect(lectura).toContain('1 USD = $17.829917 MXN');
  for (const texto of ['0', '', 'abc', '€21', '1e2', '.5', '1.', '1.0000001', '100000.000001']) {
    const html = hoja([eur], { EUR: texto });
    expect(html).toContain('class="btn btn-navy" disabled=""');
    expect(html).toContain(texto === '1.0000001' ? (es ? 'Usa hasta 6 decimales.' : 'Use up to 6 decimals.')
      : texto === '100000.000001' ? (es ? 'El máximo es 100000.' : 'The maximum is 100000.')
        : (es ? 'Escribe un número mayor que 0.' : 'Enter a number greater than 0.'));
  }
  for (const texto of ['0.000001', '100000']) expect(hoja([falta], { EUR: texto })).not.toContain('disabled=""');
});
