import { describe, expect, it } from 'vitest';
import inicio from './HomeScreen.tsx?raw';
import mesas from './MesasScreen.tsx?raw';

describe('C332 · Unirme con código y la memoria de Mesas', () => {
  it('D1171 · los accesos se montan una sola vez y sólo se muestran en Pago', () => {
    expect(inicio).toContain("import { UnirmeConCodigo } from '../components/UnirmeConCodigo'");
    expect(inicio).toMatch(/<div className="launch-pair home-tab-panel home-accesos-mesa" hidden=\{tab !== 'cuenta'\}>\s*<UnirmeConCodigo\s*\/>\s*<EscanearQrDeMesa\s*\/>\s*<\/div>/);
    expect(inicio.match(/<EscanearQrDeMesa\s*\/>/g)).toHaveLength(1);
    expect(inicio.match(/<UnirmeConCodigo\s*\/>/g)).toHaveLength(1);
  });

  it('Mesas no importa ni monta la burbuja', () => {
    expect(mesas).not.toContain('UnirmeConCodigo');
  });

  it('el estado de los meses no se escribe en almacenamiento persistente', () => {
    expect(mesas).not.toMatch(/\b(localStorage|sessionStorage|indexedDB)\b/);
  });

  it('las elecciones del mes se guardan y se recuperan con la memoria de la cuenta', () => {
    expect(mesas).toMatch(/const memoriaDeMeses\s*=\s*new MemoriaDeCuenta\b/);
    expect(mesas).toContain('memoriaDeMeses.leer()');
    expect(mesas).toContain('memoriaDeMeses.guardar(siguientes)');
  });
});
