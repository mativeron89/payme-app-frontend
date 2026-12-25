import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('.', import.meta.url));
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
