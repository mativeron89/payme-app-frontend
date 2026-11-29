import { MisPermisos } from './MisPermisos';
import { PATH_PRIVACIDAD, PATH_TERMINOS } from '../public/publicRoute';
import { Bloqueados } from './Bloqueados';
import { SeccionPrivacidad } from '../components/SeccionPrivacidad';
import { useEffect, useRef, useState } from 'react';
import { IS_MOCK } from '../api';
import { SelectorIdioma } from '../components/SelectorIdioma';
import { useIdioma } from '../i18n/idioma';
import { resetDemo } from '../api/mock/store';
import { useAuth } from '../auth/AuthContext';
import { AppBottomBar } from '../components/AppBottomBar';
import { AppHeaderBack } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { ProfileIdentityEditor } from '../components/ProfileIdentityEditor';
import { goBack, navigate, useRoute } from '../router';
import { useWalletRail } from '../api/walletRail';
import { accountRailView, corteDePagosView } from '../api/releaseGates';
import { useMoneyRail } from '../api/moneyRail';
import { fullName } from '../utils/identity';
import { useProfileIdentityCapability } from '../api/privateFeatures';
import { useSocialAuthCapability } from '../api/socialAuth';
import { CambioCorreo } from './cuentaCorreo/CambioCorreo';
import { CuentasConectadas } from './CuentasConectadas';
import { RegionSettingsPanel } from '../preferences/RegionSettingsPanel';
import { GuiaAgregarAInicio, usePlataformaDeInstalacion } from '../instalar/GuiaAgregarAInicio';
import { pedirInstalacion, tieneGuia, type PlataformaConGuia } from '../instalar/agregarAInicio';
import { AccesoGuia } from '../ayuda/AccesoGuia';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';

/**
 * **`Configuración`** — la quinta posición de la barra.
 *
 * La revisión AF-REDISENO-12 la define como **Configuración** con identidad,
 * idioma, tarjetas y cierre de sesión. No incorpora controles de perfil que el
 * contrato vigente no pueda cumplir.
 *
 * Nombre y foto siguen la capability owner-first `profile_identity`. Mientras
 * esté ausente, malformada u OFF, la composición aprobada permanece de solo
 * lectura y las operaciones tampoco existen en la fachada.
 */
