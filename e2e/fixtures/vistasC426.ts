import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ColumnasPlan } from '../../src/screens/viajes/ColumnasPlan';
import type { Seleccion, VistaPlan } from '../../src/api/viajesItinerario';
import { ViajesAbiertosVista } from '../../src/screens/viajes/ViajesEnInicio';
import { PuertaLegalView } from '../../src/components/PuertaLegal';
import { PuertaArrobaView } from '../../src/components/PuertaArroba';
import { NotificacionesView } from '../../src/screens/NotificacionesScreen';
import '../../src/styles/global.css';
import '../../src/screens/viajes/crear.css';
import '../../src/screens/viajes/viaje.css';
import '../../src/screens/viajes/itinerario.css';

const nada = () => undefined;
const vista: VistaPlan = {
  id: 'plan', expira_en: '', hojas: ['Plan'], hoja: 0, filas_total: 1, nombre_sugerido: 'Puebla',
  sin_encabezados: false, filas_con_dudas: [], rango: null, sin_fechas: false,
  columnas: [
    { indice: 0, nombre: 'Día', ejemplo: '2026-12-24', tipo_propuesto: 'fecha', confianza: 'alta' },
    { indice: 1, nombre: 'Detalle', ejemplo: 'Museo', tipo_propuesto: 'no_usar', confianza: 'baja' },
  ],
};

function Columnas() {
  const [mapeo, elegir] = useState<Seleccion['mapeo']>({ 0: 'fecha', 1: 'no_usar' });
  return h('div', { className: 'screen' }, h('div', { className: 'scroll vj-scroll iti-scroll' },
    h(ColumnasPlan, { vista, mapeo, repetidas: [], hoja: nada, cambiar: (i, tipo) => elegir({ ...mapeo, [i]: tipo }) })));
}

export function montar(caso: string) {
  const contenedor = document.createElement('div');
  contenedor.className = 'app';
  document.body.replaceChildren(contenedor);
  const raiz = createRoot(contenedor);
  const puerta = { busy: false, error: null, onContinuar: nada, onCerrarSesion: nada };
  if (caso === 'arroba') raiz.render(h(PuertaArrobaView, { ...puerta, valor: '', onCambio: nada }));
  if (caso === 'legal') raiz.render(h(PuertaLegalView, { ...puerta, aceptaMayor: false, aceptaTerminos: false,
    onAceptaMayor: nada, onAceptaTerminos: nada }));
  if (caso === 'correo') raiz.render(h(NotificacionesView, { estado: 'ok', nombreDePila: undefined,
    prefs: { channels: ['email'], notice_version: '1', items: [{ type: 'account_recovery', group: 'seguridad', email: { mode: 'fixed_on' } }] },
    busyType: null, onToggle: nada, onExplicarFijo: nada, onReintentar: nada }));
  if (caso === 'columnas') raiz.render(h(Columnas));
  if (caso === 'saldo') raiz.render(h(ViajesAbiertosVista, { fallo: false, onReintentar: nada, viajes: [{
    id: 'viaje', nombre: 'Puebla', estado: 'esperando_pagos', personas: 3, fecha_desde: null, fecha_hasta: null,
    destino_pais: null, mi_balance_cents: -54200, transferencias_pendientes: 2, consumiste_cents: null, terminado_en: null,
    color: null, has_photo: false, hora_cierre: '23:59', dias_antes_en_inicio: 30, moneda: 'EUR', monedas: [
      { moneda: 'EUR', gasto_del_grupo_cents: 5000, mi_balance_cents: 2300 },
      { moneda: 'MXN', gasto_del_grupo_cents: 120000, mi_balance_cents: -92000 },
    ],
  }] }));
}
