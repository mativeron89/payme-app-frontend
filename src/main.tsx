import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PublicApp } from './public/PublicApp';
import { resolverRutaPublica, type RutaPublica } from './public/publicRoute';
import { retirarSplash } from './splash';
import './styles/global.css';
import './styles/crear-cuenta.css';
import './styles/ux-ui-hojas.css';

/**
 * 🔴 SENTINELA DEL ÁRBOL SERVIDO (P2-02). Lo inyecta `vite.config.ts`. Existe
 * para que una corrida de e2e pueda AFIRMAR contra qué código corrió, en vez
 * de suponerlo: si alguien reactiva la reutilización de servidores, un
 * servidor de otro árbol se delata acá en vez de pasar en verde.
 * No es dato de producto ni sale a ninguna red: es un string en `window`.
 */
declare const __ARBOL_SERVIDO__: string;
(window as unknown as { __ARBOL_SERVIDO__?: string }).__ARBOL_SERVIDO__ =
  typeof __ARBOL_SERVIDO__ === 'string' ? __ARBOL_SERVIDO__ : 'desconocido';

/**
 * 🔴 APP-FE-META-PUBLIC-COMPLIANCE-01 · LA RUTA SE DECIDE ANTES DE QUE EXISTA
 * EL GRAFO PRIVADO, Y ESO ES LO QUE OBLIGA A LOS `import()` DE ABAJO.
 *
 * `/privacy` y `/facebook-data-deletion/<code>` las abre gente sin cuenta, y en
 * la segunda **el pathname lleva un `confirmation_code` de terceros**. Esas dos
 * rutas tienen prohibido leer o escribir sesión, cookies y `localStorage`.
 *
 * ⚠️ **Una versión anterior importaba `App` y los tres bootstraps de forma
 * ESTÁTICA, y era insuficiente aunque la rama pública no los ejecutara.** Los
 * `import` estáticos están izados: el grafo privado se EVALÚA igual antes de
 * que corra la primera línea de este archivo, y ese grafo llega hasta un
 * `localStorage.getItem()` de inicialización. O sea que abrir `/privacy` ya
 * tocaba storage, sin que ninguna línea de la rama pública lo pidiera. Lo
 * encontró la auditoría diferencial de Codex.
 *
 * Por eso arriba sólo entran React, los estilos y los módulos públicos —todos
 * sin sesión—, y `App`, `IdiomaProvider` y los tres bootstraps se cargan con
 * `import()` **dentro** de la rama privada. La rama pública no los baja, no los
 * evalúa y no los monta.
 *
 * Las dos funciones se declaran abajo y se llaman acá arriba: `function` se iza,
 * y así el orden del texto sigue siendo el que las guardas de recovery,
 * Facebook e invitación miden por posición.
 */
const rutaPublica = resolverRutaPublica(window.location.pathname);

if (!rutaPublica) {
  void arrancarPrivada();
} else {
  montarSuperficiePublica(rutaPublica);
}

/**
 * La app del comensal. Todo su grafo entra por `import()`, así que ninguna de
 * estas líneas se evalúa en una ruta pública.
 */