export function MasScreen() {
  const { t } = useIdioma();
  const { session, logout, adoptUser } = useAuth();
  // OLA 5D · el rótulo de la fila lo decide el BACKEND, no este repo.
  const { walletRailEnabled, accountActivity } = useWalletRail();
  // La fila de tarjetas lee DOS gates: el riel saldo no la apaga (`showCards`
  // de `accountRailView`, cableado acá por primera vez) y el corte del viernes
  // sí (`corteDePagosView`). Ver `releaseGates.ts`.
  const rail = accountRailView(walletRailEnabled, accountActivity);
  const moneyRail = useMoneyRail();
  const corte = corteDePagosView(moneyRail);
  /**
   * 🔴 **D-R23 · «Sí, una línea discreta en «Más»», etiqueta literal de Mati.**
   *
   * Con el corte, la fila de tarjetas simplemente **desaparece**, y un espacio
   * vacío no explica nada: quien la buscaba no sabe si se fue para siempre. Esta
   * línea lo dice, y nada más — Mati descartó explícitamente ponerla también en
   * Inicio.
   *
   * ⚠️ **Sólo con el riel AUTORITATIVO y `disabled`.** Con `pending` no aparece,
   * y la diferencia no es cosmética: prometer que los pagos llegan **sin saber
   * si están vivos** sería inventar una promesa sobre dinero. Con `sandbox` o
   * `live` tampoco aparece, porque ahí no hay nada que prometer.
   *
   * Y por ser la única superficie de esta pantalla que existe **sólo** con la
   * capability aplicada, es además el **testigo positivo** que `mas-accesos`
   * usa antes de afirmar que la fila de tarjetas no está.
   *
   * 🔴 **Divergencia declarada del texto adjudicado.** La adjudicación decía
   * «autoritativo y `disabled`». Acá se lee `puedeCargarTarjeta`, que es
   * `payments_enabled` LEÍDO (`../api/moneyRail.ts:167-168`), y no `mode`, que
   * el propio módulo declara *«para diagnóstico. Nunca para decidir»* (`:97`).
   * Un modo futuro con los pagos apagados también mostraría esta línea, y eso
   * es lo correcto: decidir por el nombre del modo es la deducción que ese
   * módulo existe para no hacer.
   */
  const corteDeclarado = moneyRail.status === 'authoritative' && !moneyRail.puedeCargarTarjeta;
  const profileIdentity = useProfileIdentityCapability();
  const social = useSocialAuthCapability();
  const [familiaVinculada, marcarVinculada] = useState<string | null>(null);
  const user = session?.user;
  const route = useRoute();
  const blockedOpen = route.page === 'mas' && route.param === 'bloqueados';
  const blockedOpener = useRef<HTMLButtonElement>(null);
  const restoreBlockedFocus = useRef(false);
  useEffect(() => {
    if (blockedOpen) restoreBlockedFocus.current = true;
    else if (restoreBlockedFocus.current) {
      blockedOpener.current?.focus();
      restoreBlockedFocus.current = false;
    }
  }, [blockedOpen]);
  // La ruta mantiene Configuración en el historial para el gesto de atrás.
  if (route.page === 'mas' && route.param === 'mis-permisos' && session) {
    return <MisPermisos key={session.family_id} session={session} onBack={() => goBack('mas')} />;
  }
  if (blockedOpen && session) return <Bloqueados key={`${session.principal_id}:${session.family_id}`}
    onBack={() => goBack('mas')} />;


  return (
    <div className="screen has-appbar config-screen">
      <AppHeaderBack userName={fullName(session) ?? undefined} onBack={() => goBack('home')} />
      <div className="title-card">
        <FilaDeTitulo icono="engranaje">
          <h1 className="title-card-title">{t('Configuración')}</h1>
        </FilaDeTitulo>
      </div>
      {/* Longhands y no `padding: 16`: el shorthand inline PISA el
          `padding-bottom: 140px` de `.has-appbar .scroll`, y la última fila
          —"Cerrar sesión"— queda debajo de la barra. Está advertido en el CSS y
          es exactamente el modo en que se cuela. */}
      <div className="scroll" style={{ paddingTop: 16, paddingLeft: 16, paddingRight: 16 }}>
        {session ? (
          <ProfileIdentityEditor
            session={session}
            enabled={profileIdentity.enabled}
            adoptUser={adoptUser}
          />
        ) : (
          <div className="config-profile">
            <div className="h2">{t('Tu cuenta')}</div>
          </div>
        )}
        {/* AF-USUARIO-ARROBA · decisión 93 · el @ propio y su cambio (30 días) van
            debajo del nombre, en `ProfileIdentityEditor`: la tarjeta «Tu @usuario»
            se sacó por la decisión 106. */}
        {!user && (
          <div className="note note-orange" style={{ marginBottom: 12 }}>
            {t('Tus datos van a aparecer aquí en cuanto termines de crear tu cuenta.')}
          </div>
        )}
        <section className="card config-card" aria-label={t('Cuenta')} style={{ marginBottom: 12 }}>
          {user && (
            <div className="list-row" style={{ cursor: 'default' }}>
              <span><Icon name="mail" size={16} /></span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 'inherit', fontWeight: 600 }}>{t('Email')}</div>
                <div className="caption">{user.email}</div>
              </div>
            </div>
          )}
          {user && session && familiaVinculada !== session.family_id && (
            <CambioCorreo key={JSON.stringify([session.family_id, session.principal_id])} session={session} />
          )}
          {/* §1.9 · paso 2 · va a `#/tarjetas`, la pantalla de PRIMER NIVEL que
              §1.11 estrenó, y no a la Cuenta vieja que §1.9 retira.

              Esta fila era el ÚNICO camino VIVO a `cuenta`. Los otros **DIEZ**
              son código durmiente del riel saldo y **no se tocan**: están
              preservados por ratificación, y reinterpretar navegación durmiente
              no es tarea de un cambio de destino. Por eso `case 'cuenta'`
              también sigue en pie.

              🔴 **Diez, no ocho.** Son ocho `navigate('cuenta')` —`HomeScreen`
              ×2 adentro de bloques `walletRailEnabled`, `TopupScreen` ×5,
              `TransferScreen` ×1— **más dos `goBack('cuenta')`**
              (`TopupScreen:237`, `TransferScreen:126`), que caen en la misma
              ruta porque `goBack` **llama a `navigate(fallback)`** cuando no hay
              historial propio (`router.ts:150`) — el caso de quien entra en frío
              a esa URL. Un `grep` de `navigate('cuenta')` no los ve, así que el
              conteo viejo no sólo erraba el número: **mandaba a buscar mal.**

              OJO con el rótulo de abajo: sigue gateado por el riel saldo (OLA 5C
              c) y esta orden no lo toca. Con el riel encendido diría "Saldo y
              tarjetas" apuntando a una pantalla que sólo tiene tarjetas. Hoy es
              inalcanzable —el riel falla cerrado y su reactivación exige orden
              nueva— pero queda dicho, no descubierto después. */}
          {/* IDIOMA · pedido de Mati el 2026-08-10: *«necesita el mismo toggle
              en "Más"»*. Configuración conserva ese mismo control local.

              🔴 El segmentado va donde las otras filas ponen su flecha, y es
              MÁS ANCHO que ella. En el panel, un control así en una fila llena
              montó la píldora sobre el nombre — y la revisión de desbordes de
              TEXTO lo dio por bueno, porque no era texto que crecía sino un
              elemento nuevo. Acá se verificó con CAPTURA a 375 px, en los dos
              idiomas.

              El globo es parte del set SVG propio: no agrega dependencias ni
              cambia el control segmentado vigente. */}
          <div className="list-row" style={{ cursor: 'default' }}>
            <span><Icon name="globe" size={16} /></span>
            <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>
              {t('Idioma')}
            </div>
            <SelectorIdioma />
          </div>
          <RegionSettingsPanel />
          <FilaAgregarAInicio />
          {/* AF2 · LEGAL-3.0.0 / decisiones 33-37 · Configuración › Notificaciones:
              qué avisos llegan también por correo. Mati pidió «una nueva ventana»:
              página propia (`#/notificaciones`), no una sección acá. */}
          <button className="list-row" onClick={() => navigate('notificaciones')}>
            <span><Icon name="bell" size={16} /></span>
            <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>
              {t('Notificaciones')}
            </div>
            <FlechaDeFila />
          </button>
          {session && <button ref={blockedOpener} className="list-row" type="button" onClick={() => navigate('mas', 'bloqueados')}>
            <span><Icon name="lock" size={16} /></span>
            <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>{t('Bloqueados')}</div>
            <FlechaDeFila />
          </button>}
          {corteDeclarado && (
            <div className="list-row list-row--nota" style={{ cursor: 'default' }} role="status">
              <span><Icon name="card" size={16} /></span>
              <div style={{ flex: 1, fontSize: 'inherit', color: 'var(--gray-b)' }}>
                {t('Los pagos llegan pronto')}
              </div>
            </div>
          )}
          {rail.showCards && corte.showCards && (
            <button className="list-row" onClick={() => navigate('tarjetas')}>
              <span><Icon name="card" size={16} /></span>
              {/* OLA 5C (c): con el riel saldo apagado, "Saldo y tarjetas" nombraba
                  algo que no existe en el build real. NO se oculta la fila: es el
                  ÚNICO acceso a gestión de tarjetas, que es card-only ratificado.
                  Se renombra. */}
              <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>
                {walletRailEnabled ? 'Saldo y tarjetas' : t('Mis tarjetas')}
              </div>
              <FlechaDeFila />
            </button>
          )}
          {/* §1.9 · **Amigos y Grupos salieron de acá.** No es recorte: las dos
              son POSICIONES de la barra inferior desde §1.9 · paso 3 —Grupos
              como pestaña dentro de Amigos—, así que estas filas eran un segundo
              camino al mismo lugar. Un acceso duplicado no es redundancia
              inofensiva: es una navegación que hay que mantener coherente en dos
              lados y que se desincroniza sola.

              "Mis tarjetas" se queda porque NO es eso: es el único acceso a la
              gestión de tarjetas, superficie card-only ratificada, y la barra no
              tiene posición para ella. */}
        </section>
        {/* AF-09 · D-LOGIN-1 «Vincular desde la cuenta». La sección existe SÓLO
            con `social.google.linking` del dueño: hoy, en producción, Google
            está apagado y esto no se renderiza ni pide nada. Va DETRÁS de la
            sesión a propósito: todo el valor del diseño elegido es que ningún
            visitante pueda preguntar por una cuenta ajena. */}
        {session && (
          <CuentasConectadas
            onVinculada={() => marcarVinculada(session.family_id)}
            linking={social.google.linking}
            webClientId={social.google.webClientId}
            session={session}
            redirectLink={social.googleRedirectLink.enabled}
          />
        )}
        {session && <SeccionPrivacidad session={session} />}
        <section className="card config-card legal-ayuda" aria-label={t('Legal y ayuda')}>
          <h2 className="sectlabel">{t('Legal y ayuda')}</h2>
          <a className="list-row" href={PATH_PRIVACIDAD}>
            <span aria-hidden="true"><Icon name="lock" size={16} /></span>
            <span className="legal-ayuda-texto">{t('Aviso de privacidad')}</span>
            <FlechaDeFila />
          </a>
          <a className="list-row" href={PATH_TERMINOS}>
            <span aria-hidden="true"><Icon name="receipt" size={16} /></span>
            <span className="legal-ayuda-texto">{t('Términos de uso')}</span>
            <FlechaDeFila />
          </a>
          {session && <button type="button" className="list-row" onClick={() => navigate('mas', 'mis-permisos')}>
            <span aria-hidden="true"><Icon name="lock" size={16} /></span>
            <span className="legal-ayuda-texto">{t('Mis permisos')}</span>
            <FlechaDeFila />
          </button>}
          <a className="list-row" href="mailto:soporte@paymemx.com">
            <span aria-hidden="true"><Icon name="mail" size={16} /></span>
            <span className="legal-ayuda-texto">{t('Soporte')}</span>
            <FlechaDeFila />
          </a>
          <a className="list-row" href="mailto:soporte@paymemx.com?subject=Solicitud%20de%20baja%20de%20cuenta%20PayMe">
            <span aria-hidden="true"><Icon name="trash" size={16} /></span>
            <span className="legal-ayuda-texto">{t('Eliminar mi cuenta')}</span>
            <FlechaDeFila />
          </a>
        </section>
        <AccesoGuia />
        {IS_MOCK && (
          <button
            className="btn btn-ghost config-reset"
            onClick={() => {
              if (!window.confirm(t('¿Volver la demo a su estado inicial?'))) return;
              resetDemo();
              window.location.reload();
            }}
          >
            <Icon name="refresh" size={16} className="ico-inline" /> {t('Reiniciar la demo')}
          </button>
        )}
        {/* D240 punto 12 · Mati: «Boton de cerrar sesión en rojo clarito». */}
        <button
          className="btn btn-cerrar-sesion"
          onClick={() => {
            void logout();
          }}
        >
          {t('Cerrar sesión')}
        </button>
      </div>
      {/* §1.9 · paso 3 · la barra de cinco posiciones, montada por la pantalla.
          `mas` activa porque hoy esa posición apunta acá: la pantalla Más no
          existe todavía y Perfil ES la lista de opciones que va a vivir adentro
          (`AppBottomBar`, SPEC_APP.md §1.9).

          Va junto con sacar `perfil` de `showNav` en `App.tsx`, en el MISMO
          commit: montar la barra nueva sin sacar la vieja deja las dos
          conviviendo, superpuestas. */}
      <AppBottomBar active="mas" />
    </div>
  );
}

