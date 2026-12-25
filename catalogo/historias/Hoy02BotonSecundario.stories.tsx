import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/02 · Botón secundario' };

export const Hoy = () => (
  <Familia titulo="2 · Botón secundario" elegida="«Botón secundario»" nota="La acción que acompaña a la principal. Hoy hay 14 formatos.">
    <Muestra n={1} nombre="Gris claro con borde" donde="Crear viaje · Cancelar · en 20 pantallas" decision="D310">
      <button type="button" className="btn btn-ghost">Cancelar</button>
    </Muestra>
    <Muestra n={2} nombre="Borde azul, chico" donde="Invitar amigos · Invitar" decision="Sin decisión encontrada">
      <button type="button" className="btn btn-sm btn-fit btn-outline">Invitar</button>
    </Muestra>
    <Muestra n={3} nombre="Borde azul, esquina 16" donde="Link de invitación · Ya tengo cuenta" decision="Sin decisión encontrada">
      <div className="link-acciones">
        <button type="button" className="link-btn link-btn-outline">Ya tengo cuenta · Entrar</button>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Borde azul, píldora" donde="Tu mesa · Solicitudes para unirse · Rechazar" decision="Sin decisión encontrada">
      <div className="solicitud-acciones">
        <button type="button" className="solicitud-rechazar">Rechazar</button>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Blanco, borde gris, esquina 10" donde="Notas del viaje vacías · Armar lista" decision="Sin decisión encontrada">
      <div className="nts-vacio-botones">
        <button type="button" className="btn nts-boton-borde nts-boton-48">Armar lista</button>
      </div>
    </Muestra>
    <Muestra n={6} nombre="Blanco, borde gris, esquina 16" donde="Viajes · Crear viaje" decision="Sin decisión encontrada">
      <button type="button" className="btn btn-ghost vjl-crear"><Icon name="plus" size={20} />Crear viaje</button>
    </Muestra>
    <Muestra n={7} nombre="Blanco, borde gris, letra grande" donde="Entrar desde el link de una mesa · Registrarme" decision="D853">
      <div className="ingreso-tarjeta ingreso-desde-mesa">
        <button type="button" className="ingreso-entrar">Registrarme</button>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Blanco, letra turquesa" donde="Compartir la mesa · Copiar link" decision="Sin decisión encontrada">
      <div className="share-actions">
        <button type="button" className="btn btn-ghost share-copy">
          <Icon name="copy" size={18} className="ico-inline" /> Copiar link
        </button>
      </div>
    </Muestra>
    <Muestra n={9} nombre="Borde turquesa" donde="Engranaje de la mesa · Copiar link" decision="AF-36">
      <div className="mesa-secondary-actions">
        <div className="mesa-acciones-fila">
          <button type="button" className="btn btn-borde-turquesa btn-sm">
            <Icon name="link" size={16} className="ico-inline" /> Copiar link
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={10} nombre="Píldora blanca (apagado; encendido es naranja)" donde="Unirme con código · Solicitar unirme, apagado y encendido" decision="D236">
      <div style={{ display: 'grid', gap: 10 }}>
        <button type="button" className="unirse-solicitar" disabled>Solicitar unirme</button>
        <button type="button" className="unirse-solicitar">Solicitar unirme</button>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Gris sin diseño" donde="Escanear el QR de la mesa · Probar de nuevo" decision="Sin decisión encontrada">
      <div className="unirse-cuerpo escanear-qr">
        <button type="button" className="btn btn-secondary">Probar de nuevo</button>
      </div>
    </Muestra>
    <Muestra n={12} nombre="Píldora celeste" donde="Avisos · Marcar leídos" decision="D178">
      <div className="avisos-actions">
        <span className="avisos-resumen">3 sin leer</span>
        <span className="avisos-acciones-botones">
          <button type="button" className="avisos-accion avisos-accion--principal">
            <Icon name="check" size={16} />Marcar leídos
          </button>
        </span>
      </div>
    </Muestra>
    <Muestra n={13} nombre="Acceso con cuenta externa" donde="Entrar y Crea tu cuenta" decision="Diseño que fija el proveedor">
      <p style={{ fontFamily: 'var(--font-body)' }}>
        No se puede mostrar suelto: el botón lo dibuja el proveedor de la cuenta externa dentro de la página, con su
        propio diseño, y el catálogo no carga nada de afuera.
      </p>
    </Muestra>
    <Muestra n={14} nombre="Píldora sobre negro" donde="Escanear · Elegir de la galería" decision="Sin decisión encontrada" fondo="#000">
      <button type="button" className="camara-galeria">
        <Icon name="image" size={20} />
        <span>Elegir de la galería o Drive</span>
      </button>
    </Muestra>
  </Familia>
);
