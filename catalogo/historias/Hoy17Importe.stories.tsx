import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/17 · Importe' };

const cuenta = (texto: string) => <p className="caption" style={{ marginTop: 8 }}>{texto}</p>;

export const Hoy = () => (
  <Familia titulo="17 · Importe" nota="Hoy hay 20 formatos según el inventario: el mismo dato con distinto tamaño, grosor y color. Aquí se muestran 15, los mismos de la lámina y con su número; los demás están en la tabla del inventario. Al lado de cada uno, cuántas veces aparece según el inventario.">
    <Muestra n={1} nombre="40 · extra negro" donde="Más · Mis estadísticas" decision="D449" fondo="var(--surface)">
      <div className="est-total">$2,695</div>
      {cuenta('40 / 800 · 11 veces')}
    </Muestra>

    <Muestra n={2} nombre="40 · rojo" donde="Viaje · tu balance" decision="D245 (color)" fondo="var(--surface)">
      <p className="vjv-monto vjv-monto-deuda"><span>−$542</span></p>
      <p className="vjv-monto vjv-monto-a-favor"><span>$318</span></p>
      {cuenta('40 / 800 en rojo · 2 veces. En verde cuando te deben.')}
    </Muestra>

    <Muestra n={3} nombre="32 · extra negro" donde="Crear mesa · Total de los consumos" decision="Sin decisión encontrada. Está hecho como título, no como importe" fondo="var(--bg)">
      <div className="card ticket-total-card">
        <div className="ticket-total-fila">
          <dl className="ticket-total-consumos">
            <dt>Total de los consumos</dt>
            <dd className="ticket-title-amount">$840</dd>
          </dl>
        </div>
      </div>
      {cuenta('32 / 800 · no está entre los 20 del inventario')}
    </Muestra>

    <Muestra n={4} nombre="28 · extra negro" donde="Mesa · Mi parte" decision="D845 (que sea grande)" fondo="var(--surface)">
      <div className="mi-parte">
        <span className="mi-parte-lbl">Mi parte<span className="mi-parte-platos"> · 1 plato</span></span>
        <span className="mi-parte-amt">$183.39</span>
      </div>
      {cuenta('28 / 800 · 24 veces')}
    </Muestra>

    <Muestra n={5} nombre="26 · rojo y verde" donde="Inicio · el viaje" decision="D245, D275, D291" fondo="var(--surface)">
      <div><span className="viaje-burbuja-monto viaje-burbuja-monto--deuda">−$542</span></div>
      <div><span className="viaje-burbuja-monto viaje-burbuja-monto--a-favor">$318</span></div>
      {cuenta('26 / 600 · 12 veces en rojo y 12 en verde')}
    </Muestra>

    <Muestra n={6} nombre="24 · extra negro" donde="Más · Evolución" decision="Sin decisión encontrada" fondo="var(--surface)">
      <section className="est-panel evo-panel" aria-label="Cuánto consumiste por mes">
        <dl className="evo-celdas">
          <div><dt>Total</dt><dd>$5,445</dd></div>
          <div><dt>Promedio por mes</dt><dd>$908</dd></div>
        </dl>
      </section>
      {cuenta('24 / 800 · 8 veces')}
    </Muestra>

    <Muestra n={7} nombre="20 · extra negro" donde="Más · Mis estadísticas" decision="Sin decisión encontrada" fondo="var(--surface)">
      <dl className="est-resumen-datos">
        <div><dt>Visitas</dt><dd>7</dd></div>
        <div><dt>Promedio por visita</dt><dd className="importe">$385</dd></div>
      </dl>
      {cuenta('20 / 800 · 6 veces')}
    </Muestra>

    <Muestra n={8} nombre="18 · extra negro" donde="Mesas · una mesa cerrada" decision="D1062 (la lista); del tamaño, sin decisión encontrada" fondo="var(--surface)">
      <span className="fila-ticket-monto-col">
        <span className="fila-ticket-monto">$240</span>
      </span>
      {cuenta('18 / 800 · 23 veces')}
    </Muestra>

    <Muestra n={9} nombre="17 · extra negro" donde="Viaje esperando pagos · un pago" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="vjv-tr-monto">$750</div>
      {cuenta('17 / 800 · de 1 a 4 veces')}
    </Muestra>

    <Muestra n={10} nombre="16 · extra negro" donde="Viaje · lista de gastos; Mis estadísticas" decision="Sin decisión encontrada" fondo="var(--surface)">
      <span className="vjl-gasto-monto">$2,200</span>
      {cuenta('16 / 800 · 46 veces')}
    </Muestra>

    <Muestra n={11} nombre="16 · negro" donde="Platos y tickets: el más usado" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="tk-list">
        <div className="tk-row ">
          <span className="tk-qty">1</span>
          <span className="tk-name "><span>Tagliatelle Bolognese</span></span>
          <span className="tk-price">$195</span>
        </div>
      </div>
      {cuenta('16 / 700 · 153 veces')}
    </Muestra>

    <Muestra n={12} nombre="16 · gris" donde="Mesa · Tu mesa, lo elegido" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="mi-meta">
        <span className="mi-meta-amt">Elegido <span className="consumo-importe">$195</span> de <span className="consumo-importe">$840</span></span>
      </div>
      {cuenta('16 / 400 gris · 35 veces')}
    </Muestra>

    <Muestra n={13} nombre="14 · extra negro" donde="Más · Evolución, sobre cada barra" decision="Sin decisión encontrada" fondo="var(--surface)">
      <span className="evo-barra-monto">$300</span>{' '}
      <span className="evo-barra-monto">$450</span>{' '}
      <span className="evo-barra-monto">$0</span>
      {cuenta('14 / 800 · 6 veces')}
    </Muestra>

    <Muestra n={14} nombre="13 · otra letra" donde="Mesa cerrada" decision="Sin decisión encontrada. D1023 pide Plus Jakarta Sans en los importes y este no la usa">
      <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text)' }}>No se puede mostrar suelto: no se ubicó en el código la pieza exacta de la captura de la mesa cerrada (13 / 600, con la letra del texto).</p>
    </Muestra>

    <Muestra n={15} nombre="Adentro de un cartel amarillo" donde="Viajes · lista de viajes abiertos" decision="D245" fondo="var(--surface)">
      <span className="vjl-chip vjl-chip--debes">Debes $542</span>
      {cuenta('Es la etiqueta amarilla de la familia 12, con el importe adentro')}
    </Muestra>
  </Familia>
);
