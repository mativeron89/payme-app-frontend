import { Icon } from '../../src/components/Icon';
import { Avatar } from '../../src/components/ui';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/04 · Borrar, cerrar o salir' };

export const Hoy = () => (
  <Familia titulo="4 · Borrar, cerrar o salir" elegida="«Botón de peligro»" nota="Las acciones que terminan o quitan algo. Hoy hay 11 formatos.">
    <Muestra n={1} nombre="Rosa chico con candado" donde="Engranaje de la mesa · Cerrar mesa" decision="D181">
      <div className="mesa-cerrar">
        <button type="button" className="btn btn-cerrar-mesa btn-sm btn-fit">
          <Icon name="lock" size={16} className="ico-inline" /> Cerrar mesa
        </button>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Rosa ancho" donde="Configuración · Cerrar sesión" decision="D240">
      <button type="button" className="btn btn-cerrar-sesion">Cerrar sesión</button>
    </Muestra>
    <Muestra n={3} nombre="Rosa con relieve" donde="Configuración del viaje · Cerrar viaje" decision="D255 y D1168">
      <div className="vjv-pie-abierto">
        <button type="button" className="vjv-cerrar">Cerrar viaje</button>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Blanco con relieve" donde="Configuración del viaje · Salir del viaje" decision="D1168">
      <div className="vjv-pie-abierto">
        <button type="button" className="vjv-salir">Salir del viaje</button>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Rosa, píldora" donde="Unirme con código, esperando · Cancelar" decision="Sin decisión encontrada">
      <div className="unirse-espera">
        <button type="button" className="unirse-cancelar">Cancelar</button>
      </div>
    </Muestra>
    <Muestra n={6} nombre="Rojo lleno, al deslizar" donde="Amigos y Mesas · Información y Eliminar" decision="D239 y D944">
      <div className="card" style={{ padding: 0 }}>
        <div className="deslizable deslizable--abierta deslizable--mostrando amigo-deslizable">
          <div className="deslizable-frente" style={{ transform: 'translateX(-192px)' }}>
            <div className="friend-row">
              <Avatar name="Leo Paz" />
              <span className="fr-name"><span className="n">Leo Paz</span></span>
            </div>
          </div>
          <button type="button" className="deslizable-eliminar">
            <Icon name="trash" size={18} />
            <span>Eliminar</span>
          </button>
          <button type="button" className="deslizable-eliminar deslizable-informacion">
            <Icon name="info" size={18} />
            <span>Información</span>
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={7} nombre="Azul, igual al principal" donde="Hoja de confirmación · Cerrar viaje" decision="Sin decisión encontrada">
      <div className="hoja-de-decision">
        <button type="button" className="btn btn-navy">Cerrar viaje</button>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Gris con letra roja" donde="Hoja para borrar una actividad del itinerario · Borrar" decision="Sin decisión encontrada">
      <div className="hoja-de-decision">
        <button type="button" className="btn btn-ghost btn-texto-peligro">Borrar</button>
      </div>
    </Muestra>
    <Muestra n={9} nombre="Turquesa, sólo letra" donde="Itinerario del viaje · Borrar" decision="Sin decisión encontrada">
      <div className="iti-edicion">
        <button type="button">Editar</button>
        <button type="button">Borrar</button>
      </div>
    </Muestra>
    <Muestra n={10} nombre="Tacho gris" donde="Avisos · borrar un aviso" decision="D178">
      <div className="aviso-row">
        <div className="aviso-row-top">
          <div className="aviso-row-main">
            <span className="aviso-icono"><Icon name="users" size={20} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="aviso-title">Sofía te invitó a un viaje.</div>
              <div className="aviso-time">hace 5 min</div>
            </div>
          </div>
          <button type="button" className="aviso-borrar" aria-label="Borrar notificación">
            <Icon name="trash" size={18} />
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Fila común con flecha" donde="Configuración · Eliminar mi cuenta" decision="Sin decisión encontrada">
      <div className="config-screen">
        <section className="card config-card legal-ayuda">
          <a className="list-row" href="#eliminar">
            <span aria-hidden="true"><Icon name="trash" size={16} /></span>
            <span className="legal-ayuda-texto">Eliminar mi cuenta</span>
            <span aria-hidden="true" style={{ color: 'var(--navy)', lineHeight: 0 }}>
              <Icon name="arrow-right" size={16} />
            </span>
          </a>
        </section>
      </div>
    </Muestra>
  </Familia>
);