async function arrancarPrivada(): Promise<void> {
  const [googleVincular, googleRedirect, googleAlta, recovery, facebook, invitacion, idioma, app, instalar, appDeInicio, teclado] = await Promise.all([
    import('./api/googleVincularRedirect'),
    import('./api/googleRedirect'),
    import('./api/googleAltaRedirect'),
    import('./api/recoveryFlow'),
    import('./api/facebookAuthFlow'),
    import('./api/signupInvitation'),
    import('./i18n/idioma'),
    import('./App'),
    import('./instalar/agregarAInicio'),
    import('./appDeInicio'),
    import('./tecladoAppDeInicio'),
    import('./styles/ux-ui-sistema.css'),
  ]);
  const { capturarVueltaVincular } = googleVincular;
  const { capturarVueltaGoogleRedirect } = googleRedirect;
  const { capturarVueltaAltaGoogle } = googleAlta;
  const { bootstrapRecoveryTokenCapture } = recovery;
  const { bootstrapFacebookCallbackCapture } = facebook;
  const { bootstrapSignupInvitationCustody } = invitacion;
  const { IdiomaProvider } = idioma;
  const App = app.default;

  // AF-VINCULAR-GOOGLE · la vuelta de «Vincular Google» (`#google_link=listo`, o un
  // error con una ida a vincular vigente) va PRIMERO: los errores comparten
  // fragmento con «Entrar», y sin la marca siguen siendo de la fase 1.
  capturarVueltaVincular();
  // AF-GOOGLE-REDIRECT · la vuelta del ingreso con Google (`#google_redirect=…`)
  // sale del fragmento con replaceState ANTES que nada: antes del router, que
  // si no la convertiría en una ruta, y antes de la primera request.
  capturarVueltaGoogleRedirect();
  // AF-GOOGLE-ALTA-REDIRECT · lo mismo con la vuelta de «Crea tu cuenta»
  // (`#google_signup=…`, decisión 102): el código queda sólo en memoria.
  capturarVueltaAltaGoogle();

  // El recovery token se captura en memoria y se retira de query/fragmento
  // antes de que React pueda renderizar o iniciar cualquier request. Si el
  // navegador no acredita la limpieza física, este bootstrap aborta fail-closed.
  bootstrapRecoveryTokenCapture();
  bootstrapFacebookCallbackCapture();

  // D-FF-1: custodiar y retirar el raw ANTES del primer frame, incluso si ya hay
  // sesión y `LoginScreen` nunca se monta. El listener queda antes que el router.
  bootstrapSignupInvitationCustody();

  // D176 · Chrome avisa una sola vez por carga que se puede instalar
  // (`beforeinstallprompt`): se escucha antes del primer render o se pierde.
  instalar.capturarInstalacion();

  // D179 · E179b · en la app de inicio de iOS la cadena html → body → #root →
  // .app mide 100lvh (el alto de la pantalla), antes del primer render para que
  // no salte. Ver `src/appDeInicio.ts`.
  appDeInicio.marcarAppDeInicio();
  // D182 · con el teclado abierto en la app de inicio de iOS: mide y, si el
  // documento quedó corrido con un campo enfocado, lo vuelve a 0 y mueve el
  // contenedor del campo. Ver `src/tecladoAppDeInicio.ts`.
  teclado.cuidarTeclado();

  const el = document.getElementById('root');
  if (!el) throw new Error('No existe #root');

  /**
   * 🔴 `IdiomaProvider` envuelve TODO, y va acá y no dentro de `App`.
   *
   * `useIdioma()` cae al español si no encuentra proveedor —a propósito: el
   * idioma no es dato crítico y un componente que se cae por su traducción es
   * peor que uno en el idioma equivocado—. **El costo de esa decisión es que
   * olvidarse el proveedor NO rompe nada: la app se ve entera en español y nadie
   * se entera.** Por eso `traduccion.test.ts` verifica que esta línea exista.
   */
  createRoot(el).render(
    <StrictMode>
      <IdiomaProvider>
        <App />
      </IdiomaProvider>
    </StrictMode>,
  );

  // El splash de `index.html` se retira recién cuando hay algo pintado debajo.
  // `render` ENCOLA el commit, no lo ejecuta: retirar en la línea siguiente
  // podría destapar un frame de blanco. El rAF corre después del primer paint.
  requestAnimationFrame(() => retirarSplash());

  // APP-PWA-B2 · el service worker se registra SÓLO desde la app privada, nunca
  // desde las páginas públicas de cumplimiento: esas tienen prohibido dejar
  // estado en el navegador. Entra por `import()` como el resto de este grafo, y
  // `registrarServiceWorker` decide solo si corresponde (build real, no mock).
  void import('./sw/registrar').then(({ registrarServiceWorker }) => {
    registrarServiceWorker({
      mock: import.meta.env.VITE_MOCK === '1',
      produccion: import.meta.env.PROD,
      serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
      readyState: document.readyState,
      alCargar: (hacer) => window.addEventListener('load', hacer, { once: true }),
    });
  });
}

/**
 * Las dos superficies públicas de cumplimiento.
 *
 * 🔴 **SIN `StrictMode`, y es una decisión con motivo, no un olvido.** En
 * desarrollo `StrictMode` monta, desmonta y vuelve a montar, así que cada
 * efecto corre DOS veces: estas páginas harían dos requests por carga contra el
 * endpoint owner. La orden exige exactamente una request inicial por página, y
 * la alternativa —una frontera single-flight— sería un caché que hay que
 * garantizar que no sobreviva como dato viejo. La rama privada lo conserva: ahí
 * la doble invocación sigue siendo útil para cazar efectos impuros.
 */
function montarSuperficiePublica(ruta: RutaPublica): void {
  const el = document.getElementById('root');
  if (!el) throw new Error('No existe #root');

  createRoot(el).render(<PublicApp ruta={ruta} />);

  // La pública también nace debajo del splash y lo retira igual.
  requestAnimationFrame(() => retirarSplash());
}
