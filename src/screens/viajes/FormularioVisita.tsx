import { Icon } from '../../components/Icon';
import { useIdioma } from '../../i18n/idioma';
import { modos, momentos, temas, type Busqueda } from '../../api/viajesQueVisitar';

import type { T } from './viajesView';

export type EstadoPosicion = 'pidiendo' | 'lista' | 'negada' | 'sin-senal' | 'rechazada' | null;

export const etiquetasVisita = (t: T) => ({
  manana: t('Mañana'), tarde: t('Tarde'), todo_el_dia: t('Todo el día'),
  a_pie: t('A pie'), transporte: t('Transporte público'), auto: t('Auto'),
  comida: t('Gastronomía'), museos: t('Museos'), naturaleza: t('Naturaleza'), playa: t('Playa'),
  historia: t('Historia'), compras: t('Compras'), vida_nocturna: t('Vida nocturna'), para_ninos: t('Para niños'),
});

function Chip({ texto, marcado, elegir }: { texto: string; marcado: boolean; elegir: () => void }) {
  return <button type="button" className="visita-chip" aria-pressed={marcado} onClick={elegir}>
    {marcado && <Icon name="check" size={16} />}<span>{texto}</span>
  </button>;
}

function Ubicacion({ estado, cerca, marcar, probar }: {
  estado: EstadoPosicion; cerca: boolean; marcar: () => void; probar: () => void;
}) {
  const { t } = useIdioma();
  if (!estado) return null;
  return <div className="visita-ubicacion" aria-live="polite">
    {estado === 'pidiendo' && <p>{t('Buscando dónde estás…')}</p>}
    {estado === 'lista' && <>
      <Chip texto={t('Cerca de donde estoy')} marcado={cerca} elegir={marcar} />
      {!cerca && <p>{t('Armo el recorrido con la ciudad.')}</p>}
    </>}
    {(estado === 'pidiendo' || estado === 'lista') && <p>{t('Uso tu ubicación sólo para armar este recorrido. PayMe no la guarda.')}</p>}
    {estado === 'rechazada' && <p>{t('No pude usar tu ubicación. Escribe la ciudad.')}</p>}
    {estado === 'negada' && <p>{t('No tengo tu ubicación. Escribe la ciudad.')} {t('Para usarla, permite la ubicación en tu navegador.')}</p>}
    {estado === 'sin-senal' && <>
      <p>{t('No pude saber dónde estás. Escribe la ciudad.')}</p>
      <button className="btn btn-ghost btn-tactil" onClick={probar}>{t('Probar de nuevo')}</button>
    </>}
  </div>;
}

export function FormularioVisita({ datos, editar, pais, estado, cerca, marcar, probar }: {
  datos: Busqueda; editar: (campos: Partial<Busqueda>) => void; pais: string;
  estado: EstadoPosicion; cerca: boolean; marcar: () => void; probar: () => void;
}) {
  const { t } = useIdioma();
  const { intereses } = datos;
  const etiquetas = etiquetasVisita(t);
  return <>
    <section className="vj-card">
      {estado === 'lista' && cerca ? <h2 className="vjc-etiqueta">{t('¿Dónde?')}</h2> : <>
        <label className="vjc-etiqueta" htmlFor="visita-ciudad">{t('¿Dónde?')}</label>
        <input id="visita-ciudad" className="input vjc-input" autoComplete="off" aria-describedby="visita-ayuda"
          placeholder={t('Ciudad o zona')} value={datos.ciudad}
          onChange={e => editar({ ciudad: Array.from(e.target.value).slice(0, 80).join('') })} />
        <p id="visita-ayuda" className="visita-nota">{pais && t('Viaje a {0}', pais) + '. '}
          {t('Una ciudad o un barrio. No escribas direcciones ni datos personales.')}</p>
      </>}
      <Ubicacion estado={estado} cerca={cerca} marcar={marcar} probar={probar} />
    </section>
    <section className="vj-card" aria-labelledby="visita-cuando">
      <h2 className="vjc-etiqueta" id="visita-cuando">{t('¿Cuándo?')}</h2>
      <div className="visita-chips">{momentos.map(momento => <Chip key={momento} texto={etiquetas[momento]}
        marcado={datos.momento === momento} elegir={() => editar({ momento })} />)}</div>
    </section>
    <section className="vj-card" aria-labelledby="visita-como">
      <h2 className="vjc-etiqueta" id="visita-como">{t('¿Cómo te mueves?')}</h2>
      <div className="visita-chips visita-modos">{modos.map(como => <Chip key={como} texto={etiquetas[como]}
        marcado={datos.como === como} elegir={() => editar({ como })} />)}</div>
    </section>
    <section className="vj-card" aria-labelledby="visita-temas">
      <h2 className="vjc-etiqueta" id="visita-temas">{t('Qué te interesa')}</h2>
      <div className="visita-chips visita-temas">{temas.map(tema => <Chip key={tema} texto={etiquetas[tema]}
        marcado={intereses.includes(tema)} elegir={() => editar({ intereses: intereses.includes(tema)
          ? intereses.filter(x => x !== tema) : [...intereses, tema] })} />)}</div>
      <p className="visita-nota">{t('Si no eliges nada, te muestro lo más conocido.')}</p>
    </section>
  </>;
}
