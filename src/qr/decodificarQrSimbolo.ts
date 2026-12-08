import { bitsDeVersion, lienzoConFunciones, MASCARAS, posicionesDeDatos, VERSION_MAXIMA } from './codificarQr';
import { corregirBloque } from './decodificarQrBloque';

// ISO 18004 tabla 9. Filas según los bits de nivel del formato: M, L, H, Q.
const EC = [
  [10,16,26,18,24,16,18,22,22,26], [7,10,15,20,26,18,20,24,30,18],
  [17,28,22,16,22,28,26,26,24,28], [13,22,18,26,18,24,18,22,20,24],
];
const BLOQUES = [
  [1,1,1,2,2,4,4,4,5,5], [1,1,1,1,1,2,2,2,2,4],
  [1,1,2,4,4,4,5,6,8,8], [1,1,2,2,4,4,6,6,8,8],
];

function distancia(a: number, b: number) {
  let bits = a ^ b;
  let n = 0;
  while (bits) { bits &= bits - 1; n++; }
  return n;
}

/** Cada copia BCH corrige hasta tres bits. Dos copias válidas discordantes se rechazan. */
function leerFormato(m: boolean[][]): number | null {
  const n = m.length;
  let a = 0, b = 0;
  for (let i = 0; i < 15; i++) {
    const fila = i < 6 ? i : i === 6 ? 7 : 8;
    const col = i < 8 ? 8 : i === 8 ? 7 : 14 - i;
    if (m[fila][col]) a |= 1 << i;
    if (i < 8 ? m[8][n - 1 - i] : m[n - 15 + i][8]) b |= 1 << i;
  }
  const posibles: number[] = [];
  for (let dato = 0; dato < 32; dato++) {
    let resto = dato;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const patron = ((dato << 10) | resto) ^ 0x5412;
    if (Math.min(distancia(a, patron), distancia(b, patron)) <= 3) posibles.push(dato);
  }
  return posibles.length === 1 ? posibles[0] : null;
}

function coincideVersion(m: boolean[][], v: number) {
  if (v < 7) return true;
  let a = 0, b = 0;
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(i / 3), y = m.length - 11 + i % 3;
    if (m[x][y]) a |= 1 << i;
    if (m[y][x]) b |= 1 << i;
  }
  return Math.min(distancia(a, bitsDeVersion(v)), distancia(b, bitsDeVersion(v))) <= 3;
}

const ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function leerSegmentos(datos: number[], version: number): string | null {
  let posicion = 0;
  const tomar = (n: number) => {
    if (posicion + n > datos.length * 8) throw new RangeError();
    let valor = 0;
    for (let i = 0; i < n; i++, posicion++) valor = (valor << 1) | ((datos[posicion >> 3] >> (7 - posicion % 8)) & 1);
    return valor;
  };
  let texto = '';
  try {
    while (posicion + 4 <= datos.length * 8) {
      const modo = tomar(4);
      if (!modo) break;
      const grande = version >= 10;
      if (modo === 4) {
        const n = tomar(grande ? 16 : 8);
        const bytes = Uint8Array.from({ length: n }, () => tomar(8));
        texto += new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } else if (modo === 1) {
        let n = tomar(grande ? 12 : 10);
        while (n > 0) {
          const largo = Math.min(n, 3);
          const valor = tomar([0, 4, 7, 10][largo]);
          if (valor >= 10 ** largo) return null;
          texto += String(valor).padStart(largo, '0');
          n -= largo;
        }
      } else if (modo === 2) {
        let n = tomar(grande ? 11 : 9);
        while (n >= 2) {
          const valor = tomar(11);
          if (valor >= 45 * 45) return null;
          texto += ALFABETO[Math.floor(valor / 45)] + ALFABETO[valor % 45];
          n -= 2;
        }
        if (n) {
          const valor = tomar(6);
          if (valor >= 45) return null;
          texto += ALFABETO[valor];
        }
      } else return null;
    }
    return texto;
  } catch { return null; }
}

export function leerSimbolo(m: boolean[][]): string | null {
  const v = (m.length - 17) / 4;
  if (!Number.isInteger(v) || v < 1 || v > VERSION_MAXIMA || !coincideVersion(m, v)) return null;
  const formato = leerFormato(m);
  if (formato === null) return null;
  const mascara = MASCARAS[formato & 7];
  const { funcion } = lienzoConFunciones(v);
  const palabras: number[] = [];
  let bits = 0, valor = 0;
  for (const [f, c] of posicionesDeDatos(m.length, funcion)) {
    valor = (valor << 1) | Number(m[f][c] !== mascara(f, c));
    if (++bits === 8) { palabras.push(valor); bits = 0; valor = 0; }
  }
  const nivel = formato >> 3;
  const ec = EC[nivel][v - 1], cantidad = BLOQUES[nivel][v - 1];
  const cortos = cantidad - palabras.length % cantidad;
  const largo = Math.floor(palabras.length / cantidad) - ec;
  const bloques = Array.from({ length: cantidad }, (_, i) => Array<number>(largo + Number(i >= cortos)));
  let p = 0;
  for (let j = 0; j <= largo; j++) for (const b of bloques) if (j < b.length) b[j] = palabras[p++];
  for (let j = 0; j < ec; j++) for (const b of bloques) b.push(palabras[p++]);
  const datos: number[] = [];
  for (const b of bloques) {
    const correcto = corregirBloque(b, ec);
    if (!correcto) return null;
    datos.push(...correcto.slice(0, -ec));
  }
  return leerSegmentos(datos, v);
}
