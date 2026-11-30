import { describe, expect, it } from 'vitest';
import { MOCK_USER } from '../api/mock/seedData';
import type { StoredSession } from '../api/storage';
import { displayName, primerNombre } from './identity';

const sesion: StoredSession = {
  principal_id: MOCK_USER.id, family_id: 'familia-mock', access_token: '', refresh_token: '',
};

describe('primerNombre · saludo del Inicio', () => {
  it.each([
    ['  Matias   Miguel  ', 'Matias'],
    ['Luz\tMaría', 'Luz'],
    ['Ana', 'Ana'],
    ['  ', null],
  ] as const)('usa sólo la primera palabra de %j', (nombre, esperado) => {
    const usuario = { ...sesion, user: { ...MOCK_USER, first_name: nombre, last_name: 'Ejemplo' } };
    expect(primerNombre(usuario)).toBe(esperado);
    expect(displayName(usuario)).toBe(nombre.trim() || null);
  });

  it('omite el nombre sin sesión o mientras se hidrata una sesión anterior', () => {
    expect(primerNombre(null)).toBeNull();
    expect(primerNombre(sesion)).toBeNull();
  });
});
