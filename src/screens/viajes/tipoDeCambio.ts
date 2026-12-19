/** AB 2.229.0 · services/tiposDeCambio.js (5b16ebd5), sólo la tasa, nunca importes. */
const ESCALA = 1000000n;
const MAXIMO = 100000n * ESCALA;

export function micros(texto: unknown): bigint | null {
  if (typeof texto !== 'string' || !/^\d{1,6}(?:\.\d{1,6})?$/.test(texto)) return null;
  const [unidades, decimales = ''] = texto.split('.');
  const valor = BigInt(unidades!) * ESCALA + BigInt(decimales.padEnd(6, '0'));
  return valor > 0n && valor <= MAXIMO ? valor : null;
}

export function decimal(valor: bigint): string {
  const fraccion = String(valor % ESCALA).padStart(6, '0').replace(/0+$/, '');
  return String(valor / ESCALA) + (fraccion ? '.' + fraccion : '');
}

type Lectura = { tasa: string; valor: bigint } | { error: 'vacio' | 'numero' | 'decimales' | 'maximo' };

export function leerTipo(entrada: string): Lectura {
  const texto = entrada.replace(/\s/g, '').replace(/^\$/, '').replace(',', '.');
  if (!texto || /^0+(?:\.0{1,6})?$/.test(texto)) return { error: 'vacio' };
  if (!/^\d+(?:\.\d+)?$/.test(texto)) return { error: 'numero' };
  if (/\.\d{7,}$/.test(texto)) return { error: 'decimales' };
  if (/^\d{7}/.test(texto)) return { error: /^\d{7}/.test(texto.replace(/^0+/, '')) ? 'maximo' : 'numero' };
  const valor = micros(texto);
  if (valor === null) return { error: 'maximo' };
  return { tasa: decimal(valor), valor };
}
