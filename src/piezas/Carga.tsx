import './carga.css';

/**
 * Carga (Spinner / Skeleton). Propuesta: ninguna pantalla la usa todavía.
 *
 * Tres piezas:
 *   `Carga`               el círculo que gira de la lectura del ticket.
 *   `EsqueletoDeFila`     la silueta de una fila de lista mientras carga.
 *   `EsqueletoDeTarjeta`  la silueta de una tarjeta mientras carga.
 *
 * Los esqueletos salen de las líneas de Inicio y Mesas (inventario 14.8). Hoy
 * esas líneas casi no se ven y D1100 pide que se vean: toman el gris y el
 * pulso del esqueleto del ticket.
 *
 * Todas dicen qué está cargando al lector de pantalla, aunque no se vea.
 */
type PropsDeIndicador = {
  /** Qué está cargando, por ejemplo «Leyendo el ticket». */
  nombre: string;
  tamano?: 'grande' | 'chico';
  /** Muestra el nombre debajo del círculo. */
  conTexto?: boolean;
};

export function Carga({ nombre, tamano = 'grande', conTexto = false }: PropsDeIndicador) {
  return (
    <span className="pz-carga" role="status">
      <span className={`pz-carga__giro pz-carga__giro--${tamano}`} aria-hidden="true" />
      <span className={conTexto ? 'pz-carga__nombre pz-carga__nombre--visible' : 'pz-carga__nombre'}>{nombre}</span>
    </span>
  );
}

type PropsDeEsqueleto = {
  /** Qué está cargando, por ejemplo «Cargando tus mesas». */
  nombre: string;
};

const linea = (ancho: string, alta = false) => (
  <span className={alta ? 'pz-esqueleto__linea pz-esqueleto__linea--alta' : 'pz-esqueleto__linea'} aria-hidden="true" style={{ width: ancho }} />
);

export function EsqueletoDeFila({ nombre, conCirculo = false }: PropsDeEsqueleto & { conCirculo?: boolean }) {
  return (
    <div className="pz-esqueleto pz-esqueleto--fila" role="status" aria-busy="true" aria-label={nombre}>
      {conCirculo && <span className="pz-esqueleto__circulo" aria-hidden="true" />}
      <span className="pz-esqueleto__lineas">
        {linea('55%')}
        {linea('40%')}
      </span>
    </div>
  );
}

export function EsqueletoDeTarjeta({ nombre }: PropsDeEsqueleto) {
  return (
    <div className="pz-esqueleto pz-esqueleto--tarjeta" role="status" aria-busy="true" aria-label={nombre}>
      <span className="pz-esqueleto__lineas">
        {linea('40%')}
        {linea('70%', true)}
        {linea('100%')}
        {linea('55%')}
      </span>
    </div>
  );
}
