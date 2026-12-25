import { FichasDeIniciales } from '../../src/components/FichasDeIniciales';
import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/12 · Etiqueta' };

const igual = (s: string) => s;
const filaDeViaje = (nombre: string, meta: string, chip: string, clase: string) => (
  <ul className="vjl-lista">
    <li>
      <button type="button" className="vj-card vjl-fila">
        <span className="vjl-ico" aria-hidden="true"><Icon name="briefcase" size={20} /></span>
        <span className="vjl-cuerpo">
          <span className="vjl-nombre">{nombre}</span>
          <span className="vjl-meta">{meta}</span>
          <span className={'vjl-chip ' + clase}>{chip}</span>
        </span>
        <span className="vjl-chevron" aria-hidden="true"><Icon name="chevron-down" size={18} /></span>
      </button>
    </li>
  </ul>
);

export const Hoy = () => (
  <Familia titulo="12 · Etiqueta" nota="13 formatos hoy. Cartelitos que dicen un estado o un número: celeste, turquesa, verde, amarillo, gris, rojo y azul.">
    <Muestra n={1} nombre="Celeste" donde="Inicio · Tu mesa abierta" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="home-mesas">
        <button type="button" className="mesa-card">
          <div className="mesa-top">
            <span className="mesa-kicker">Tu mesa abierta</span>
            <span className="badge badge-teal">Abierta</span>
          </div>
          <div className="mesa-name">Tacos El Güero</div>
          <div className="mesa-meta">4 personas</div>
        </button>
      </div>
    </Muestra>

    <Muestra n={2} nombre="Celeste, otro tono" donde="Viajes · lista de viajes abiertos" decision="D291" fondo="var(--bg)">
      {filaDeViaje('Oaxaca', '19 – 21 sep · 3 personas', 'Esperando pagos · faltan 2', 'vjl-chip--esperando')}
    </Muestra>

    <Muestra n={3} nombre="Amarillo" donde="Viajes · lista de viajes abiertos" decision="D245 (deuda con color)" fondo="var(--bg)">
      {filaDeViaje('Cancún 2026', '8 – 11 oct · 4 personas', 'Debes $542', 'vjl-chip--debes')}
    </Muestra>

    <Muestra n={4} nombre="Amarillo de atraso" donde="Inicio · Plan de hoy" decision="D1240 (que se vea el atraso)" fondo="var(--bg)">
      <section className="plan-hoy" aria-label="Plan de hoy">
        <h3>Plan de hoy<span>+150 min</span></h3>
        <label>
          <input type="checkbox" />
          <span><time dateTime="13:30">13:30</time></span>
          <span>Museo de la ciudad</span>
        </label>
      </section>
    </Muestra>

    <Muestra n={5} nombre="Verde" donde="Viaje · Itinerario, el día de hoy · Viaje · pago recibido" decision="Sin decisión encontrada" fondo="var(--bg)">
      <section className="vj-card iti-dia" aria-label="jue 8 oct · Cancún">
        <h2 className="vjc-etiqueta"><time dateTime="2026-10-08">jue 8 oct · Cancún</time>
          <span className="vjv-chip vjv-chip-ok">Hoy</span>
        </h2>
      </section>
      <div className="vj-card" style={{ marginTop: 8 }}>
        <span className="vjv-chip vjv-chip-ok">
          <Icon name="check" size={14} />
          Pagado
        </span>
      </div>
    </Muestra>

    <Muestra n={6} nombre="Con tilde y con reloj" donde="Viaje · Ticket, Quién ya eligió" decision="D1037, D1038" fondo="var(--bg)">
      <section className="vj-card" aria-labelledby="hoy12-quien">
        <h2 id="hoy12-quien" className="vjt-rotulo vjt-rotulo--arriba">Quién ya eligió</h2>
        <ul className="vjt-chips vjt-chips--eleccion">
          {['Tú', 'Luis', 'Sofía'].map((nombre) => (
            <li key={nombre} className="vjt-eligio"><Icon name="check" size={13} />{nombre}</li>
          ))}
          <li className="vjt-eligio vjt-eligio--falta"><Icon name="clock" size={13} />Diego · falta elegir</li>
        </ul>
      </section>
    </Muestra>

    <Muestra n={7} nombre="Gris" donde="Viajes · Crear viaje, Fechas" decision="Sin decisión encontrada" fondo="var(--bg)">
      <section className="vj-card">
        <div className="vjc-etiqueta-fila">
          <h2 className="vjc-etiqueta">Fechas</h2>
          <span className="vjc-opcional">Opcional</span>
        </div>
      </section>
    </Muestra>

    <Muestra n={8} nombre="Gris muy pálido" donde="Viaje esperando pagos · estado de un pago" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="vj-card">
        <span className="vjv-chip">Pendiente</span>
      </div>
    </Muestra>

    <Muestra n={9} nombre="Fichas redondas" donde="Mesa · Tu mesa, quiénes ya eligieron y por plato" decision="D1056" fondo="var(--surface)">
      <FichasDeIniciales
        visibles={[{ ordinal: 0, initials: 'AN', mine: true, selection_status: 'sin_seleccion' }]}
        faltan={3}
        resto={0}
        t={igual}
      />
      <div style={{ height: 12 }} />
      <FichasDeIniciales
        visibles={[
          { ordinal: 0, initials: 'AN', mine: true },
          { ordinal: 1, initials: 'LP', mine: false },
          { ordinal: 2, initials: 'JR', mine: false },
        ]}
        resto={2}
        t={igual}
      />
    </Muestra>

    <Muestra n={10} nombre="Número rojo" donde="Encabezado · campana de avisos; barra de abajo · Amigos" decision="D230, D240" fondo="var(--navy)">
      <button type="button" className="hdr-bell" aria-label="Avisos, 5 sin leer">
        <span className="hdr-bell-icono">
          <Icon name="bell" size={22} />
          <span className="hdr-badge" aria-hidden="true">5</span>
        </span>
      </button>
    </Muestra>

    <Muestra n={11} nombre="Número azul" donde="Amigos · pestaña Solicitudes" decision="Sin decisión encontrada. En Amigos queda por encima de su pestaña" fondo="var(--navy)">
      <div className="btabs" role="tablist">
        <button type="button" role="tab" aria-selected className="btab on">Amigos</button>
        <button type="button" role="tab" aria-selected={false} className="btab">Grupos</button>
        <button type="button" role="tab" aria-selected={false} className="btab">
          Solicitudes
          <span className="btab-badge" aria-label="1 pendientes">1</span>
        </button>
      </div>
    </Muestra>

    <Muestra n={12} nombre="Número celeste" donde="Viaje · desplegable Miembros" decision="Sin decisión encontrada" fondo="var(--bg)">
      <section className="vj-card vjv-miembros">
        <button type="button" className="vjv-miembros-cabeza" aria-expanded={false}>
          <span className="vjv-miembros-titulo">Miembros</span>
          <span className="vjv-miembros-cuantos">4</span>
          <Icon name="chevron-down" size={18} className="vjv-miembros-chev " />
        </button>
      </section>
    </Muestra>

    <Muestra n={13} nombre="Punto naranja" donde="Viaje · fila Notas con algo nuevo" decision="D290 (Notas)" fondo="var(--bg)">
      <button type="button" className="nts-fila">
        <Icon name="notas" size={20} className="nts-fila-icono" />
        <span className="nts-fila-texto">Notas</span>
        <span className="nts-punto" role="img" aria-label="Hay notas nuevas" />
        <span className="nts-fila-espacio" />
        <span className="nts-fila-resumen">2 de 4 escribieron</span>
        <Icon name="chevron-right" size={18} className="nts-fila-chev" />
      </button>
    </Muestra>
  </Familia>
);
