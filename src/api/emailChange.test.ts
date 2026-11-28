import { afterEach, expect, it, vi } from 'vitest';
import type { StoredSession } from './storage';
import { httpPublicRequest, httpRequest } from './http';
import { api } from './index';

vi.hoisted(() => vi.stubEnv('VITE_MOCK', '0'));
vi.mock('./http', async (original) => ({
  ...await original<typeof import('./http')>(),
  httpRequest: vi.fn(),
  httpPublicRequest: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

it('el pedido fija la sesión y sólo acepta un acuse positivo del dueño', async () => {
  const session: StoredSession = {
    family_id: 'familia', principal_id: 'cuenta',
    access_token: ['acceso', 'ejemplo'].join('-'), refresh_token: ['rotar', 'ejemplo'].join('-'),
  };
  const clave = ['solo', 'prueba'].join('-');
  const email = 'destino@example.invalid';
  vi.mocked(httpRequest).mockResolvedValueOnce({ accepted: true }).mockResolvedValueOnce({ accepted: false });
  await expect(api.requestEmailChange(email, clave, session)).resolves.toBeUndefined();
  expect(httpRequest).toHaveBeenCalledWith('POST', '/account/me/email-change', {
    new_email: email, current_password: clave,
  }, session);
  await expect(api.requestEmailChange(email, clave, session)).rejects.toThrow('email_change_response_malformed');
  expect(httpPublicRequest).not.toHaveBeenCalled();
});

it('la confirmación usa el transporte público y comprueba el resultado del servidor', async () => {
  const valor = 'z'.repeat(43);
  vi.mocked(httpPublicRequest).mockResolvedValueOnce({ confirmed: true }).mockResolvedValueOnce({ accepted: true });
  await expect(api.confirmEmailChange(valor)).resolves.toBeUndefined();
  expect(httpPublicRequest).toHaveBeenCalledWith('POST', '/account/email-change/confirm', { token: valor });
  await expect(api.confirmEmailChange(valor)).rejects.toThrow('email_change_response_malformed');
  expect(httpRequest).not.toHaveBeenCalled();
});
