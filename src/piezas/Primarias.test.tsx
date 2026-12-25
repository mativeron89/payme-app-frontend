import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Lo que vale para todas las piezas primarias a la vez: no dependen de la
 * sesión, la red ni las pantallas, y no traen ganchos para el catálogo.
 */
const CARPETA = join('src', 'piezas');
const PRIMARIAS = ['Casilla', 'Radio', 'Interruptor', 'Campo', 'Etiqueta', 'Aviso', 'Pestanas', 'Avatar', 'Importe', 'Carga'];
const leer = (nombre: string) => readFileSync(join(CARPETA, nombre), 'utf8');

describe('Piezas primarias · lo que vale para todas', () => {
  it.each(PRIMARIAS)('%s tiene su pieza, su hoja y su prueba', (pieza) => {
    const archivos = readdirSync(CARPETA);
    expect(archivos).toContain(`${pieza}.tsx`);
    expect(archivos).toContain(`${pieza.toLowerCase()}.css`);
    expect(archivos).toContain(`${pieza}.test.tsx`);
  });

  it.each(PRIMARIAS)('%s sólo importa React, su hoja, el ícono y el formato de moneda', (pieza) => {
    const imports = [...leer(`${pieza}.tsx`).matchAll(/from '([^']+)'|^import '([^']+)'/gm)].map((m) => m[1] ?? m[2]);
    for (const de of imports) {
      expect(['react', `./${pieza.toLowerCase()}.css`, '../components/Icon', '../utils/format'], `${pieza} · ${de}`).toContain(de);
    }
    expect(imports).toContain(`./${pieza.toLowerCase()}.css`);
  });

  it.each(PRIMARIAS)('%s exporta una pieza con el nombre de su archivo', (pieza) => {
    expect(leer(`${pieza}.tsx`)).toMatch(new RegExp(`^export function ${pieza}\\(`, 'm'));
  });

  it.each(PRIMARIAS)('%s no trae ganchos para el catálogo: los estados quietos se arman allá', (pieza) => {
    for (const archivo of [`${pieza}.tsx`, `${pieza.toLowerCase()}.css`]) {
      expect(leer(archivo), archivo).not.toMatch(/data-muestra|(?<![\w-])cat-/);
    }
  });

  it.each(PRIMARIAS)('en la hoja de %s todas las clases llevan el prefijo pz-', (pieza) => {
    const sinComentarios = leer(`${pieza.toLowerCase()}.css`).replace(/\/\*[\s\S]*?\*\//g, '');
    const clases = [...sinComentarios.matchAll(/\.(-?[a-zA-Z_][\w-]*)(?=[^{}]*\{)/g)].map((m) => m[1]!);
    expect(clases.length).toBeGreaterThan(0);
    expect(clases.filter((c) => !c.startsWith('pz-'))).toEqual([]);
  });

  it.each(PRIMARIAS)('la hoja de %s no escribe colores sueltos: salen de las variables de la app', (pieza) => {
    const sinComentarios = leer(`${pieza.toLowerCase()}.css`).replace(/\/\*[\s\S]*?\*\//g, '');
    const sueltos = [...sinComentarios.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase());
    // El blanco puro es el único literal que la app también escribe así en estos formatos.
    expect(sueltos.filter((c) => c !== '#fff')).toEqual([]);
  });
});
