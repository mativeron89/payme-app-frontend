import { TextoLegal } from '../components/TextoLegal';
import { useCallback, useEffect, useState } from 'react';
import { leerTextoLegal } from '../api/publicLegal';
import type { EstadoAviso } from './PrivacyNoticePage';

// Se publica el par completo o un fallo explícito. El idioma del título
// viaja en el fragmento del enlace, sin sesión ni almacenamiento.
type Texto = Extract<EstadoAviso, { fase: 'ok' }>['aviso'];
export type EstadoDocumentos =
  | { fase: 'cargando' }
  | { fase: 'no-verificable'; faltaAviso?: boolean }
  | { fase: 'ok'; terminos: Texto; aviso: Texto };

export const tituloTerminos = (ingles: boolean) => ingles ? 'Terms and conditions' : 'Términos y condiciones';

function Documento({ titulo, texto }: { titulo: string; texto: Texto }) {
  return (
    <section lang="es">
      <h2 className="pub-h2">{titulo}</h2>
      <p className="pub-meta">Versión {texto.version} · vigente desde {texto.effective_from.slice(0, 10)}</p>
      <div className="pub-cuerpo"><TextoLegal texto={texto.body} /></div>
    </section>
  );
}

export function TerminosUsoView(
  { estado, onReintentar, ingles = false }: {
    readonly estado: EstadoDocumentos;
    readonly ingles?: boolean;
    readonly onReintentar: () => void;
  },
): JSX.Element {
  return (
    <section className="pub-doc" aria-labelledby="pub-titulo">
      <h1 id="pub-titulo" className="pub-h1" lang={ingles ? 'en' : 'es'}>{tituloTerminos(ingles)}</h1>
      <div className="pub-estado" aria-live="polite">
        {estado.fase === 'cargando' && (
          <p className="pub-nota">Cargando los Términos vigentes…</p>
        )}
        {estado.fase === 'no-verificable' && (
          <div className="pub-aviso pub-aviso-alerta">
            <p className="pub-nota">
              {estado.faltaAviso ? 'No pudimos leer el aviso vigente en este momento.'
                : 'No pudimos leer los Términos vigentes en este momento.'}{' '}No mostramos
              una copia guardada para no publicar un texto que puede estar vencido.
            </p>
            <button type="button" className="pub-boton" onClick={onReintentar}>
              Reintentar
            </button>
          </div>
        )}
      </div>
      {estado.fase === 'ok' && (
        <>
          <Documento titulo="Términos de uso" texto={estado.terminos} />
          <Documento titulo="Aviso de Privacidad Integral" texto={estado.aviso} />
        </>
      )}
    </section>
  );
}

export function TerminosUsoPage({ ingles }: { ingles: boolean }): JSX.Element {
  const [estado, setEstado] = useState<EstadoDocumentos>({ fase: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setEstado({ fase: 'cargando' });
    void Promise.all([leerTextoLegal('terminos_uso'), leerTextoLegal('aviso_privacidad')])
      .then(([terminos, aviso]) => {
        if (!vivo) return;
        setEstado(terminos.estado === 'ok' && aviso.estado === 'ok'
          ? { fase: 'ok', terminos: terminos.aviso, aviso: aviso.aviso }
          : { fase: 'no-verificable', faltaAviso: terminos.estado === 'ok' });
      });
    return () => { vivo = false; };
  }, [intento]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  return <TerminosUsoView ingles={ingles} estado={estado} onReintentar={reintentar} />;
}
