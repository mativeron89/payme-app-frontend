import { expect, it } from 'vitest';
import { elegirPais, sinDestino } from './SelectorDeMoneda';

it.each([['crear', sinDestino], ['configurar', { destino_pais: 'MX', moneda: 'MXN' }]] as const)(
  '%s · Francia elige euros y respeta la selección manual al cambiar de país', (_, inicial) => {
    const francia = elegirPais(inicial, 'FR', false);
    expect(francia).toEqual({ destino_pais: 'FR', moneda: 'EUR' });
    expect(elegirPais(francia, 'JP', false).moneda).toBe('JPY');
    expect(elegirPais({ ...francia, moneda: 'USD' }, 'JP', true)).toEqual({ destino_pais: 'JP', moneda: 'USD' });
  },
);
