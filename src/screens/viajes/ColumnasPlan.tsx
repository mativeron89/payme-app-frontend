import { useRef } from 'react';
import { TIPOS, type Duda, type Resolucion, type Seleccion, type Tipo, type VistaPlan } from '../../api/viajesItinerario';
import { useIdioma } from '../../i18n/idioma';
import { explicar, opcionesDeDuda } from './dudasPlan';

export function ColumnasPlan({ vista, mapeo, repetidas, cambiar, hoja }: {
  vista: VistaPlan; mapeo: Seleccion['mapeo']; repetidas: number[];
  cambiar: (i: number, tipo: Tipo) => void; hoja: (i: number) => void;
}) {
  const { t } = useIdioma();
  const rotulos: Record<Tipo, string> = { fecha: t('Fecha'), hora: t('Hora'), lugar: t('Ciudad o lugar'), alojamiento: t('Alojamiento'),
    actividad: t('Actividad'), transporte: t('Transporte'), link: t('Link'), notas: t('Notas'), monto: t('Monto'), no_usar: t('No usar') };
  const sin = !Object.values(mapeo).includes('fecha');
  const candidata = vista.columnas.find(c => mapeo[c.indice] === 'no_usar');
  const reenfocar = useRef<number | null>(null);
  return <>
    {vista.hojas.length > 1 && <label className="vj-card vjc-etiqueta">{t('Hoja')}
      <select className="vjcfg-anticipacion" value={vista.hoja ?? 0} onChange={e => hoja(Number(e.target.value))}>
        {vista.hojas.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>}
    {sin && <div className="state-warn" role="alert">
      <strong>{t('No encontré fechas')}</strong><p>{t('Elige la columna de la fecha.')}</p>
    </div>}
    {(vista.sin_fechas ? [false, true] : [true, false]).map(usar => {
      const grupo = vista.columnas.filter(c => (mapeo[c.indice] !== 'no_usar') === usar);
      return <section className="vj-card" key={String(usar)}>
        <h2 className="vjc-etiqueta">{usar ? t('Se usa · {0}', grupo.length) : t('No se usa · {0}', grupo.length)}</h2>
        {grupo.map(c => {
          const nombre = c.nombre || c.letra || String.fromCharCode(65 + c.indice % 26);
          const error = repetidas.includes(c.indice);
          return <div key={c.indice}>
            <label className="vjc-fila iti-columna">
              <span className="vjc-quien">
                <span className="vjc-nombre">{nombre}</span>
                <span className="vjc-arroba">{t('Ej.: {0}', c.ejemplo)}</span>
              </span>
              <select aria-label={t('Qué es «{0}»', nombre)} className={'vjcfg-anticipacion' + (sin && c === candidata ? ' iti-candidata' : '')}
                aria-invalid={error || undefined} value={mapeo[c.indice]} ref={el => {
                  if (el && reenfocar.current === c.indice) {
                    reenfocar.current = null;
                    el.focus();
                  }
                }}
                onChange={e => {
                  const tipo = e.target.value as Tipo;
                  // Cambiar de sección remonta el select. Sólo devolver el foco a quien lo tenía.
                  if ((tipo !== 'no_usar') !== usar && document.activeElement === e.currentTarget) reenfocar.current = c.indice;
                  cambiar(c.indice, tipo);
                }}>
                {TIPOS.map(tipo => <option value={tipo} key={tipo}>{rotulos[tipo]}</option>)}
              </select>
            </label>
            {error && <p className="vjc-error" role="alert">{t('Elige un solo tipo por columna de fecha, hora, lugar, link o monto.')}</p>}
          </div>;
        })}
      </section>;
    })}
  </>;
}

const tipos = ['hora', 'monto'] as const;

export function DudasPlan({
  dudas, resolver, omitir, fechaRechazada,
}: {
  fechaRechazada?: Pick<Duda, 'fila' | 'columna'>;
  dudas: Duda[]; resolver: (r: Resolucion) => void; omitir: (columna: number) => void }) {
  const { t } = useIdioma();
  const n = new Set(dudas.map(d => d.fila)).size;
  if (!n) return null;
  return <>
    <div role="alert" className="state-warn">
      <strong>{n === 1 ? t('1 fila con dudas') : t('{0} filas con dudas', n)}</strong>
    </div>
    <section className="vj-card">
      <h2 className="vjc-etiqueta">{t('Con dudas')}</h2>
      {dudas.map(d => {
        const { fila, columna } = d;
        const etiqueta = t('Fila {0}', fila) + (d.titulo == null ? '' : ' · ' + d.titulo);
        const opciones = opcionesDeDuda(d);
        const invalida = fechaRechazada?.fila === fila && fechaRechazada.columna === columna;
        const mostrarValor = d.valor && d.motivo !== 'fecha_invalida' && d.motivo !== 'hora_o_monto';
        return <div key={[fila, columna, d.motivo].join('-')} className="iti-duda" role="group" aria-label={etiqueta}>
          <strong>{etiqueta}</strong>
          <p>{mostrarValor && <bdi>{d.valor} · </bdi>}{explicar(d, t)}</p>
          <div className="iti-acciones">
            {opciones.includes('usar_fecha') && <input type="date" min="1900-01-01" className="input vjc-input" aria-label={t('Fecha de la fila {0}', fila)}
              aria-invalid={invalida || undefined} aria-describedby={invalida ? 'iti-error-correccion' : undefined}
              onChange={e => {
                const fecha = e.target.value;
                if (fecha && Number(fecha.split('-')[0]) >= 1000) resolver({ fila, columna, accion: 'usar_fecha', fecha });
              }} />}
            {opciones.includes('usar_como') && <>{tipos.map(tipo =>
              <button type="button" className="btn btn-ghost" key={tipo} onClick={() => resolver({ fila, columna, accion: 'usar_como', tipo })}>
                {tipo === 'hora' ? t('Es hora') : t('Es monto')}
              </button>)}</>}
            {opciones.includes('sin_valor') && <button type="button" className="btn btn-ghost"
              onClick={() => resolver({ fila, columna, accion: 'sin_valor' })}>{t('Dejar vacío')}</button>}
            {d.motivo === 'hora_o_monto' && <button type="button" className="btn btn-ghost"
              aria-describedby={`omitir-${fila}-${columna}`} onClick={() => omitir(columna)}>{t('No usar')}</button>}
            {opciones.includes('dejar_fuera') && <button type="button" className="btn btn-ghost"
              onClick={() => resolver({ fila, accion: 'dejar_fuera' })}>{t('No usar')}</button>}
          </div>
          {d.motivo === 'hora_o_monto' && <p id={`omitir-${fila}-${columna}`}>{t('No se usa esta columna en todo el plan.')}</p>}
        </div>;
      })}
    </section>
  </>;
}
