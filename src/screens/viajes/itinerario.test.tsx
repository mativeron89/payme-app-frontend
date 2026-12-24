import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { traducir } from '../../i18n/idioma';
import { EN_ITINERARIO } from '../../i18n/viajes/itinerario';
import { fechaPropuesta } from './EditarActividad';
import { altaConfirmada, FilaItinerario, resumenProximo, Dias } from './Itinerario';
import { corregir, opcionesDeDuda } from './dudasPlan';
import type { Actividad, Duda } from '../../api/viajesItinerario';

const t = (s: string, ...args: unknown[]) => traducir(s, 'es', ...args);
const vuelo: Actividad = { fecha: '2027-01-03', hora: '08:40', tipo: 'transporte', titulo: 'Vuelo', lugar: 'Cancún', notas: null,
  moneda: 'USD', monto_cents: 500, origen: 'excel', fila_origen: 2, link: 'https://reservas.example.com/plan' };
const dudas: Duda[] = [{ fila: 2, columna: 1, motivo: 'fecha_invalida' }, { fila: 3, columna: 1, motivo: 'fecha_heredada', fila_fecha: 2 },
  { fila: 4, columna: 2, motivo: 'hora_o_monto' }, { fila: 5, columna: 4, motivo: 'link_invalido' }];

describe('Itinerario', () => {
  it('ofrece sólo las correcciones de la última vista y de su columna', () => {
    expect(opcionesDeDuda(dudas[0]!)).toEqual(['usar_fecha', 'dejar_fuera']);
    expect(opcionesDeDuda(dudas[2]!)).toEqual(['usar_como', 'sin_valor']);
    expect(opcionesDeDuda(dudas[3]!)).toEqual(['sin_valor', 'dejar_fuera']);
    expect(opcionesDeDuda({ fila: 3, columna: 1, motivo: 'sin_actividad' })).toEqual(['dejar_fuera']);
    expect(corregir(dudas, [], { accion: 'usar_fecha', fecha: vuelo.fecha, fila: 9, columna: 1 })).toEqual([]);
    expect(corregir(dudas, [], { accion: 'usar_como', fila: 5, columna: 4, tipo: 'hora' })).toEqual([]);
    const r = corregir(dudas, [], { accion: 'usar_fecha', fecha: vuelo.fecha, fila: 3, columna: 1 });
    expect(r).toEqual([{ accion: 'usar_fecha', fecha: vuelo.fecha, fila: 2, columna: 1 }]);
    expect(corregir(dudas, r, { accion: 'dejar_fuera', fila: 2 })).toEqual([{ accion: 'dejar_fuera', fila: 2 }]);
  });
  it('oculta la fila sin permiso y con cero actividades', () => {
    for (const resumen of [null, { total: 0 }]) {
      expect(renderToStaticMarkup(<FilaItinerario id="x" resumen={resumen} abrir={() => {}} />)).toBe('');
    }
  });
  it('usa la fecha local, omite la hora ausente y muestra el total tras el último día', () => {
    const proximo = (dia: number, a = vuelo) => resumenProximo([a], new Date(2027, 0, dia, 0, 5), 'es', t);
    expect(proximo(3)).toBe('Hoy 08:40 · Vuelo');
    expect(proximo(2)).toBe('Mañana 08:40 · Vuelo');
    expect(proximo(1)).toBe('3 ene · Vuelo');
    expect(proximo(3, { ...vuelo, hora: null })).toBe('Hoy · Vuelo');
    expect(proximo(4)).toBe('1 actividad');
  });
  it('muestra la fecha, el lugar, la moneda y el dominio con salida protegida', () => {
    const html = renderToStaticMarkup(<Dias items={[vuelo]} />);
    const sinDestino = renderToStaticMarkup(<Dias items={[{ ...vuelo, moneda: null, monto_cents: 1730 }]} />);
    expect(sinDestino).toContain('17.30');
    expect(sinDestino).not.toContain('USD');
    for (const texto of ['Dom 3 ene · Cancún', 'USD', 'reservas.example.com', 'target="_blank"', 'rel="noopener noreferrer"']) expect(html).toContain(texto);
  });
  it('traduce al EN todas las frases de esta pantalla', () => {
    for (const [es, en] of Object.entries(EN_ITINERARIO)) expect(traducir(es, 'en')).toBe(en);
    expect(traducir('Esto encontré', 'en')).toBe('Here’s what I found');
    expect(traducir('Subir Excel', 'en')).toBe('Upload Excel');
  });
});

