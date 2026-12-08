import { EXP, LOG, multiplicar } from './codificarQr';

export const dividir = (a: number, b: number) => a === 0 ? 0 : EXP[255 + LOG[a] - LOG[b]];

/** Resuelve el sistema de Vandermonde para las posiciones localizadas. */
export function resolverMagnitudes(potencias: number[], sindromes: number[]): number[] | null {
  const grado = potencias.length;
  // S_j = suma de magnitud_i * alfa^(j * potencia_i).
  const filas = Array.from({ length: grado }, (_, j) =>
    [...potencias.map(p => EXP[(p * j) % 255]), sindromes[j]]);
  for (let i = 0; i < grado; i++) {
    const pivote = filas.findIndex((fila, j) => j >= i && fila[i] !== 0);
    if (pivote < 0) return null;
    [filas[i], filas[pivote]] = [filas[pivote], filas[i]];
    const escala = filas[i][i];
    for (let k = i; k <= grado; k++) filas[i][k] = dividir(filas[i][k], escala);
    for (let j = 0; j < grado; j++) {
      if (j === i) continue;
      const coef = filas[j][i];
      for (let k = i; k <= grado; k++) filas[j][k] ^= multiplicar(coef, filas[i][k]);
    }
  }
  return filas.map(fila => fila[grado]);
}
