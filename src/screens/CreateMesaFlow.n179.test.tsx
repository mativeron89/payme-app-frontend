import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../api/http';
import {
  NotaErrorRestaurante, rechazoPorPlatos, superaLimiteDePlatos, errorRestaurante, iniciarCargaQR, ocrFailureIssue,
  rechazoLocalDeImagen, resolverRestauranteTicket, ticketOpeningRoute,
} from './CreateMesaFlow';
import { EN } from '../i18n/en';

describe('n179 · apertura desde ticket sin QR', () => {
  it('resolver el restaurante no crea nada hasta el CTA de la persona', () => {
    expect(ticketOpeningRoute({
      userAction: false,
      restaurantReady: true,
      recordOnly: true,
      moneyEnabled: false,
    })).toBe('wait_for_user');
  });

  it('un registro privado abre sólo en modo record-only sin dinero', () => {
    expect(ticketOpeningRoute({
      userAction: true,
      restaurantReady: true,
      recordOnly: true,
      moneyEnabled: false,
    })).toBe('create_without_money');
    expect(ticketOpeningRoute({
      userAction: true,
      restaurantReady: true,
      recordOnly: true,
      moneyEnabled: true,
    })).toBe('record_only_blocked');
  });

  it('un restaurante público conserva garantía y una resolución pendiente no avanza', () => {
    expect(ticketOpeningRoute({
      userAction: true,
      restaurantReady: true,
      recordOnly: false,
      moneyEnabled: true,
    })).toBe('guarantee');
    expect(ticketOpeningRoute({
      userAction: true,
      restaurantReady: false,
      recordOnly: false,
      moneyEnabled: false,
    })).toBe('resolving_restaurant');
  });

  it('distingue los dos rechazos presupuestarios sin degradarlos a éxito vacío', () => {
    expect(ocrFailureIssue('ocr_monthly_budget_exhausted', 429)).toBe('budget_exhausted');
    expect(ocrFailureIssue('ocr_budget_unavailable', 503)).toBe('budget_unavailable');
    expect(ocrFailureIssue('ocr_monthly_budget_exhausted', 503)).toBe('ocr');
    expect(ocrFailureIssue('ocr_budget_unavailable', 429)).toBe('ocr');
  });
});

describe('D484 · D486 · las fotos de un ticket largo, juntas', () => {
  it('`pages_too_large` (413) y `too_many_pages` (400) son «partes_pesadas», no «la foto pesa más de 8 MB»', () => {
    expect(ocrFailureIssue('pages_too_large', 413)).toBe('partes_pesadas');
    expect(ocrFailureIssue('too_many_pages', 400)).toBe('partes_pesadas');
    expect(ocrFailureIssue('image_too_large', 413)).toBe('too_large');
  });
});

describe('n81 · foto de ticket demasiado pequeña', () => {
  it('el 422 del dueño con su código es «too_small»; otro 422 u otro código, no', () => {
    expect(ocrFailureIssue('ticket_image_too_small', 422)).toBe('too_small');
    expect(ocrFailureIssue('ticket_image_too_small', 400)).toBe('ocr');
    expect(ocrFailureIssue('otra_cosa', 422)).toBe('ocr');
  });

  it('el rechazo local usa el piso del dueño sólo si vino', () => {
    const MAX = 8 * 1024 * 1024;
    expect(rechazoLocalDeImagen(5000, MAX, 10240)).toBe('too_small');
    expect(rechazoLocalDeImagen(10240, MAX, 10240)).toBeNull();
    expect(rechazoLocalDeImagen(MAX + 1, MAX, 10240)).toBe('too_large');
    // 🔴 Sin piso publicado: una foto chica se sube y decide el 422, como antes.
    expect(rechazoLocalDeImagen(5000, MAX, null)).toBeNull();
    expect(rechazoLocalDeImagen(MAX + 1, MAX, null)).toBe('too_large');
  });

  it('las dos oraciones tienen su traducción en el diccionario EN', () => {
    expect(EN['La foto es demasiado pequeña para leer el ticket.']).toBe('The photo is too small to read the receipt.');
    expect(EN['Toma otra más cerca, con buena luz y sin recortarla.']).toBe('Take another one closer, in good light, without cropping it.');
  });
});

