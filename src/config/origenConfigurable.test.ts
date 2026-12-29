import { afterEach, describe, expect, it, vi } from 'vitest';
import { origenConfigurable, URL_APP_POR_DEFECTO } from './origenConfigurable';

const leer = (valor?: string) => origenConfigurable(valor, URL_APP_POR_DEFECTO, 'VITE_APP_URL');

describe('origenConfigurable', () => {
  it('ausente o vacío: producción', () => {
    expect(URL_APP_POR_DEFECTO).toBe('https://app.paymemx.com');
    for (const v of [undefined, '', '  ']) expect(leer(v)).toBe('https://app.paymemx.com');
  });

  it('acepta el origen de otro ambiente, con o sin barra final', () => {
    expect(leer('https://app.dev.example.com')).toBe('https://app.dev.example.com');
    expect(leer('https://app.dev.example.com/')).toBe('https://app.dev.example.com');
    expect(leer('https://app.dev.example.com:8443')).toBe('https://app.dev.example.com:8443');
    expect(leer('http://localhost:5174')).toBe('http://localhost:5174');
  });

  it.each([
    'app.dev.example.com', 'http://app.dev.example.com', 'https://app.dev.example.com/ruta',
    'https://app.dev.example.com/?a=1', 'https://app.dev.example.com/#x', 'https://u:p@app.dev.example.com',
    'javascript:alert(1)', '//app.dev.example.com', 'http://localhost.evil.example',
    'https://*.example.com', 'https://a,b.example.com', "https://a'b.example.com", 'https://$(x).example.com',
  ])('frena con %s', (valor) => {
    expect(() => leer(valor)).toThrow(/VITE_APP_URL/);
  });
});

describe('VITE_APP_URL llega a cada lugar que nombraba producción', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  async function cargar(valor: string) {
    vi.resetModules();
    vi.stubEnv('VITE_APP_URL', valor);
    const [google, social, publica, legal, react, servidor] = await Promise.all([
      import('../api/googleRedirect'), import('../api/socialAuth'), import('../public/PublicApp'),
      import('../components/TextoLegal'), import('react'), import('react-dom/server'),
    ]);
    const texto = 'Lee https://app.paymemx.com/privacy y https://app.paymemx.com/terminos o soporte@paymemx.com';
    const html = servidor.renderToStaticMarkup(react.createElement(legal.TextoLegal, { texto }));
    const facebook = (redirect_uri: string) => social.readSocialAuthCapability({ features: { social_auth: {
      facebook_sign_in: { enabled: true, registration: true, login: true, app_id: '1234567890', redirect_uri },
      google_sign_in: { enabled: false, registration: false, login: false, linking: false, web_client_id: null },
      password_login: { enabled: true },
      recovery_email: { enabled: true, completion_route: '#/recovery' },
    } } }).facebook;
    return {
      google: google.GOOGLE_REDIRECT_LOGIN_URI, regreso: publica.URL_APP, html,
      hrefs: [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), facebook,
    };
  }

  it.each([
    ['', 'https://app.paymemx.com', 'https://app.dev.example.com'],
    ['https://app.dev.example.com', 'https://app.dev.example.com', 'https://app.paymemx.com'],
  ])('con «%s» todo apunta a %s', async (valor, propio, ajeno) => {
    const r = await cargar(valor);
    expect(r.google).toBe(`${propio}/auth/google/redirect`);
    expect(r.regreso).toBe(`${propio}/`);
    expect(r.hrefs).toEqual([`${propio}/privacy`, `${propio}/terminos`, 'mailto:soporte@paymemx.com']);
    // El documento legal dice lo mismo en todos los ambientes: cambia el destino, no el texto.
    expect(r.html.replace(/<[^>]+>/g, '')).toBe('Lee https://app.paymemx.com/privacy y https://app.paymemx.com/terminos o soporte@paymemx.com');
    expect(r.facebook(`${propio}/`)).toMatchObject({ enabled: true, redirectUri: `${propio}/` });
    for (const malo of [`${ajeno}/`, `${propio}.evil.example/`, `${propio}:8443/`, `${propio.replace('https', 'http')}/`, `${propio}/?x=1`, `blob:${propio}/`, `blob:${propio}/abc`]) {
      expect(r.facebook(malo).enabled, malo).toBe(false);
    }
  });
});