/**
 * D240 punto 13 · Mati: «flecha de notificaciones misma forma que la de Zona
 * Horaria». La flecha de las filas de Configuración es la de «Zona horaria»
 * (`RegionSettingsPanel`): el ícono `arrow-right` de 16 px en navy, no el
 * carácter «→» gris. El color va explícito porque estos botones no tienen
 * regla de color y el ícono hereda `currentColor`. Es decorativa: queda fuera
 * del nombre accesible, que vuelve a ser sólo el rótulo.
 */
function FlechaDeFila() {
  return (
    <span aria-hidden="true" style={{ color: 'var(--navy)', lineHeight: 0 }}>
      <Icon name="arrow-right" size={16} />
    </span>
  );
}

/**
 * D176 · «Agregar a inicio» en Configuración, cerca de Zona horaria (antes Ubicación, D186). En Safari de
 * iOS y en Samsung Internet sin el evento (D229) abre la misma guía del aviso;
 * en Android/Chrome muestra el diálogo de Chrome (`beforeinstallprompt`). Ya
 * agregada, o sin ninguna de las vías, la fila no está.
 */
function FilaAgregarAInicio() {
  const { t } = useIdioma();
  const plataforma = usePlataformaDeInstalacion();
  // Qué guía se abrió: queda fija aunque el evento llegue con la hoja abierta.
  const [guia, setGuia] = useState<PlataformaConGuia | null>(null);
  const fila = useRef<HTMLButtonElement | null>(null);
  if (plataforma === null) return null;
  return (
    <>
      <button
        ref={fila}
        type="button"
        className="list-row"
        onClick={() => {
          if (tieneGuia(plataforma)) setGuia(plataforma);
          else void pedirInstalacion();
        }}
      >
        <span aria-hidden="true"><Icon name="home" size={16} /></span>
        <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>
          {t('Agregar a inicio')}
        </div>
        <FlechaDeFila />
      </button>
      {guia && (
        <GuiaAgregarAInicio
          plataforma={guia}
          onCerrar={() => {
            setGuia(null);
            // El foco vuelve a la fila: el lector no queda en el vacío.
            requestAnimationFrame(() => fila.current?.focus());
          }}
        />
      )}
    </>
  );
}
