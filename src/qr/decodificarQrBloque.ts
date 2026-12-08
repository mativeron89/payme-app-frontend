import { EXP, multiplicar } from './codificarQr';
import { dividir, resolverMagnitudes } from './decodificarQrMagnitudes';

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
  const magnitudes = resolverMagnitudes(potencias, sindromes);
  if (!magnitudes) return null;
  const corregido = [...recibido];
  posiciones.forEach((p, i) => { corregido[p] ^= magnitudes[i]; });
  return sindromes.every((_, i) => evaluar(corregido, EXP[i]) === 0) ? corregido : null;
}