it('explica el cupo, el vencimiento y el límite sin revelar el error del servidor', async () => {
  const { mensajePlan } = await import('./ImportarPlan');
  const { MockApiError } = await import('../../api/mock/mockApi');
  const mensaje = (status: number, code: string) => mensajePlan(new MockApiError(status, code), t);
  expect(mensaje(403, 'viaje_not_creator')).toEqual(['Sólo quien creó el viaje puede reemplazar el plan.']);
  expect(mensaje(409, 'viaje_closed')).toEqual(['Este viaje ya se cerró.']);
  expect(mensaje(409, 'itinerario_lleno')).toEqual(['Máximo 300 actividades. Quita filas.']);
  expect(mensaje(404, 'importacion_no_encontrada')).toEqual(mensaje(410, 'importacion_vencida'));
  expect(mensaje(400, 'planilla_hoja')).toEqual(mensaje(413, 'planilla_muy_grande'));
  for (const code of ['planilla_ocupado', 'itinerario_muchas_consultas', 'itinerario_cupo']) {
    expect(mensaje(429, code)).toEqual(['Muchos intentos seguidos', 'Prueba de nuevo en unos minutos.']);
  }
});

describe('Correcciones de la planilla', () => {
  const fecha = { accion: 'usar_fecha', fila: 3, columna: 0, fecha: '2026-10-05' } as const;
  const hora = { accion: 'usar_como', fila: 3, columna: 1, tipo: 'hora' } as const;
  const excluir = { accion: 'dejar_fuera', fila: 3 } as const;
  const filas: Duda[] = [
    { fila: 3, columna: 0, motivo: 'fecha_invalida' },
    { fila: 3, columna: 1, motivo: 'hora_o_monto' },
    { fila: 4, columna: 0, motivo: 'fecha_heredada', fila_fecha: 3 },
    { fila: 5, columna: 0, motivo: 'fecha_heredada', fila_fecha: 3 },
  ];
  it('reemplaza la misma celda y conserva la otra columna', () => {
    const nueva = { ...fecha, fecha: '2026-10-06' };
    expect(corregir(filas, [fecha, hora], nueva)).toEqual([hora, nueva]);
    expect(corregir(filas, [hora], { ...hora, tipo: 'monto' })).toEqual([{ ...hora, tipo: 'monto' }]);
  });
  it('excluir una fila quita todas sus resoluciones y no admite otras sobre ella', () => {
    const otra = { ...fecha, fila: 6 };
    const resultado = corregir(filas, [fecha, otra, hora], excluir);
    expect(resultado).toEqual([otra, excluir]);
    expect(corregir(filas, resultado, hora)).toEqual(resultado);
    expect(corregir(filas, resultado, fecha)).toEqual(resultado);
  });
  it('si el origen quedó fuera corrige la primera heredada disponible', () => {
    const heredada = { ...fecha, fila: 5 };
    const excluirCuatro = { ...excluir, fila: 4 };
    expect(corregir(filas, [], heredada)).toEqual([fecha]);
    expect(corregir(filas, [excluir], heredada)).toEqual([excluir, { ...fecha, fila: 4 }]);
    expect(corregir(filas, [excluir, excluirCuatro], heredada)).toEqual([excluir, excluirCuatro, heredada]);
    const todas = [excluir, excluirCuatro, { ...excluir, fila: 5 }];
    expect(corregir(filas, todas, heredada)).toEqual(todas);
  });
});

it('distingue la mañana del historial y el día siguiente del viaje en ambos idiomas', () => {
  expect(traducir('Mañana', 'en')).toBe('Morning');
  expect(traducir('Mañana', 'es')).toBe('Mañana');
  const hoy = new Date(2027, 0, 2, 12);
  expect(resumenProximo([vuelo], hoy, 'en', s => traducir(s, 'en'))).toBe('Tomorrow 8:40 · Vuelo');
  expect(resumenProximo([vuelo], hoy, 'es', t)).toBe('Mañana 08:40 · Vuelo');
});

