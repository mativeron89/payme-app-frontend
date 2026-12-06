import { describe, expect, it } from 'vitest';
import { corregirBloque } from './decodificarQrBloque';
import { correccionReedSolomon, codificarQr, lienzoConFunciones, posicionesDeDatos } from './codificarQr';
import { SEGMENTOS_POR_NIVEL, ANEXO_I, ANEXO_I_POR_MASCARA, LINKS_DE_REFERENCIA, MASCARAS_AUTOMATICAS, MASCARAS_DEL_LINK_125 } from './qrFixtures';
import { leerPixeles } from './decodificarQrImagen';
import { leerSimbolo } from './decodificarQrSimbolo';

// Tabla de ruido gaussiano reproducible (Box–Muller, PRNG con semilla fija).
const ruido = new Int8Array(4096);
let semilla = 3721;
const azar = () => ((semilla = (Math.imul(1664525, semilla) + 1013904223) >>> 0) + 1) / 4294967297;
for (let i = 0; i < ruido.length; i++) ruido[i] = Math.round(9*Math.sqrt(-2*Math.log(azar()))*Math.cos(2*Math.PI*azar()));

function foto(m: readonly (readonly boolean[])[], escala: number, grados: number, negativo = false) {
  const n = m.length, cos = Math.cos(grados*Math.PI/180), sin = Math.sin(grados*Math.PI/180);
  const lado = Math.ceil((n+10)*escala*(Math.abs(cos)+Math.abs(sin))*1.07);
  const rgba = new Uint8ClampedArray(lado*lado*4);
  for (let y=0;y<lado;y++) for (let x=0;x<lado;x++) {
    const u = (x+0.5-lado/2)/escala, v = (y+0.5-lado/2)/escala;
    const a = cos*u+sin*v, b = -sin*u+cos*v;
    const perspectiva = 1 + 0.06*a/n + 0.04*b/n;
    const col = Math.floor(a/perspectiva+n/2), fila = Math.floor(b/perspectiva+n/2);
    const oscuro = !!m[fila]?.[col];
    const fondo = fila < -4 || col < -4 || fila >= n+4 || col >= n+4;
    const tono = (fondo ? 135 : (oscuro !== negativo ? 28 : 211)) + 18*x/lado + ruido[(x+31*y)%ruido.length];
    const p = 4*(y*lado+x);
    rgba[p] = rgba[p+1] = rgba[p+2] = tono;
    rgba[p+3] = 255;
  }
  return leerPixeles(rgba,lado,lado);
}

const textos = [...new Set([ANEXO_I, ...LINKS_DE_REFERENCIA, ...MASCARAS_DEL_LINK_125, ...MASCARAS_AUTOMATICAS]
  .map(r => r.texto).concat(['https://qr.test/#/mesa/PA-00123', 'https://qr.test/#/mesa/PA-00123?t=abc', 'Cancún ☕']))];

describe('foto sintética por texto del generador', () => {
  // Cada texto pasa por las cinco rotaciones. Se alternan diez escalas y se usa
  // perspectiva, iluminación desigual, ruido y fondo en todas las exposiciones.
  for (const [indice,texto] of textos.entries()) {
    it(`texto ${indice}, ${texto.length} caracteres`, () => {
      const qr = codificarQr(texto)!;
      for (const [i,angulo] of [0,90,180,270,17].entries()) {
        const escala = 3+(indice+i)%10;
        expect(foto(qr.modulos,escala,angulo), `v${qr.version} escala ${escala} rotación ${angulo}`).toBe(texto);
      }
      expect([null,texto]).toContain(foto(qr.modulos,3,17,true));
    });
  }
});

it('lee las matrices independientes con cada máscara y el segmento numérico', () => {
  for (const r of [...ANEXO_I_POR_MASCARA,...MASCARAS_DEL_LINK_125,...LINKS_DE_REFERENCIA]) {
    expect(leerSimbolo(r.filas.map(f => Array.from(f,c => c === '1')))).toBe(r.texto);
  }
});

it('repara cinco codewords de un bloque 1-M y rechaza esta corrupción de seis', () => {
  const qr = codificarQr('mesa')!;
  const modulos = qr.modulos.map(f => [...f]);
  const sitios = [...posicionesDeDatos(qr.tamano,lienzoConFunciones(1).funcion)];
  for (let i=0;i<6;i++) {
    const [f,c] = sitios[8*i];
    modulos[f][c] = !modulos[f][c];
    expect(foto(modulos,5,0)).toBe(i<5 ? 'mesa' : null);
  }
});

it.each(SEGMENTOS_POR_NIVEL)('lee segmentos numéricos y alfanuméricos v%i-%s hasta el límite', (v, _nivel, b64) => {
  const bytes = Buffer.from(b64, 'base64'), n = 17 + 4*v;
  const modulos = Array.from({length:n}, (_,f) => Array.from({length:n}, (_,c) => {
    const bit = f*n+c;
    return Boolean(bytes[bit >>> 3] & (128 >>> (bit % 8)));
  }));
  expect(leerSimbolo(modulos)).toBe(v > 10 ? null : '123AB');
  expect(foto(modulos, 4, 17)).toBe(v > 10 ? null : '123AB');
});

it.each([7,10,13,16,17,18,20,22,24,26,28,30])('corrige hasta el radio de un bloque de %i símbolos de paridad', ec => {
  const datos = Array.from({length:19}, (_,i) => i*11);
  const bloque = [...datos, ...correccionReedSolomon(datos,ec)];
  const recibido = [...bloque];
  for (let i=0; i<Math.floor(ec/2); i++) {
    recibido[i%2 ? bloque.length-1-(i>>1) : i>>1] ^= 61+i;
    expect(corregirBloque(recibido,ec)).toEqual(bloque);
  }
});

it('con dos QR en el mismo cuadro devuelve exactamente uno de los textos', () => {
  const textos = ['primero','segundo'];
  const w = 370, h = 170;
  const rgba = new Uint8ClampedArray(w*h*4).fill(255);
  textos.forEach((texto,i) => {
    const m = codificarQr(texto)!.modulos;
    for (let y=0;y<m.length*6;y++) for (let x=0;x<m.length*6;x++) {
      if (m[Math.floor(y/6)][Math.floor(x/6)]) {
        const p = 4*((20+y)*w+20+i*180+x);
        rgba[p] = rgba[p+1] = rgba[p+2] = 0;
      }
    }
  });
  expect(textos).toContain(leerPixeles(rgba,w,h));
});
