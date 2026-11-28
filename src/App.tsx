import { sincronizarFranja } from './franjaSuperior';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GuiaProvider } from './ayuda/GuiaProvider';
import { useEjemplo } from './ayuda/ejemplo/estadoEjemplo';
import { enforceRutaDelEjemplo, esRutaDelEjemploSinEjemplo } from './ayuda/ejemplo/rutaDelEjemplo';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { useIdioma } from './i18n/idioma';
import { ToastProvider } from './components/ui';
import { allowsCorteRoute, allowsWalletRoute } from './api/releaseGates';
import { tokenForMesa } from './api/invitationLink';
import { useWalletRail } from './api/walletRail';
import { useRoute } from './router';
import { enforceWalletRouteGuard } from './walletRouteGuard';
import { useMoneyRail } from './api/moneyRail';
import { enforceCorteRouteGuard } from './corteGuard';
import { AvisosScreen } from './screens/AvisosScreen';
import { CreateMesaFlow } from './screens/CreateMesaFlow';
import { EstadisticasScreen } from './screens/EstadisticasScreen';
import { TusRestaurantesScreen } from './screens/TusRestaurantesScreen';
import { QueComesScreen } from './screens/QueComesScreen';
import { EvolucionScreen } from './screens/EvolucionScreen';
import { SocialScreen } from './screens/SocialScreen';
import { HomeScreen } from './screens/HomeScreen';
import { JoinMesaScreen } from './screens/JoinMesaScreen';
import { LoginScreen } from './screens/LoginScreen';
import { InvitacionConSesion, InvitacionSinSesion } from './screens/RutaDeInvitacion';
import { olvidarCodigoDeInvitacion } from './api/linkDeInvitacion';
import { MesaScreen } from './screens/MesaScreen';
import { crearAvisoDeIngresoAMesa } from './screens/avisoDeIngresoAMesa';
import { MesasScreen } from './screens/MesasScreen';
import { PagosScreen } from './screens/PagosScreen';
import { ConfirmarCorreo } from './screens/cuentaCorreo/ConfirmarCorreo';
import { RecoveryScreen } from './screens/RecoveryScreen';
import { MasScreen } from './screens/MasScreen';
import { NotificacionesScreen } from './screens/NotificacionesScreen';
import { claveDelPar, PuertaLegal, usePuertaLegal } from './components/PuertaLegal';
import { PuertaArroba, usePuertaArroba } from './components/PuertaArroba';
import { TarjetasScreen } from './screens/TarjetasScreen';
import { TopupScreen } from './screens/TopupScreen';
import { TransferScreen } from './screens/TransferScreen';
import { CartelVersionNueva } from './components/CartelVersionNueva';
import { RegionProvider } from './preferences/RegionProvider';
import { useCapacidadViajes } from './api/viajes';
import { enforceViajesRouteGuard, esPaginaDeViajes } from './screens/viajes/viajesRouteGuard';
import { precargarViajesAbiertos } from './screens/viajes/useViajesDeHoy';
import { HojaParaQueViajeEnLaApp } from './screens/viajes/HojaParaQueViaje';
import { ViajesScreen } from './screens/viajes/ViajesScreen';
import { CrearViajeScreen } from './screens/viajes/CrearViajeScreen';
import { ViajeScreen } from './screens/viajes/ViajeScreen';
import { TicketNuevoScreen } from './screens/viajes/TicketNuevoScreen';
import { TicketScreen } from './screens/viajes/TicketScreen';
import { BalanceScreen } from './screens/viajes/BalanceScreen';
import { ViajeCerradoScreen } from './screens/viajes/ViajeCerradoScreen';
import { CargaManualScreen } from './screens/viajes/CargaManualScreen';
import { NotasScreen } from './screens/viajes/NotasScreen';
import { leerParametroDeNotas } from './screens/viajes/notasView';
import { leerParametroDeTicket } from './screens/viajes/viajesView';

