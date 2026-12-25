import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/01 · Botón principal' };

export const Hoy = () => (
  <Familia titulo="1 · Botón principal" elegida="«Botón principal»" nota="El botón que cierra la pantalla. Hoy hay 9 formatos.">
    <Muestra n={1} nombre="Azul, esquina 10" donde="Compartir la mesa · Continuar · en 27 pantallas" decision="D310">
      <button type="button" className="btn btn-navy">Continuar</button>
    </Muestra>
    <Muestra n={2} nombre="Azul, píldora" donde="Tu mesa · Solicitudes para unirse · Aceptar" decision="Sin decisión encontrada">
      <div className="solicitud-acciones">
        <button type="button" className="solicitud-aceptar">Aceptar</button>
      </div>
    </Muestra>
    <Muestra n={3} nombre="Naranja, letra blanca, sombra" donde="Crea tu cuenta · Registrarme" decision="D236 y 08/08">
      <button type="button" className="ingreso-entrar">Registrarme</button>
    </Muestra>
    <Muestra n={4} nombre="Naranja, letra azul" donde="Tu parte · Finalizar" decision="D945 · choca con D236">
      <button type="button" className="btn btn-finalizar">Finalizar</button>
    </Muestra>
    <Muestra n={5} nombre="Naranja sin sombra" donde="Link de invitación · Crear cuenta gratis" decision="D373">
      <div className="link-acciones">
        <button type="button" className="link-btn link-btn-brand">Crear cuenta gratis</button>
      </div>
    </Muestra>
    <Muestra n={6} nombre="Turquesa claro, letra azul" donde="Amigos · Te quieren agregar · Aceptar" decision="Sin decisión encontrada">
      <button type="button" className="btn btn-teal btn-sm btn-fit">Aceptar</button>
    </Muestra>
    <Muestra n={7} nombre="Turquesa oscuro" donde="Engranaje de la mesa · Invitar amigos" decision="AF-36">
      <div className="mesa-secondary-actions">
        <div className="mesa-acciones-fila">
          <button type="button" className="btn btn-turquesa btn-sm">
            <Icon name="users" size={16} className="ico-inline" /> Invitar amigos
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Verde" donde="Compartir la mesa · WhatsApp" decision="Sin decisión encontrada">
      <div className="share-actions">
        <button type="button" className="btn share-wa">
          <Icon name="message" size={18} className="ico-inline" /> WhatsApp
        </button>
      </div>
    </Muestra>
    <Muestra n={9} nombre="Blanco sobre negro" donde="Escanear · vista previa de la foto · Usar foto" decision="Sin decisión encontrada" fondo="#000">
      <button type="button" className="camara-usar">Usar foto</button>
    </Muestra>
  </Familia>
);
