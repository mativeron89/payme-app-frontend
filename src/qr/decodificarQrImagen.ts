import { VERSION_MAXIMA } from './codificarQr';
import { leerSimbolo } from './decodificarQrSimbolo';

interface Punto { x: number; y: number }
interface Centro extends Punto { modulo: number; votos: number }

/** Media local por ventana, con un piso de contraste para las zonas uniformes. */
function binarizar(rgba: Uint8ClampedArray, w: number, h: number) {
  const gris = new Uint8Array(w * h);
  const integral = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let suma = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, p = 4 * i;
      gris[i] = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
      suma += gris[i];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + suma;
    }
  }
  const radio = Math.max(12, Math.ceil(Math.min(w, h) / 16));
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - radio), b = Math.min(h, y + radio + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - radio), r = Math.min(w, x + radio + 1);
      const suma = integral[b*(w+1)+r] - integral[t*(w+1)+r] - integral[b*(w+1)+l] + integral[t*(w+1)+l];
      const media = suma / ((r - l) * (b - t));
      const i = y * w + x;
      gris[i] = Number(gris[i] < Math.max(30, media - 8));
    }
  }
  return gris;
}

function proporcion(tramos: number[]): number {
  const unidad = tramos.reduce((a,b) => a+b, 0) / 7;
  return unidad >= 1 && tramos.every((v,i) => Math.abs(v / unidad - (i === 2 ? 3 : 1)) < (i === 2 ? 1.25 : 0.75)) ? unidad : 0;
}

function buscadores(b: Uint8Array, w: number, h: number): Centro[] {
  const vistos: Centro[] = [];
  for (let y = 0; y < h; y++) {
    let inicio = 0;
    const tramos: number[] = [];
    for (let x = 1; x <= w; x++) {
      if (x < w && b[y*w+x] === b[y*w+inicio]) continue;
      tramos.push(x-inicio);
      if (tramos.length > 5) tramos.shift();
      const negro = b[y*w+inicio];
      inicio = x;
      if (!negro || tramos.length !== 5) continue;
      const modulo = proporcion(tramos);
      if (!modulo) continue;
      const cx = Math.floor(x - tramos[4] - tramos[3] - tramos[2]/2);
      const contar = (fila: number, paso: number, color: number, limite: number) => {
        let n = 0;
        while (fila >= 0 && fila < h && n <= limite && b[fila*w+cx] === color) { n++; fila += paso; }
        return n;
      };
      const arriba = contar(y, -1, 1, 6*modulo), abajo = contar(y+1, 1, 1, 6*modulo);
      const claroA = contar(y-arriba,-1,0,3*modulo), claroB = contar(y+1+abajo,1,0,3*modulo);
      if (!proporcion([contar(y-arriba-claroA,-1,1,3*modulo), claroA, arriba+abajo, claroB, contar(y+1+abajo+claroB,1,1,3*modulo)])) continue;
      const cy = y+(abajo-arriba+1)/2;
      const c = vistos.find(p => Math.hypot(p.x-cx,p.y-cy) < modulo*1.6);
      if (c) {
        c.votos++;
        c.x += (cx-c.x)/c.votos;
        c.y += (cy-c.y)/c.votos;
        c.modulo += (modulo-c.modulo)/c.votos;
      } else if (vistos.length < 512) vistos.push({x:cx,y:cy,modulo,votos:1});
    }
  }
  return vistos.filter(c => c.votos >= 2).sort((a,b) => b.votos-a.votos).slice(0,32);
}

const resta = (a: Punto, b: Punto): Punto => ({ x:a.x-b.x, y:a.y-b.y });
const cruz = (a: Punto, b: Punto) => a.x*b.y - a.y*b.x;
const norma = (a: Punto) => Math.hypot(a.x,a.y);

/** Cuadrado de la grilla → cuadrilátero de la foto (coordenadas normalizadas). */
function proyeccion(a: Punto, b: Punto, c: Punto, d: Punto) {
  const u = resta(b,d), v = resta(c,d);
  const s = {x:a.x-b.x+d.x-c.x, y:a.y-b.y+d.y-c.y};
  const det = cruz(u,v);
  const g = cruz(s,v)/det, h = cruz(u,s)/det;
  return (x: number, y: number): Punto => {
    const z = 1+g*x+h*y;
    return { x:(a.x+(b.x*(1+g)-a.x)*x+(c.x*(1+h)-a.x)*y)/z,
      y:(a.y+(b.y*(1+g)-a.y)*x+(c.y*(1+h)-a.y)*y)/z };
  };
}