function Shell() {
  const { session, facebookCallbackPhase, vueltaGoogle, logout } = useAuth();
  // AF-LINK-DE-INVITACION · D252 · con sesión, el código del link ya no sirve:
  // el alta lo mandó (o era una cuenta que ya existía). Se olvida.
  useEffect(() => {
    if (session) olvidarCodigoDeInvitacion();
  }, [session]);
  // AF2 · LEGAL-3.0.0: la puerta de aceptación para quien ya tiene cuenta.
  const puerta = usePuertaLegal(session);
  /**
   * AF-USUARIO-ARROBA · decisión 93 · la pantalla del @ va DESPUÉS de la puerta
   * legal (wire §3): sólo se consulta cuando la legal de esta sesión ya volvió
   * abierta. Con `features.username` apagado no pide nada y queda abierta.
   */
  const arroba = usePuertaArroba(session, puerta.lista && puerta.estado.fase === 'abierta');
  /**
   * F2 · el corte de pagos lo declara el dueño (`money_rail`), igual que el riel
   * saldo. Se pide acá, en el shell, para que la decisión sea una sola por carga
   * y todas las pantallas lean el mismo estado.
   */
  const moneyRail = useMoneyRail();
  const { t } = useIdioma();
  const route = useRoute();
  // P-3 · sobrevive al paso Join→Mesa, nunca a otra cuenta/familia o destino.
  // El recibo sólo lleva mesa_code; no se agrega nada a URL ni storage.
  const avisoDeIngreso = useRef(crearAvisoDeIngresoAMesa()).current;
  const identidadDeIngreso = session ? `${session.principal_id}:${session.family_id}` : null;
  avisoDeIngreso.contexto(
    identidadDeIngreso,
    route.page === 'mesa' ? route.param ?? null : null,
  );
  const alIngresarPorLink = useCallback(
    (mesaCode: string) => avisoDeIngreso.preparar(mesaCode, identidadDeIngreso),
    [avisoDeIngreso, identidadDeIngreso],
  );
  // OLA 5D · quién puede alcanzar el riel saldo lo declara el BACKEND. Se pide
  // antes de cualquier return temprano (regla de hooks) y arranca APAGADO, así
  // que mientras la capability viaja las rutas del riel siguen bloqueadas.
  const { walletRailEnabled } = useWalletRail();

  /**
   * ORDEN 3A · las rutas del riel saldo NO MUESTRAN NADA: redirigen.
   *
   * Antes acá se renderizaba un cartel que decía *"El riel de saldo PayMe
   * todavía no está habilitado para esta versión"*. Eso es **copy que anuncia el
   * riel**: la ratificación pide cero UI y cero rutas, y un cartel que nombra el
   * saldo es UI del saldo. Peor, insinúa que en otra versión sí está.
   *
   * Ahora se va a superficie neutra con `replaceRoute`, que **no deja entrada en
   * el historial**: con `navigate`, `#/cargar` quedaría viva y el botón Atrás la
   * recuperaría. Es el mismo mecanismo por el que Back revivía el token de una
   * invitación — una ruta a la que no se puede entrar tampoco se puede volver.
   *
   * Cubre los CUATRO estados en que el riel está apagado —`false`, ausente,
   * `pending` y malformada—, porque los cuatro producen `walletRailEnabled:
   * false` en `walletRail.ts`. Y vale igual en real y en mock: el mock recorre
   * el mismo lector.
   *
   * `TopupScreen` y `TransferScreen` no se montan, así que tampoco llaman a
   * ningún endpoint. Las dos siguen en el árbol, durmientes.
   *
   * ORDEN 4C · la redirección vive en `walletRouteGuard.ts`. No es prolijidad:
   * mientras la llamada estaba acá adentro, **ningún test podía morir al
   * borrarla** —sin librería de render un efecto no se ejecuta en la suite— y
   * el único test que había afirmaba que la ruta *está prohibida*, no que se
   * *actúe* en consecuencia. Una defensa declarada que nadie comprueba
   * ejecutada es lo mismo que no tenerla.
   */
  const rutaDelRielSaldo = !allowsWalletRoute(walletRailEnabled, route.page);
  useEffect(() => {
    enforceWalletRouteGuard(walletRailEnabled, route.page);
  }, [walletRailEnabled, route.page]);

  /**
   * CORTE DEL VIERNES · `#/tarjetas` y `#/cuenta` NO MUESTRAN NADA: redirigen.
   *
   * Mismo mecanismo que el riel saldo y por las mismas razones de arriba —sin
   * copy que anuncie la superficie, sin entrada en el historial, en real y en
   * mock por igual—. La redirección vive en `corteGuard.ts` para que un test
   * pueda verla ejecutarse; el porqué del corte está en `releaseGates.ts`.
   * `case 'cuenta'` y `case 'tarjetas'` siguen abajo, durmientes: con esto
   * delante ninguno de los diez call sites de `cuenta` llega a montarlos.
   */
  /**
   * 🔴 **Cortar la VISTA y REDIRIGIR son dos decisiones distintas, y el primer
   * render las necesita separadas.**
   *
   * `rutaCortada` sigue siendo fail-closed en `pending`: mientras no sabemos si
   * hay pagos, la pantalla de tarjetas **no se muestra**. Eso está bien y no
   * cambia.
   *
   * La redirección **espera al estado autoritativo**, y esto lo corrige un
   * defecto medido: al entrar directo a `#/tarjetas` —o al recargar ahí— el
   * efecto corría con el riel todavía `pending` y **expulsaba a Inicio antes de
   * que el dueño contestara**, aunque los pagos estuvieran vivos. La persona
   * perdía su ruta por una carrera, no por una decisión. Lo cazó el navegador:
   * los unitarios pasaban.
   *
   * Con esto, `pending` deja la pantalla en blanco un instante y después decide:
   * si el dueño cortó, redirige; si no, monta. Nunca se ve la superficie de
   * tarjetas sin saber, y nunca se pierde la ruta por no saber todavía.
   *
   * La espera vive **dentro de `enforceCorteRouteGuard`**, no acá: en este
   * efecto no se ejecuta en la suite, y una guarda de dinero necesita poder
   * morir en un test.
   */
  const rutaCortada = !allowsCorteRoute(route.page, moneyRail);
  useEffect(() => {
    enforceCorteRouteGuard(route.page, moneyRail);
  }, [moneyRail, route.page]);

  /**
   * AF-VIAJES · D242 · sin la capacidad `features.viajes`, las rutas de Viajes
   * no existen: vuelven a Inicio (`viajesRouteGuard.ts`). Mientras la capacidad
   * viaja no se monta ni se redirige: el lugar queda vacío un instante.
   */
  const capacidadViajes = useCapacidadViajes();
  const rutaDeViajes = esPaginaDeViajes(route.page) && capacidadViajes !== 'encendida';
  // D276-1 · la cámara de Nueva decide por las fechas del viaje ANTES del toque: los abiertos se precargan apenas hay
  // sesión y Viajes, no sólo al abrir Inicio (condición del OK del Bibliotecario).
  useEffect(() => {
    if (session && capacidadViajes === 'encendida') precargarViajesAbiertos();
  }, [session, capacidadViajes]);
  useEffect(() => {
    enforceViajesRouteGuard(capacidadViajes, route.page);
  }, [capacidadViajes, route.page]);
  // D363 · `#/mesa/PA-1224` sin el ejemplo activo no monta nada y vuelve a Inicio (`rutaDelEjemplo.ts`).
  const ejemploActivo = useEjemplo().activo;
  const rutaDelEjemplo = esRutaDelEjemploSinEjemplo(route.page, route.param, ejemploActivo);
  useEffect(() => {
    enforceRutaDelEjemplo(route.page, route.param, ejemploActivo);
  }, [route.page, route.param, ejemploActivo]);

  /**
   * CIERRE DEL PAGO SIN CUENTA (backend v2.32.0) · acá estaba el defecto.
   *
   * Este branch montaba `MesaScreen` en modo INVITADO —con o sin sesión— y le
   * pasaba el token del link. Con eso se veía la mesa, se tomaban ítems y se
   * PAGABA sin cuenta, porque las tres rutas aceptaban `guestOrAuth`. Ahora
   * exigen sesión y contestan **401**, y el token dejó de ser autorización: es
   * una CREDENCIAL que se canjea en `POST /invitations/accept-link`.
   *
   * Así que el link ya no lleva a la mesa: lleva a `JoinMesaScreen`, que
   * conserva el token, empuja al alta si hace falta, canjea, y recién después
   * navega a la mesa **sin `?t=`**.
   *
   * El respaldo en storage no es opcional: el tramo del alta es donde el token
   * se pierde, y perderlo deja a la persona registrada y afuera de la mesa a la
   * que la invitaron — peor que el defecto que se está cerrando.
   *
   * **`useMoneyActor(guestToken)` ya no se llama con el token**, y las ramas de
   * identidad monetaria de invitado (`guest:` en `idempotency.ts:240`) quedan
   * sin call site pero INTACTAS. Es el mismo criterio con el que el emisor dejó
   * `guestOrAuth` en pie con cero call sites: mezclar borrado de código con un
   * cambio de autorización sobre rutas de dinero es cómo se cuelan errores.
   */
  /**
   * UNA decisión por NAVEGACIÓN, no por render (v2.45.0, encontrado por el
   * e2e de la pantalla D bajo paralelismo): cuando el canje termina en
   * terminal, la custodia suelta el token de storage y URL — y este cálculo,
   * re-evaluado en un re-render cualquiera del Shell (la sesión recién
   * seteada tras el alta, por ejemplo), pasaba a `null` y REEMPLAZABA a
   * `JoinMesaScreen` —con su pantalla de rechazo montada— por `MesaScreen`.
   * La persona veía "Mesa liquidada" en vez de "Esta mesa ya cerró": la
   * pantalla equivocada, elegida por una carrera. Afectaba igual a los
   * terminales viejos (403/400). El memo fija la decisión mientras la
   * navegación sea la misma; `route` sólo cambia con hashchange.
   */
  const linkToken = useMemo(
    () => tokenForMesa(route.param ?? '', route.query.get('t')),
    [route],
  );
  // El callback ya fue limpiado antes de React, pero su canje sigue siendo
  // asíncrono. No se monta ningún control de login mientras esa autoridad está
  // en vuelo: un segundo ingreso no puede competir por la sesión visible.
  // AF-GOOGLE-REDIRECT · lo mismo mientras se canjea la vuelta de Google.
  if (facebookCallbackPhase === 'processing' || vueltaGoogle.fase === 'processing') {
    return (
      <div className="login-screen">
        <div className="login-card" role="status" aria-live="polite">
          {t('Un segundo…')}
        </div>
      </div>
    );
  }
  // Recovery es público y una operación ya emitida puede completarse aunque
  // la capability haya caído. Vive antes del guard de sesión y no recibe el
  // token: RecoveryScreen sólo observa el snapshot saneado en memoria.
  if (route.page === 'mas' && route.param === 'confirmar-correo') return <ConfirmarCorreo />;
  if (route.page === 'recovery') return <RecoveryScreen />;

  // AF2 · mientras falte aceptar el paquete legal vigente, la puerta bloquea
  // todo lo demás: sólo «Continuar» o «Cerrar sesión» (decisión 40).
  const puertaCerrada = session && puerta.estado.fase === 'cerrada' ? (
    <PuertaLegal
      // AF-01 · una puerta por par: un par nuevo la monta de cero, sin las
      // casillas que se marcaron sobre el anterior.
      key={claveDelPar(puerta.estado.aceptacion)}
      session={session}
      aceptacion={puerta.estado.aceptacion}
      documentosCambiaron={puerta.documentosCambiaron}
      onAceptada={puerta.abrir}
      onReconsultar={puerta.reconsultar}
      onCerrarSesion={() => { void logout(); }}
    />
  ) : null;

  /**
   * AF-PUERTA-JOIN · el link de invitación también pasa por la puerta. Antes
   * este `return` iba primero y quien llegaba por link se unía a la mesa sin
   * haber aceptado (y con el 428 de AB2 quedaba en «Reintentar»).
   *
   * El token NO se toca: sigue en la ruta y en su custodia. Al aceptar, la
   * puerta se abre, `JoinMesaScreen` se monta de nuevo con el mismo token y
   * canjea, sin pedir el link otra vez. `lista` le dice que no canjee mientras
   * la consulta de esta sesión está en vuelo.
   */
  // AF-USUARIO-ARROBA · la pantalla del @, con la misma mecánica que la legal.
  const arrobaCerrada = session && !puertaCerrada && arroba.estado.fase === 'cerrada' ? (
    <PuertaArroba
      session={session}
      onElegido={arroba.abrir}
      onCerrarSesion={() => { void logout(); }}
    />
  ) : null;

  if (rutaDelEjemplo) return null;
  if (route.page === 'mesa' && route.param && linkToken) {
    if (puertaCerrada) return puertaCerrada;
    if (arrobaCerrada) return arrobaCerrada;
    return (
      <JoinMesaScreen
        key={route.param}
        code={route.param}
        token={linkToken}
        puertaLista={puerta.lista && arroba.lista}
        onRequiereAceptacion={puerta.reconsultar}
        onRequiereArroba={arroba.reconsultar}
        onIngreso={alIngresarPorLink}
      />
    );
  }

  // AF-VERSION-NUEVA · este ingreso (no el del link de mesa) puede recargar una
  // pestaña vieja si hay una versión publicada más nueva.
  // AF-LINK-DE-INVITACION · D252 · el link de invitación abre el alta y guarda el código.
  if (!session && route.page === 'invitacion') return <InvitacionSinSesion codigo={route.param} />;
  if (!session) return <LoginScreen recargaPorVersion />;

  if (puertaCerrada) return puertaCerrada;
  if (arrobaCerrada) return arrobaCerrada;

  // Sin copy y sin pantalla: el efecto de arriba ya está redirigiendo.
  if (rutaDelRielSaldo) return null;
  if (rutaCortada) return null;
  if (rutaDeViajes) return null;

  const screen = (() => {
    switch (route.page) {
      case 'home':
        return <HomeScreen />;
      case 'mesas':
        return <MesasScreen />;
      case 'scan':
        // AF-VIAJES · `/scan/<viaje>`: la cámara de siempre, para un ticket del
        // viaje. Sin la capacidad, el parámetro se ignora (como hoy).
        return route.param && capacidadViajes === 'encendida'
          ? <CreateMesaFlow key={`viaje:${route.param}`} viajeId={route.param} />
          : <CreateMesaFlow />;
      case 'mesa':
        return route.param ? <MesaScreen key={route.param} code={route.param} avisoDeIngreso={avisoDeIngreso} /> : <MesasScreen />;
      /**
       * §1.9 · paso 6 · **la ruta VIVE, la pantalla se retiró.**
       *
       * `CuentaScreen` ya no existe, pero `case 'cuenta'` no se puede borrar:
       * quedan **DIEZ call sites durmientes que alcanzan esta ruta**,
       * preservados por ratificación. Sin `case`, cualquiera de ellos dejaría la
       * app **en blanco** si llegara a alcanzarse.
       *
       * 🔴 **Son diez y no ocho, y la diferencia importa por CÓMO se buscan:**
       *
       *  - **ocho `navigate('cuenta')`** — `TopupScreen` ×5, `TransferScreen` ×1,
       *    `HomeScreen` ×2 dentro de bloques `walletRailEnabled`;
       *  - **más dos `goBack('cuenta')`** — `TopupScreen:237` y
       *    `TransferScreen:126`.
       *
       * `goBack(fallback)` **llama a `navigate(fallback)`** cuando no hay
       * historial propio (`router.ts:150`), y eso no es un caso exótico: es lo
       * que pasa con quien entra en frío a esa URL. O sea que un `grep` de
       * `navigate('cuenta')` —el que invita a hacer la redacción anterior de
       * este comentario— **no ve dos de los diez caminos**.
       *
       * Se probó la salida elegante —sacar `'cuenta'` de la unión `Page` para
       * que el compilador obligue— y se **descartó**: exigiría editar los diez
       * call sites, o sea reinterpretar navegación durmiente. **La ratificación
       * pesa más que la elegancia del compilador.**
       *
       * Aterriza en `TarjetasScreen` y no en Inicio porque es lo que más se
       * parece a lo que esos call sites querían: la gestión de tarjetas era la
       * mitad card-only de la Cuenta vieja, y es la que se conserva.
       */
      case 'cuenta':
      // §1.11 · las tres que lanzan las pestañas de Inicio. Son de PRIMER
      // NIVEL: cada una con su ruta, no colgadas de un parámetro de `cuenta`.
      case 'tarjetas':
        return <TarjetasScreen />;
      case 'pagos':
        return <PagosScreen />;
      case 'estadisticas':
        return <EstadisticasScreen />;
      case 'restaurantes':
        return <TusRestaurantesScreen />;
      case 'platos':
        return <QueComesScreen />;
      case 'evolucion':
        return <EvolucionScreen />;
      case 'cargar':
        return <TopupScreen />;
      case 'transferir':
        return <TransferScreen preselectPaymeId={route.param ?? undefined} />;
      /**
       * §1.9 · Amigos, Grupos y Solicitudes son UNA pantalla con tres pestañas.
       * `grupos` se retiró de `PAGES` en el mismo commit: tenía un solo call
       * site —las pestañas viejas— y cero `navigate('grupos')` durmientes, así
       * que el compilador encontró todo. Es el caso de `perfil`, no el de
       * `cuenta`.
       */
      case 'amigos':
        return <SocialScreen />;
      case 'mas':
        return <MasScreen />;
      case 'avisos':
        return <AvisosScreen />;
      case 'notificaciones':
        return <NotificacionesScreen />;
      // AF-VIAJES · D242 · sólo con la capacidad (arriba `rutaDeViajes`).
      case 'viajes':
        return <ViajesScreen key={route.param ?? 'abiertos'} estado={route.param === 'cerrados' ? 'cerrados' : 'abiertos'} />;
      case 'viaje-nuevo':
        return <CrearViajeScreen />;
      case 'viaje':
        return route.param ? <ViajeScreen key={route.param} viajeId={route.param} /> : <ViajesScreen estado="abiertos" />;
      case 'viaje-ticket-nuevo':
        return route.param ? <TicketNuevoScreen key={route.param} viajeId={route.param} /> : <ViajesScreen estado="abiertos" />;
      case 'viaje-ticket': {
        const ticket = leerParametroDeTicket(route.param);
        return ticket
          ? <TicketScreen key={route.param} viajeId={ticket.viajeId} ticketId={ticket.ticketId} />
          : <ViajesScreen estado="abiertos" />;
      }
      case 'viaje-balance':
        return route.param ? <BalanceScreen key={route.param} viajeId={route.param} /> : <ViajesScreen estado="abiertos" />;
      case 'viaje-cerrado':
        return route.param ? <ViajeCerradoScreen key={route.param} viajeId={route.param} /> : <ViajesScreen estado="cerrados" />;
      // D244/D245 · la carga manual de un gasto del viaje.
      case 'viaje-gasto':
        return route.param ? <CargaManualScreen key={route.param} viajeId={route.param} /> : <ViajesScreen estado="abiertos" />;
      // D290 · el pizarrón de notas, y el apartado de otro (`<viaje>.<miembro>`). La clave es el viaje: ir y volver
      // entre el pizarrón y un apartado no lo vuelve a pedir.
      case 'viaje-notas': {
        const notas = leerParametroDeNotas(route.param);
        return notas
          ? <NotasScreen key={notas.viajeId} viajeId={notas.viajeId} miembroId={notas.miembroId} />
          : <ViajesScreen estado="abiertos" />;
      }
      // D252 · con sesión, el link de invitación no cambia nada: lleva a Amigos.
      case 'invitacion':
        return <InvitacionConSesion />;
      /**
       * **El guard real es el `never`, no el `default`.**
       *
       * Si mañana alguien agrega una página a `PAGES` y se olvida del `case`,
       * `route.page` **no estrecha a `never` y el build revienta**. No es un
       * test que haya que acordarse de correr: es **imposible de shipear**.
       *
       * El `return` es la red de runtime, y hoy es **inalcanzable** — hay que
       * decir cuál de las dos es, no suponerlo:
       *
       * > `parseHash` valida el hash contra `VALID_PAGES` antes del cast, y
       * > desde este commit ese `Set` se construye de `PAGES`, de donde se
       * > deriva `PageId`. Así que el `default` está muerto **porque** existen
       * > esos dos cambios. Antes de ellos estaba **vivo**: el cast era sin
       * > chequeo y una entrada del `Set` que no estuviera en la unión llegaba
       * > acá sin `case` y dejaba la pantalla en blanco.
       *
       * Se conserva igual. Una red que hoy nadie pisa cuesta tres líneas, y es
       * lo único que separa un `case` faltante de una app en blanco si alguna
       * de las dos garantías de arriba se afloja.
       */
      default: {
        const paginaNoCubierta: never = route.page;
        void paginaNoCubierta;
        return <HomeScreen />;
      }
    }
  })();

  /**
   * **`showNav` y `BottomNav` ya no existen.** §1.9 · paso 3 terminó: las cuatro
   * pantallas que quedaban —Perfil, Amigos, Grupos y Cuenta— montan
   * `AppBottomBar` ellas mismas, igual que Inicio, Escanear, la mesa, Avisos y
   * las tres de §1.11.
   *
   * Cada conversión fue montar la barra nueva **y** salir de esta lista en el
   * mismo commit. La mitad de eso deja las dos barras conviviendo, superpuestas
   * — y ninguna de las dos mitades falla con un error: falla con una pantalla
   * que se ve mal, que es lo que no ve un test que no mire.
   *
   * `App` vuelve a montar sólo la pantalla. **Qué barra lleva una pantalla es
   * decisión de la pantalla**, que es donde el spec la pone: la posición del
   * círculo central cambia según dónde estás, y eso `App` no lo sabe.
   */
  return <GuiaProvider key={`${session.principal_id}:${session.family_id}`} pagina={route.page} param={route.param} principal={session.principal_id} habilitada={puerta.lista && puerta.estado.fase === 'abierta' && arroba.lista && arroba.estado.fase === 'abierta'}>{screen}</GuiaProvider>;
}

export default function App() {
  useEffect(sincronizarFranja, []);
  return (
    <RegionProvider>
      <AuthProvider>
        <ToastProvider>
          <div className="app">
            {/* AF-CARTEL-VERSION-NUEVA · decisión 125 · con sesión, arriba y en el
                flujo: empuja la pantalla, no la tapa. */}
            <CartelVersionNueva />
            <Shell />
            {/* D276-1 · «¿Para qué viaje?»: la abre la cámara de Nueva con dos viajes que cubren hoy. */}
            <HojaParaQueViajeEnLaApp />
          </div>
        </ToastProvider>
      </AuthProvider>
    </RegionProvider>
  );
}
