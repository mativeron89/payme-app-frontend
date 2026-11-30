import { describe, expect, it } from 'vitest';
import inicio from './HomeScreen.tsx?raw';
import mesas from './MesasScreen.tsx?raw';

describe('C332 · Unirme con código y la memoria de Mesas', () => {
  it('Inicio importa y monta la burbuja una sola vez', () => {
    expect(inicio).toContain("import { UnirmeConCodigo } from '../components/UnirmeConCodigo'");
    expect(inicio.match(/<UnirmeConCodigo\s*\/>/g)).toHaveLength(1);
  });

  it('Mesas no importa ni monta la burbuja', () => {
    expect(mesas).not.toContain('UnirmeConCodigo');
  });

  it('el estado de los meses no se escribe en almacenamiento persistente', () => {
    expect(mesas).not.toMatch(/\b(localStorage|sessionStorage|indexedDB)\b/);
  });
});