function probar(b: Uint8Array, w: number, h: number, a: Centro, derecha: Centro, abajo: Centro, v: number) {
  const n = 17+4*v, tramo = n-7;
  const dx = resta(derecha,a), dy = resta(abajo,a);
  const pixel = ({x,y}: Punto) => b[Math.round(y)*w+Math.round(x)];
  const opuesto = {x:derecha.x+dy.x,y:derecha.y+dy.y};
  const mapas = [proyeccion(a,derecha,abajo,opuesto)];
  if (v > 1) {
    // Buscar el centro del patrón de alineación inferior derecho cerca de la predicción afín.
    const k = (tramo-3)/tramo, pred = mapas[0](k,k);
    const radio = Math.ceil(Math.max(norma(dx),norma(dy))*0.16);
    let mejor = Infinity, alineado: Punto | undefined;
    for (let y = Math.max(0,Math.floor(pred.y-radio)); y <= Math.min(h-1,pred.y+radio); y++) {
      for (let x = Math.max(0,Math.floor(pred.x-radio)); x <= Math.min(w-1,pred.x+radio); x++) {
        if (!b[y*w+x]) continue;
        let errores = 0;
        for (let j=-2;j<=2;j++) for (let i=-2;i<=2;i++) {
          const punto = {x:x+(dx.x*i+dy.x*j)/tramo,y:y+(dx.y*i+dy.y*j)/tramo};
          if (pixel(punto) !== Number(Math.max(Math.abs(i),Math.abs(j)) !== 1)) errores++;
        }
        const coste = errores + Math.hypot(x-pred.x,y-pred.y)/(2*radio+1);
        if (coste < mejor) { mejor = coste; alineado = {x,y}; }
      }
    }
    if (alineado && mejor < 3) {
      // Resolver los dos términos del denominador usando el cuarto punto interior (k,k).
      const u = resta(derecha,alineado), z = resta(abajo,alineado);
      const rhs = {x:(alineado.x-a.x)/k-dx.x-dy.x, y:(alineado.y-a.y)/k-dx.y-dy.y};
      const det = cruz(u,z), g = cruz(rhs,z)/det, t = cruz(u,rhs)/det;
      const d = {x:(opuesto.x+g*derecha.x+t*abajo.x)/(1+g+t), y:(opuesto.y+g*derecha.y+t*abajo.y)/(1+g+t)};
      mapas.unshift(proyeccion(a,derecha,abajo,d));
    }
  }
  // La v1 carece de alineación. Las escalas relativas de los tres buscadores
  // acotan el cuarto vértice; las alternativas cubren la cuantización a pocos px/módulo.
  if (v <= 2) {
    for (const g of [-0.04, 0, 0.04, 0.08, -0.08]) for (const t of [-0.04, 0, 0.04]) {
      if (!g && !t) continue;
      mapas.push(proyeccion(a,derecha,abajo,{
        x:(opuesto.x+g*derecha.x+t*abajo.x)/(1+g+t),
        y:(opuesto.y+g*derecha.y+t*abajo.y)/(1+g+t),
      }));
    }
  }
  for (const mapa of mapas) {
    const m = Array.from({length:n}, (_,y) => Array.from({length:n}, (_,x) => pixel(mapa((x-3)/tramo,(y-3)/tramo)) === 1));
    const contenido = leerSimbolo(m);
    if (contenido !== null) return contenido;
  }
  return null;
}

export function leerPixeles(rgba: Uint8ClampedArray, w: number, h: number): string | null {
  if (Math.min(w,h)<21 || Math.max(w,h)>1600 || rgba.length !== w*h*4) return null;
  const b = binarizar(rgba,w,h), centros = buscadores(b,w,h);
  for (const a of centros) for (let j=0;j<centros.length;j++) for (let k=j+1;k<centros.length;k++) {
    let r = centros[j], d = centros[k];
    if (a === r || a === d) continue;
    const u = resta(r,a), v = resta(d,a);
    const lu = norma(u), lv = norma(v);
    if (Math.abs(u.x*v.x+u.y*v.y)>0.26*lu*lv || lu/lv<0.65 || lu/lv>1.55) continue;
    const dimension = (lu/((a.modulo+r.modulo)/2)+lv/((a.modulo+d.modulo)/2))/2 + 7;
    const estimada = Math.round((dimension-17)/4);
    if (cruz(u,v)<0) [r,d]=[d,r];
    for (const delta of [0,1,-1,2,-2]) {
      const version = estimada + delta;
      if (version < 1 || version > VERSION_MAXIMA) continue;
      const texto = probar(b,w,h,a,r,d,version);
      if (texto !== null) return texto;
    }
  }
  return null;
}
