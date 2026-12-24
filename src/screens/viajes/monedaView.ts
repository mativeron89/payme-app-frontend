import type { DetalleViaje, MiembroViaje, ViajeEnLista } from '../../api/viajes';

// viajes-v1, lista: el cierre llega en pesos. monedas conserva los importes originales.
export function balancesDeInicio(v: ViajeEnLista) {
  return v.estado === 'esperando_pagos' && v.mi_balance_cents !== null
    ? [{ moneda: 'MXN', cents: v.mi_balance_cents }]
    : balancesVisibles(v);
}

export function balancesVisibles(v: ViajeEnLista | DetalleViaje) {
  const principal = v.monedas.find(f => f.moneda === v.moneda);
  const base = v.moneda === 'MXN' ? v.mi_balance_cents ?? 0 : 0;
  return [
    { moneda: v.moneda, cents: principal?.mi_balance_cents ?? base },
    ...v.monedas.filter(f => f.moneda !== v.moneda && f.mi_balance_cents)
      .map(f => ({ moneda: f.moneda, cents: f.mi_balance_cents! })),
  ];
}

export function pagosVisibles(m: MiembroViaje, moneda: string) {
  if (m.pagado_cents === null) return [];
  const pagos = m.monedas.filter(f => f.pagado_cents)
    .map(f => ({ moneda: f.moneda, cents: f.pagado_cents! }));
  if (!pagos.length) return [{ moneda: m.monedas.length ? moneda : 'MXN', cents: m.pagado_cents }];
  return pagos.sort((a, b) => Number(b.moneda === moneda) - Number(a.moneda === moneda));
}