describe('Crear mesa · sólo el 404 confirma que falta el restaurante', () => {
  const t = (texto: string) => texto;

  it('la cámara anuncia la nota del restaurante como alerta', () => {
    const mensaje = errorRestaurante(new TypeError(), t);
    const html = renderToStaticMarkup(<NotaErrorRestaurante mensaje={mensaje} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain(mensaje);
  });

  it('reserva el mensaje de ausencia para el 404', () => {
    expect(errorRestaurante(new HttpError(404, null), t)).toBe('No encontramos ese restaurante.');
  });

  it.each([new TypeError('red'), new HttpError(403, null), new HttpError(503, null)])(
    'ofrece otro intento ante %s', error => {
      expect(errorRestaurante(error, t)).toBe('No pudimos conectar. Prueba de nuevo.');
    },
  );
});

function diferida<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}

const actual = { restaurant: { id: 'B', name: 'Local B', address: null, category: 'prueba' } };
const t = (texto: string) => texto;

describe('Restaurante del QR · Continuar', () => {
  const espera = 'Identificando el restaurante… prueba de nuevo en un momento.';
  const red = 'No pudimos conectar. Prueba de nuevo.';

  it.each([new TypeError('red'), new HttpError(403, null), new HttpError(503, null)])(
    'vuelve a pedir una sola vez tras %s y limpia el aviso al recuperar el restaurante',
    async error => {
      const segundo = diferida<typeof actual>();
      const pedir = vi.fn(() => segundo.promesa).mockRejectedValueOnce(error);
      const guardar = vi.fn();
      const avisar = vi.fn();
      const carga = iniciarCargaQR(pedir, guardar, avisar, t);
      await Promise.resolve();
      expect(avisar).toHaveBeenLastCalledWith(red);
      expect(pedir).toHaveBeenCalledTimes(1);
      carga.continuar();
      expect(pedir).toHaveBeenCalledTimes(2);
      expect(avisar).toHaveBeenLastCalledWith(espera);
      carga.continuar();
      expect(pedir).toHaveBeenCalledTimes(2);
      expect(guardar).not.toHaveBeenCalled();
      segundo.resolver(actual);
      await segundo.promesa;
      expect(guardar).toHaveBeenCalledExactlyOnceWith(actual.restaurant);
      expect(avisar).toHaveBeenLastCalledWith(null);
      carga.continuar();
      expect(pedir).toHaveBeenCalledTimes(2);
    },
  );

  it('no repite una carga inicial pendiente ni vuelve a pedir en un 404', async () => {
    const primera = diferida<typeof actual>();
    const pedir = vi.fn(() => primera.promesa);
    const avisar = vi.fn();
    const carga = iniciarCargaQR(pedir, vi.fn(), avisar, t);
    carga.continuar();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(avisar).toHaveBeenLastCalledWith(espera);
    primera.rechazar(new HttpError(404, null));
    await Promise.resolve();
    carga.continuar();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(avisar).toHaveBeenLastCalledWith('No encontramos ese restaurante.');
  });

  it('otro corte permite volver a intentar y un 404 posterior detiene los pedidos', async () => {
    const pedir = vi.fn(async () => actual)
      .mockRejectedValueOnce(new TypeError()).mockRejectedValueOnce(new TypeError())
      .mockRejectedValueOnce(new HttpError(404, null));
    const avisar = vi.fn();
    const carga = iniciarCargaQR(pedir, vi.fn(), avisar, t);
    await Promise.resolve();
    carga.continuar();
    await Promise.resolve();
    expect(avisar).toHaveBeenLastCalledWith(red);
    carga.continuar();
    await Promise.resolve();
    carga.continuar();
    expect(pedir).toHaveBeenCalledTimes(3);
    expect(avisar).toHaveBeenLastCalledWith('No encontramos ese restaurante.');
  });

  it.each(['éxito', 'error'])('descarta el %s tardío del reintento de otro QR', async resultado => {
    const tarde = diferida<typeof actual>();
    const guardar = vi.fn();
    const avisar = vi.fn();
    const pedir = vi.fn(() => tarde.promesa).mockRejectedValueOnce(new TypeError());
    const anterior = iniciarCargaQR(pedir, guardar, avisar, t);
    await Promise.resolve();
    anterior.continuar();
    expect(pedir).toHaveBeenCalledTimes(2);
    anterior.cancelar();
    iniciarCargaQR(async () => actual, guardar, avisar, t);
    await Promise.resolve();
    avisar.mockClear();
    if (resultado === 'error') tarde.rechazar(new HttpError(404, null));
    else tarde.resolver({ restaurant: { ...actual.restaurant, id: 'A' } });
    await Promise.resolve();
    expect(guardar).toHaveBeenCalledExactlyOnceWith(actual.restaurant);
    expect(avisar).not.toHaveBeenCalled();
  });
});

