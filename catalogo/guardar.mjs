import { mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = realpathSync(fileURLToPath(new URL('.', import.meta.url)));
// Storybook busca archivos de entorno en el directorio de ejecución, incluso con -c.
if (realpathSync(process.cwd()) !== raiz) {
  throw new Error('Ejecutá Storybook desde la carpeta del catálogo.');
}

function revisar(dir, dependencia = false) {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    if (/^\.env/i.test(entrada.name) || (!dependencia && entrada.isSymbolicLink())) {
      throw new Error('El catálogo no admite archivos de entorno ni enlaces.');
    }
    // Los binarios de npm pueden ser enlaces. No se siguen.
    if (entrada.isDirectory()) {
      revisar(join(dir, entrada.name), dependencia || (dir === raiz && entrada.name === 'node_modules'));
    }
  }
}

revisar(raiz);
const vacio = join(raiz, '.vacio');
mkdirSync(vacio, { recursive: true });
if (readdirSync(vacio).length) throw new Error('La carpeta de entorno debe estar vacía.');