it('vacía sólo la celda ambigua sin quitar la fila', () => {
  const vaciar = { fila: 4, columna: 2, accion: 'sin_valor' } as const;
  expect(corregir(dudas, [], vaciar)).toEqual([vaciar]);
  expect(corregir(dudas, [], { fila: 4, accion: 'dejar_fuera' })).toEqual([]);
});

it('ignorar una columna conserva exclusiones y correcciones de otras columnas', async () => {
  const { omitirColumna } = await import('./dudasPlan');
  const fecha = { fila: 4, columna: 0, accion: 'usar_fecha', fecha: '2026-10-05' } as const;
  const fuera = { fila: 7, accion: 'dejar_fuera' } as const;
  expect(omitirColumna({ mapeo: { 0: 'fecha', 2: 'notas' }, resoluciones: [
    fecha, { fila: 5, columna: 2, accion: 'sin_valor' }, fuera, { fila: 6, columna: 2, accion: 'usar_como', tipo: 'hora' },
  ] }, 2)).toEqual({ mapeo: { 0: 'fecha', 2: 'no_usar' }, resoluciones: [fecha, fuera] });
});

it('clasifica sólo fallos transitorios tras la subida', async () => {
  const { reintentable } = await import('./ImportarPlan');
  const { HttpError, HttpNetworkError } = await import('../../api/http');
  for (const status of [408, 429, 500, 503, 599]) expect(reintentable(new HttpError(status, null))).toBe(true);
  for (const status of [400, 401, 403, 404, 409, 410, 422, 499, 600]) expect(reintentable(new HttpError(status, null))).toBe(false);
  expect(reintentable(new HttpNetworkError(null))).toBe(true);
  expect(reintentable(new DOMException('', 'AbortError'))).toBe(true);
  expect(reintentable(new DOMException('', 'TimeoutError'))).toBe(true);
  expect(reintentable(new Error('respuesta inválida'))).toBe(false);
});

it('sólo ofrece editar y borrar con permiso explícito en una vista editable', () => {
  const acciones = { editar: () => {}, borrar: () => {}, ocupado: false };
  for (const permiso of [true, false, 1, 'true', null, undefined]) {
    const fila = { ...vuelo, id: 'primera', realizado: false, puedo_editar: permiso };
    const html = renderToStaticMarkup(<Dias items={[fila]} lectura acciones={acciones} />);
    for (const texto of ['Editar', 'Borrar']) {
      expect(html.includes(texto)).toBe(permiso === true);
      expect(renderToStaticMarkup(<Dias items={[fila]} lectura />)).not.toContain(texto);
    }
  }
});

it('omite la ciudad repetida, conserva el sitio diferente y el destino completo de Maps', async () => {
  const { detalleLugar } = await import('./Itinerario');
  const museo = { ...vuelo, lugar: 'Louvre, Lima', titulo: 'Louvre' };
  expect(detalleLugar(museo, 'Lima')).toBeNull();
  expect(detalleLugar({ ...museo, titulo: 'Visita' }, 'Lima')).toBe('Louvre');
  expect(detalleLugar({ ...museo, titulo: 'Visita' }, 'Lyon')).toBe('Louvre, Lima');
  const html = renderToStaticMarkup(<Dias items={[museo]} lectura />);
  expect(html.split('Lima</')).toHaveLength(2);
  expect(html).toContain(encodeURIComponent(museo.lugar));
});

it('dudas de fecha con título o con la fila sola, nunca null', async () => {
  const { DudasPlan } = await import('./ColumnasPlan');
  const html = renderToStaticMarkup(<DudasPlan dudas={[{ ...dudas[0]!, titulo: 'Louvre' }, { ...dudas[1]!, titulo: null }]}
    resolver={() => {}} omitir={() => {}} />);
  expect(html).toContain('Fila 2 · Louvre</strong>');
  expect(html).toContain('Fila 3</strong>');
  expect(html).not.toContain('null');
});

