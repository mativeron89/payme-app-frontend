import { Icon } from '../../src/components/Icon';
import { InsigniaDelViaje } from '../../src/screens/viajes/InsigniaDelViaje';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/07 · Tarjeta o burbuja' };

const fondo = 'var(--bg)';

export const Hoy = () => (
  <Familia titulo="7 · Tarjeta o burbuja" nota="La caja que agrupa contenido. Hoy hay 13 formatos.">
    <Muestra n={1} nombre="Blanca, esquina 22" donde="Tu mesa · Quiénes están en la mesa · en 15 pantallas" decision="D310" fondo={fondo}>
      <section className="card desplegable">
        <button type="button" className="desplegable-cabecera desplegable-cabecera--sola" aria-expanded={false}>
          <span className="desplegable-titulo">Quiénes están en la mesa</span>
          <Icon name="chevron-down" size={18} className="desplegable-flecha" />
        </button>
      </section>
    </Muestra>
    <Muestra n={2} nombre="Blanca, borde y más sombra" donde="Inicio · el viaje" decision="D275 y D291" fondo={fondo}>
      <div className="viaje-grupo">
        <div className="viaje-tarjeta">
          <button type="button" className="viaje-burbuja">
            <InsigniaDelViaje nombre="Cancún 2026" burbuja />
            <span className="viaje-burbuja-texto">
              <span className="viaje-burbuja-nombre">Cancún 2026</span>
              <span className="viaje-burbuja-monto viaje-burbuja-monto--deuda">−$542</span>
            </span>
          </button>
          <span className="viaje-tarjeta-divisor" aria-hidden="true" />
          <button type="button" className="viaje-gasto">
            <Icon name="plus" size={22} />
            <span>Gasto</span>
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={3} nombre="Blanca, esquina 16, corrida" donde="Inicio · ticket del viaje con gente por elegir" decision="D271 y D275" fondo={fondo}>
      <div className="viaje-grupo">
        <button type="button" className="viaje-pendiente">
          <span className="viaje-pendiente-ico" aria-hidden="true"><Icon name="cubiertos" size={20} /></span>
          <span className="viaje-pendiente-texto">
            <span className="viaje-pendiente-nombre">Mariscos El Faro</span>
            <span className="viaje-pendiente-faltan">Falta 1 por elegir</span>
          </span>
          <span className="viaje-pendiente-ir" aria-hidden="true"><Icon name="chevron-right" size={18} /></span>
        </button>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Blanca, borde, esquina 18" donde="Inicio · Plan de hoy" decision="D1234" fondo={fondo}>
      <div className="viaje-grupo">
        <section className="plan-hoy" aria-label="Plan de hoy">
          <h3>Plan de hoy<span>+150 min</span></h3>
          <label>
            <input type="checkbox" defaultChecked />
            <span><time dateTime="11:10">11:10</time></span>
            <span>Cenote Ik Kil</span>
          </label>
          <label>
            <input type="checkbox" />
            <span><time dateTime="15:00">15:00</time></span>
            <span>Chichén Itzá</span>
          </label>
          <label>
            <input type="checkbox" />
            <span><time dateTime="22:00">22:00</time></span>
            <span>Cena en el centro</span>
          </label>
        </section>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Blanca, esquina 16" donde="Amigos · Invita a alguien a PayMe" decision="Sin decisión encontrada" fondo={fondo}>
      <button type="button" className="card invitar-link">
        <span className="invitar-link-icono" aria-hidden="true"><Icon name="link" size={20} /></span>
        <span className="invitar-link-titulo">Invita a alguien a PayMe</span>
        <Icon name="copy" size={20} className="invitar-link-copiar" />
      </button>
    </Muestra>
    <Muestra n={6} nombre="Borde turquesa" donde="El viaje, esperando pagos · Te transfieren" decision="D291" fondo={fondo}>
      <article className="vjv-tr vjv-tr-destacada">
        <div className="vjv-tr-item">
          <div className="vjv-tr-persona">
            <span className="vj-avatar" aria-hidden="true">LP</span>
            <div className="vjv-tr-quien">
              <div className="vjv-tr-nombre">Luis Paz</div>
            </div>
            <div className="vjv-tr-monto">$750</div>
          </div>
          <p className="vj-nota vjv-nota-sola">
            <Icon name="info" size={18} />
            <span>Luis marcó que te pagó. Revisa tu banco y confírmalo.</span>
          </p>
          <div className="vjv-tr-botones">
            <button type="button" className="btn btn-ghost">No me llegó</button>
            <button type="button" className="btn btn-navy">Recibí</button>
          </div>
        </div>
      </article>
    </Muestra>
    <Muestra n={7} nombre="Celeste con borde" donde="Avisos · invitación a una mesa" decision="D178" fondo={fondo}>
      <div className="inv-card">
        <div className="inv-head">
          <Icon name="sushi" size={26} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="inv-l1">Sofía te invitó a</div>
            <div className="inv-l2">Hanzo Sushi<span className="inv-mesa-code"> / PA-4520</span></div>
            <div className="inv-meta">hace 5 min</div>
          </div>
        </div>
        <div className="inv-cta">
          <button type="button" className="btn btn-navy btn-fit">Sumarme</button>
        </div>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Celeste sin borde" donde="Tu mesa · Solicitudes para unirse" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="card desplegable solicitudes">
        <button type="button" className="desplegable-cabecera" aria-expanded>
          <span className="desplegable-titulo">Solicitudes para unirse</span>
          <span className="desplegable-resumen">2 pendientes</span>
          <Icon name="chevron-down" size={18} className="desplegable-flecha open" />
        </button>
        <div className="desplegable-cuerpo">
          <ul className="solicitudes-lista">
            <li className="solicitud">
              <p className="solicitud-texto"><strong>Luis Paz</strong> quiere unirse</p>
              <div className="solicitud-acciones">
                <button type="button" className="solicitud-rechazar">Rechazar</button>
                <button type="button" className="solicitud-aceptar">Aceptar</button>
              </div>
            </li>
            <li className="solicitud">
              <p className="solicitud-texto"><strong>Ana Ríos</strong> quiere unirse</p>
              <div className="solicitud-acciones">
                <button type="button" className="solicitud-rechazar">Rechazar</button>
                <button type="button" className="solicitud-aceptar">Aceptar</button>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </Muestra>
    <Muestra n={9} nombre="Celeste, otro tono" donde="El viaje · aviso sobre las transferencias" decision="D291" fondo={fondo}>
      <p className="vj-nota vjv-nota-sola">
        <Icon name="info" size={18} />
        <span>PayMe no mueve dinero. Cada uno transfiere desde su banco y lo marca aquí.</span>
      </p>
    </Muestra>
    <Muestra n={10} nombre="Borde punteado marrón" donde="¿Cómo dividen? · cuántos son en la mesa" decision="D377" fondo={fondo}>
      <div className="card card-p division-stepper division-stepper--pending">
        <div className="sectlabel division-stepper-title">¿Cuántos son en la mesa?</div>
        <div className="division-stepper-fila">
          <div className="stepper" role="group" aria-label="¿Cuántos son en la mesa?">
            <button type="button" aria-label="Un comensal menos">−</button>
            <div className="val">—</div>
            <button type="button" aria-label="Un comensal más">+</button>
          </div>
        </div>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Gris adentro de otra" donde="Notas del viaje · una nota" decision="D290" fondo="var(--surface)">
      <div className="nts-nota nts-nota-con-ver-todo">
        <p className="nts-nota-texto nts-nota-recortada">
          El ferry sale 9:40 del muelle norte. Lleven efectivo para el taxi de vuelta y protector solar, que en la isla
          no hay dónde comprar. Nos vemos en la entrada del hotel a las ocho y media.
        </p>
        <button type="button" className="nts-ver-todo">Ver todo<Icon name="chevron-right" size={16} /></button>
      </div>
    </Muestra>
    <Muestra n={12} nombre="Gris con borde adentro de otra" donde="Mesas · detalle de un pago" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="tus-mesas" aria-label="Tus mesas">
        <div className="hist-item on">
          <button type="button" className="hist-row" aria-expanded>
            <span aria-hidden="true"><Icon name="pasta" size={22} /></span>
            <div className="hist-main">
              <div className="hist-rest">Trattoria Lucca</div>
              <div className="hist-meta">12 oct · Cena</div>
            </div>
            <div className="hist-amt">$224.25</div>
            <span className="hist-chevron on" aria-hidden="true"><Icon name="chevron-down" size={20} /></span>
          </button>
          <div className="hist-detail">
            <section className="hist-payment" aria-label="Pago 1">
              <div className="hist-detail-row">
                <span className="hist-detail-name"><span>Tagliatelle Bolognese</span></span>
                <span className="hist-detail-amount">$195</span>
              </div>
              <div className="hist-detail-row hist-detail-tip">
                <span>Propina</span>
                <span className="hist-detail-amount">$29.25</span>
              </div>
            </section>
          </div>
        </div>
      </section>
    </Muestra>
    <Muestra n={13} nombre="Sola sobre fondo azul" donde="Elige tu @usuario" decision="Sin decisión encontrada">
      <div className="login-screen" style={{ minHeight: 0 }}>
        <section className="login-card puerta-arroba">
          <h1 className="h2">Elige tu @usuario</h1>
          <p className="body-text">Es cómo te van a encontrar tus amigos en PayMe, sin usar tu correo.</p>
          <div className="arroba-campo">
            <label className="arroba-etiqueta" htmlFor="hoy07-arroba">Tu @usuario</label>
            <div className="arroba-input">
              <span className="arroba-prefijo" aria-hidden="true">@</span>
              <input id="hoy07-arroba" className="arroba-texto" defaultValue="anarios" />
            </div>
            <div className="arroba-ayuda">De 3 a 20 caracteres: minúsculas, números, punto y guion bajo.</div>
          </div>
          <p className="body-text puerta-legal-nota">Puedes cambiarlo una vez cada 30 días.</p>
          <button type="button" className="ingreso-entrar">Continuar</button>
          <button type="button" className="login-toggle">Cerrar sesión</button>
        </section>
      </div>
    </Muestra>
  </Familia>
);
