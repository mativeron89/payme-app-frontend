import { EXP, LOG, multiplicar } from './codificarQr';

const dividir = (a: number, b: number) => a === 0 ? 0 : EXP[255 + LOG[a] - LOG[b]];

/** Coeficientes desde el grado mayor al menor. */
function evaluar(p: number[], x: number): number {
  return p.reduce((valor, coef) => multiplicar(valor, x) ^ coef, 0);
}

/** Decodificación acotada por bloque. El último control vuelve a calcular todos los síndromes. */
export function corregirBloque(recibido: number[], ec: number): number[] | null {
  const sindromes = Array.from({ length: ec }, (_, i) => evaluar(recibido, EXP[i]));
  if (sindromes.every(s => s === 0)) return recibido;
  // Berlekamp–Massey, localizador en orden ascendente.
  let localizador = [1];
  let previo = [1];
  let grado = 0;
  let salto = 1;
  let discrepanciaPrevia = 1;
  for (let n = 0; n < ec; n++) {
    let d = sindromes[n];
    for (let i = 1; i <= grado; i++) d ^= multiplicar(localizador[i] || 0, sindromes[n - i]);
    if (!d) { salto++; continue; }
    const anterior = [...localizador];
    const factor = dividir(d, discrepanciaPrevia);
    for (let i = 0; i < previo.length; i++) {
      localizador[i + salto] = (localizador[i + salto] || 0) ^ multiplicar(factor, previo[i]);
    }
    if (2 * grado <= n) {
      grado = n + 1 - grado;
      previo = anterior;
      discrepanciaPrevia = d;
      salto = 1;
    } else salto++;
  }
  if (!grado || 2 * grado > ec) return null;
  const posiciones: number[] = [];
  const potencias: number[] = [];
  // Buscar raíces sólo en los símbolos del bloque acortado.
  for (let i = 0; i < recibido.length; i++) {
    const potencia = recibido.length - 1 - i;
    if (evaluar(localizador, EXP[potencia]) === 0) {
      posiciones.push(i);
      potencias.push(potencia);
    }
  }
  if (posiciones.length !== grado) return null;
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
  const corregido = [...recibido];
  posiciones.forEach((p, i) => { corregido[p] ^= filas[i][grado]; });
  return sindromes.every((_, i) => evaluar(corregido, EXP[i]) === 0) ? corregido : null;
}
