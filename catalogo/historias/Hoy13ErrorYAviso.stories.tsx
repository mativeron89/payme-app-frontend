import type { ReactNode } from 'react';
import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/13 · Error y aviso' };

// Lo que en la app va pegado a la pantalla (position: fixed) queda dentro de este marco.
const Marco = ({ alto, children }: { alto: number; children: ReactNode }) => (
  <div style={{ position: 'relative', transform: 'translateZ(0)', height: alto, overflow: 'hidden', background: 'var(--bg)', borderRadius: 8 }}>
    {children}
  </div>
);

export const Hoy = () => (
  <Familia titulo="13 · Error y aviso" nota="14 formatos hoy. Un error se muestra en rojo, en marrón, en gris o en turquesa, con caja o sin caja.">
    <Muestra n={1} nombre="Error: caja rosa con título" donde="Inicio · la mesa no carga; Mesas" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="state-error">
        <div className="state-error-row">
          <Icon name="x-circle" size={22} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="state-error-title">No pudimos cargar tu mesa</div>
            <p className="state-error-body">Revisa la conexión y prueba de nuevo.</p>
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm">Reintentar</button>
      </div>
    </Muestra>

    <Muestra n={2} nombre="Error: caja rosa, letra roja" donde="Ingreso · Contraseña nueva" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="form-error" role="alert">Este link venció o ya se usó. Pide otro.</div>
    </Muestra>

    <Muestra n={3} nombre="Error: caja amarilla con borde" donde="Ingreso · Entrar" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="ingreso-error" role="alert">Email o contraseña incorrectos.</div>
    </Muestra>

    <Muestra n={4} nombre="Error: caja amarilla sin borde" donde="Inicio · Unirme con QR" decision="Sin decisión encontrada" fondo="var(--surface)">
      <p className="unirse-aviso escanear-qr-aviso" role="alert">No pudimos leer el QR. Saca otra foto con el QR entero y buena luz.</p>
    </Muestra>

    <Muestra n={5} nombre="Error: letra roja" donde="Inicio · Unirme con código" decision="Sin decisión encontrada" fondo="var(--surface)">
      <p className="unirse-error" role="alert">
        <Icon name="x-circle" size={16} />
        <span>No encontramos una mesa abierta con ese código. Revísalo.</span>
      </p>
    </Muestra>

    <Muestra n={6} nombre="Error: letra marrón" donde="Ingreso · Elige tu usuario" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="arroba-error" aria-live="polite">Sólo minúsculas, números, punto y guion bajo.</div>
    </Muestra>

    <Muestra n={7} nombre="Error: gris con triángulo" donde="Mesa · la mesa no carga" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="empty">
        <div className="emoji"><Icon name="warning" size={40} /></div>
        <div>No pudimos cargar tu mesa</div>
        <p className="state-error-body">Intenta de nuevo.</p>
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-ghost btn-sm btn-tactil">Reintentar</button>
        </div>
      </div>
    </Muestra>

    <Muestra n={8} nombre="Aviso: caja crema" donde="Viaje · Importar el plan, filas con dudas; Escanear" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="iti-scroll">
        <div role="alert" className="state-warn">
          <strong>2 filas con dudas</strong>
        </div>
      </div>
      <p className="caption" style={{ margin: '12px 0 6px' }}>La misma caja en Escanear, con la letra marrón:</p>
      <p className="state-warn" role="alert">Ya tienes 4 fotos; esa no se agregó.</p>
    </Muestra>

    <Muestra n={9} nombre="Aviso: caja amarilla fuerte" donde="Mesa · Cerrar la mesa" decision="D845 (que avise)" fondo="var(--surface)">
      <p className="note note-amber cerrar-mesa-sin-dueno">
        <strong>Quedan 6 platos sin dueño ($645)</strong>
        {' '}Si cierras ahora, esos platos quedan fuera de las partes.
      </p>
    </Muestra>

    <Muestra n={10} nombre="Aviso: caja celeste" donde="Viaje esperando pagos" decision="D291" fondo="var(--surface)">
      <p className="vj-nota vjv-nota-sola">
        <Icon name="info" size={18} />
        <span>Luis marcó que te pagó. Revisa tu banco y confírmalo.</span>
      </p>
    </Muestra>

    <Muestra n={11} nombre="Listo: caja celeste con borde" donde="Ingreso · Recuperar contraseña" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="recovery-request-success" role="status">
        Si existe una cuenta con ese correo, te enviaremos instrucciones.
      </div>
    </Muestra>

    <Muestra n={12} nombre="Listo: franja verde" donde="Crear mesa · hoja del ticket" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="cuadre-ticket cuadre-ticket--cuadra">
        <Icon name="check" size={18} />
        <span>Cuadra con el ticket: $790.</span>
      </div>
    </Muestra>

    <Muestra n={13} nombre="Listo: cartel negro" donde="Mesa, Avisos y Viajes" decision="D1152 a D1156 (arriba de la barra). En la mesa tapa parte de «Continuar»" fondo="var(--surface)">
      <Marco alto={96}>
        <div className="toast" role="status" aria-live="polite">Te sumaste a la mesa ✓</div>
      </Marco>
    </Muestra>

    <Muestra n={14} nombre="Caja con botones" donde="Amigos · aviso de la foto" decision="Sin decisión encontrada" fondo="var(--bg)">
      <aside className="friend-avatar-notice" aria-label="Actualización del Aviso de Privacidad">
        <div className="friend-avatar-notice-icon" aria-hidden="true">
          <Icon name="users" size={21} />
        </div>
        <div className="friend-avatar-notice-content">
          <div className="friend-avatar-notice-title">Tu foto entre amigos</div>
          <p>
            Actualizamos el Aviso para explicar que tus amigos aceptados pueden ver tu foto de perfil. Las personas bloqueadas siguen usando el avatar genérico.
          </p>
          <a href="#aviso">Ver Aviso de Privacidad · 2.5.5</a>
          <div className="friend-avatar-notice-actions">
            <button type="button" className="btn btn-navy btn-fit">Entendido</button>
            <button type="button" className="btn btn-ghost btn-fit">Ahora no</button>
          </div>
        </div>
      </aside>
    </Muestra>
  </Familia>
);