describe('resolveRestaurant · resoluciones cruzadas del ticket', () => {
  it.each(['éxito', 'error'])('el %s desplazado no cambia el restaurante ni el aviso vigente', async resultado => {
    const ref = { current: null };
    const guardar = vi.fn();
    const privado = vi.fn();
    const avisar = vi.fn();
    const tarde = diferida<typeof actual & { record_only: boolean }>();
    const acciones = { setRestaurant: guardar, setRestaurantRecordOnly: privado, setRestaurantError: avisar, t };
    const sessionId = 'sesión';
    const primera = resolverRestauranteTicket(ref, { sessionId, fingerprint: 'A' }, () => tarde.promesa, acciones);
    const segunda = resolverRestauranteTicket(
      ref, { sessionId, fingerprint: 'B' }, async () => ({ ...actual, record_only: true }), acciones,
    );
    await segunda;
    avisar.mockClear();
    if (resultado === 'error') {
      const error = new HttpError(404, null);
      tarde.rechazar(error);
      await expect(primera).rejects.toBe(error);
    } else {
      tarde.resolver({ restaurant: { ...actual.restaurant, id: 'A' }, record_only: false });
      await primera;
    }
    expect(avisar).not.toHaveBeenCalled();
    expect(ref.current).toMatchObject({ promise: segunda });
    expect(guardar).toHaveBeenCalledExactlyOnceWith(actual.restaurant);
    expect(privado).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('D1273 · límites de la mesa', () => {
  it('sólo el 429 del cupo diario tiene salida exclusiva a la carga manual', () => {
    expect(ocrFailureIssue('ocr_daily_quota_exhausted', 429)).toBe('daily_quota');
    expect(ocrFailureIssue('ocr_daily_quota_exhausted', 503)).toBe('ocr');
    expect(ocrFailureIssue('too_many_requests', 429)).toBe('ocr');
  });
  it('cuenta las unidades que se envían, incluso en dos filas', () => {
    expect(superaLimiteDePlatos([{ quantity: 50 }, { quantity: 50 }])).toBe(false);
    expect(superaLimiteDePlatos([{ quantity: 50 }, { quantity: 51 }])).toBe(true);
    expect(superaLimiteDePlatos(Array.from({ length: 101 }, () => ({ quantity: 1 })))).toBe(true);
  });
  it('reconoce el máximo del arreglo, sin confundirlo con otra validación', () => {
    const message = 'Array must contain at most 100 element(s)';
    const issues = [{ path: 'items', message }];
    expect(rechazoPorPlatos(400, 'validation_error', { issues })).toBe(true);
    expect(rechazoPorPlatos(400, 'validation_error', { issues: [{ path: 'items.0.name', message }] })).toBe(false);
    expect(rechazoPorPlatos(400, 'validation_error', { issues: [{ path: 'items', message: 'Required' }] })).toBe(false);
    expect(rechazoPorPlatos(400, 'validation_error', {})).toBe(false);
    expect(rechazoPorPlatos(500, 'validation_error', { issues })).toBe(false);
    expect(rechazoPorPlatos(400, 'otro', { issues })).toBe(false);
  });
});
