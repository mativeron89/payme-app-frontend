import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { monedasAdmitidas, paises } from '../../api/viajes';
import { ManijaDeLaHoja } from '../../components/ManijaDeLaHoja';
import { useHojaModal } from '../../components/useHojaModal';
import { useIdioma } from '../../i18n/idioma';
import './monedas.css';

export interface Destino {
  destino_pais: string | null;
  moneda: string;
}

export const sinDestino: Destino = { destino_pais: null, moneda: 'MXN' };
const frecuentes = ['FR', 'ES', 'IT', 'US', 'JP', 'GB'];

export function elegirPais(actual: Destino, pais: string | null, manual: boolean): Destino {
  return { destino_pais: pais, moneda: pais && !manual ? paises[pais]! : actual.moneda };
}

function nombre(codigo: string, idioma: string, type: 'region' | 'currency') {
  const texto = new Intl.DisplayNames(idioma, { type }).of(codigo) ?? codigo;
  return texto.charAt(0).toLocaleUpperCase(idioma) + texto.slice(1);
}

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

function HojaDeOpciones({ pais, actual, delViaje, elegir, cerrar }: {
  pais: boolean;
  actual: string | null;
  delViaje?: string;
  elegir: (codigo: string) => void;
  cerrar: () => void;
}) {
  const { t, idioma } = useIdioma();
  const hoja = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  useHojaModal(hoja, campo, cerrar);
  const [texto, setTexto] = useState('');
  const consulta = normalizar(texto);
  const titulo = pais ? t('Elige el país') : t('Elige la moneda');
  const buscar = pais ? t('Busca un país') : t('Busca una moneda');
  const opciones = useMemo(() => {
    const nombres = new Intl.DisplayNames(idioma, { type: pais ? 'region' : 'currency' });
    const orden = new Intl.Collator(idioma);
    return (pais ? Object.keys(paises) : monedasAdmitidas).map(codigo => {
      const valor = nombres.of(codigo) ?? codigo;
      return { codigo, valor: valor.charAt(0).toLocaleUpperCase(idioma) + valor.slice(1) };
    }).sort((a, b) => orden.compare(a.valor, b.valor));
  }, [idioma, pais]);
  const resultados = opciones.filter(o => normalizar(o.valor + ' ' + o.codigo).includes(consulta));
  const fila = ({ codigo, valor }: typeof opciones[number]) => (
    <button type="button" className="vjm-opcion" key={codigo} aria-pressed={actual === codigo}
      onClick={() => elegir(codigo)}>
      <span>{valor}{codigo === delViaje && <small>{t('Del viaje')}</small>}</span>
      <strong>{pais ? paises[codigo] : codigo}{actual === codigo ? ' ✓' : ''}</strong>
    </button>
  );
  const principal = opciones.find(o => o.codigo === delViaje);
  return createPortal(
    <div className="sheet-overlay" onClick={cerrar}>
      <div className="sheet vjm-hoja" ref={hoja} role="dialog" aria-modal="true" aria-label={titulo}
        onClick={e => e.stopPropagation()}>
        <ManijaDeLaHoja />
        <div className="sheet-head">
          <span className="sheet-title">{titulo}</span>
          <button type="button" className="sheet-close" aria-label={t('Cerrar')} onClick={cerrar}>✕</button>
        </div>
        <input ref={campo} type="search" className="vjc-input" placeholder={buscar} aria-label={buscar}
          value={texto} onChange={e => setTexto(e.target.value)} />
        <div className="vjm-opciones">
          {pais && !consulta && <>
            {actual && <button className="vjm-opcion" type="button" onClick={() => elegir('')}>{t('Quitar destino')}</button>}
            <h3>{t('Más usados')}</h3>
            <div className="vjm-atajos">
              {frecuentes.map(codigo => <button key={codigo} type="button" onClick={() => elegir(codigo)}>
                {nombre(codigo, idioma, 'region')}
              </button>)}
            </div>
          </>}
          {!consulta && principal && fila(principal)}
          {!resultados.length && <p role="status">{pais ? t('No encontramos ese país.') : t('No encontramos esa moneda.')}</p>}
          {(resultados.length ? resultados : opciones).filter(o => consulta || o !== principal).map(fila)}
        </div>
      </div>
    </div>, document.body,
  );
}

export function DestinoYMoneda({ valor, cambiar, guardando }: {
  valor: Destino;
  cambiar: (v: Destino) => void;
  guardando: boolean;
}) {
  const { idioma, t } = useIdioma();
  const [hoja, setHoja] = useState<'pais' | 'moneda' | null>(null);
  const [manual, setManual] = useState(() => valor.destino_pais
    ? paises[valor.destino_pais] !== valor.moneda : valor.moneda !== 'MXN');
  const [aviso, setAviso] = useState(false);
  return <>
    <button type="button" className="vjm-opcion" aria-haspopup="dialog" disabled={guardando} onClick={() => setHoja('pais')}>
      <span>{t('¿A dónde van?')}</span>
      <strong>{valor.destino_pais ? nombre(valor.destino_pais, idioma, 'region') : t('Elige un país')} ›</strong>
    </button>
    <button type="button" className="vjm-opcion" aria-haspopup="dialog" disabled={guardando} onClick={() => setHoja('moneda')}>
      <span>{t('Moneda del viaje')}</span><strong>{nombre(valor.moneda, idioma, 'currency')} · {valor.moneda} ›</strong>
    </button>
    {aviso && <p className="vjc-nota" role="status">{t('La moneda no cambió porque la elegiste tú.')}</p>}
    {hoja && <HojaDeOpciones pais={hoja === 'pais'} actual={hoja === 'pais' ? valor.destino_pais : valor.moneda}
      cerrar={() => setHoja(null)} elegir={codigo => {
        if (hoja === 'pais') {
          cambiar(elegirPais(valor, codigo || null, manual));
          setAviso(manual && !!codigo && paises[codigo] !== valor.moneda);
        } else {
          cambiar({ ...valor, moneda: codigo });
          setManual(true);
          setAviso(false);
        }
        setHoja(null);
      }} />}
  </>;
}

export function SelectorDeMoneda({ moneda, delViaje, inicial = delViaje, enviando, cambiar }: {
  moneda: string;
  delViaje: string;
  inicial?: string;
  enviando: boolean;
  cambiar: (codigo: string) => void;
}) {
  const { idioma, t } = useIdioma();
  const [abierta, setAbierta] = useState(false);
  return <>
    <button type="button" className="vjm-opcion vjm-moneda" id="moneda-gasto" aria-haspopup="dialog"
      disabled={enviando} onClick={() => setAbierta(true)}>
      <span>{t('Moneda')}</span><strong>{moneda} · {nombre(moneda, idioma, 'currency')} ›</strong>
    </button>
    {moneda !== inicial && <p className="vjc-nota" role="status">{t('Cambiaste la moneda de este gasto. El número no se convierte.')}</p>}
    {abierta && <HojaDeOpciones pais={false} actual={moneda} delViaje={delViaje}
      cerrar={() => setAbierta(false)} elegir={codigo => { cambiar(codigo); setAbierta(false); }} />}
  </>;
}