it('reemplazo sólo por el creador con el viaje abierto', async () => {
  const { puedeReemplazar } = await import('./ImportarPlan');
  for (const permiso of [true, false, null, 'true', 1, undefined]) {
    const puedo_cerrar = permiso as boolean;
    expect(puedeReemplazar({ estado: 'abierto', puedo_cerrar })).toBe(permiso === true);
    expect(puedeReemplazar({ estado: 'cerrado', puedo_cerrar })).toBe(false);
  }
});

describe('C413 · actividad siguiente y alta manual', () => {
  const ahora = new Date(2027, 0, 3, 10, 15);
  const desayuno = { ...vuelo, titulo: 'Desayuno', realizado: true };
  const museo = { ...vuelo, titulo: 'Museo', hora: '09:45', realizado: false };
  const tren = { ...vuelo, titulo: 'Tren', fecha: '2027-01-04' };

  it('omite lo realizado y muestra la misma demora que Inicio, sin mover el plan', () => {
    expect(resumenProximo([desayuno, museo, tren], ahora, 'es', t)).toBe('Hoy 10:15 · Museo');
    expect(museo.hora).toBe('09:45');
    expect(resumenProximo([desayuno, { ...museo, hora: '06:00' }], ahora, 'es', t)).toBe('Hoy 06:00 · Museo');
    expect(resumenProximo([desayuno, { ...museo, hora: null }], ahora, 'es', t)).toBe('Hoy · Museo');
    expect(resumenProximo([desayuno, tren], ahora, 'es', t)).toBe('Mañana 08:40 · Tren');
    expect(resumenProximo([desayuno], ahora, 'es', t)).toBe('1 actividad');
  });

  it('propone hoy dentro del rango inclusivo o sin fechas, y el inicio fuera del rango', () => {
    const inicio = '2027-01-03', fin = '2027-01-05';
    for (const hoy of [inicio, '2027-01-04', fin]) expect(fechaPropuesta(hoy, inicio, fin)).toBe(hoy);
    for (const hoy of ['2027-01-02', '2027-01-06']) expect(fechaPropuesta(hoy, inicio, fin)).toBe(inicio);
    expect(fechaPropuesta(fin, null, null)).toBe(fin);
    expect(fechaPropuesta(fin, null, inicio)).toBe(fin);
    expect(fechaPropuesta(fin, undefined, inicio)).toBe(fin);
    expect(fechaPropuesta(inicio, fin, null)).toBe(fin);
  });

  it('exige un id nuevo, alta manual y coincidencia de cada campo enviado', () => {
    const campos = { fecha: vuelo.fecha, hora: null, titulo: 'Museo', lugar: 'Centro', notas: null };
    const previo = { ...vuelo, ...campos, id: 'a', realizado: false, puedo_editar: true,
      origen: 'manual' as const, tipo: 'actividad' as const, link: null, fila_origen: null, monto_cents: null, moneda: null };
    const nuevo = { ...previo, id: 'b' };
    expect(altaConfirmada([previo], [previo], campos)).toBe(false);
    expect(altaConfirmada([previo], [previo, nuevo], campos)).toBe(true);
    for (const cambio of [{ fecha: tren.fecha }, { hora: '12:00' }, { titulo: 'Jardín' }, { lugar: null },
      { notas: 'Otra' }, { origen: 'excel' as const }, { tipo: 'otro' as const }]) {
      expect(altaConfirmada([previo], [previo, { ...nuevo, ...cambio }], campos)).toBe(false);
    }
  });
});

it.each([['transporte', 'Transporte'], ['alojamiento', 'Alojamiento'], ['actividad', 'Actividad']] as const)(
  'D1279 · %s sin detalles conserva el nombre del ícono sin reservar una segunda línea',
  (tipo, nombre) => {
    const item = { ...vuelo, tipo, lugar: null, link: null, monto_cents: null, moneda: null };
    const html = renderToStaticMarkup(<Dias items={[item]} />);
    expect(html).toContain(`role="img" aria-label="${nombre}"`);
    expect(html).toContain('Vuelo');
    expect(html).not.toContain('vjc-arroba');
  },
);
