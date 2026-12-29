import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

/** Los dominios por ambiente, medidos sobre lo que emite cada build. */
const temporales: string[] = [];
afterAll(() => { for (const t of temporales) rmSync(t, { recursive: true, force: true }); });

function construir(config: string, env: Record<string, string>): string {
  const salida = mkdtempSync(join(tmpdir(), 'payme-dominios-'));
  temporales.push(salida);
  execFileSync('npx', ['vite', 'build', '--config', config, '--outDir', salida, '--emptyOutDir', '--logLevel', 'error'], {
    stdio: 'pipe', env: { ...process.env, VITE_APP_URL: '', VITE_PANEL_URL: '', ...env },
  });
  return salida;
}

const enlaces = (dir: string): string[] =>
  [...readFileSync(join(dir, 'index.html'), 'utf8').matchAll(/href="(https?:[^"]*)"/g)].map((m) => m[1]!);

const LANDING = 'vite.landing.config.ts';

describe('dominios por ambiente', () => {
  it('landing: los cinco enlaces siguen a las variables y no queda ninguno a producción', () => {
    const dir = construir(LANDING, { VITE_APP_URL: 'https://app.dev.example.com', VITE_PANEL_URL: 'https://panel.dev.example.com/' });
    expect(enlaces(dir)).toEqual([
      'https://panel.dev.example.com', 'https://app.dev.example.com', 'https://app.dev.example.com',
      'https://app.dev.example.com/privacy', 'https://app.dev.example.com/terminos',
    ]);
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    expect(html).not.toContain('paymemx.com');
    expect(html).not.toContain('%VITE_');
  }, 60_000);

  it('landing: sin variables, los enlaces de producción', () => {
    expect(enlaces(construir(LANDING, {}))).toEqual([
      'https://panel.paymemx.com', 'https://app.paymemx.com', 'https://app.paymemx.com',
      'https://app.paymemx.com/privacy', 'https://app.paymemx.com/terminos',
    ]);
  }, 60_000);

  it('un valor inválido frena los dos builds', () => {
    const malo = { VITE_APP_URL: 'https://app.dev.example.com/ruta' };
    expect(() => construir(LANDING, malo)).toThrow(/VITE_APP_URL/);
    expect(() => construir(LANDING, { VITE_PANEL_URL: 'panel' })).toThrow(/VITE_PANEL_URL/);
    expect(() => construir('vite.config.ts', { ...malo, VITE_API_URL: 'https://api.example.test' })).toThrow(/VITE_APP_URL/);
  }, 60_000);

  it('app: el bundle vuelve de Google al dominio del ambiente', () => {
    const dir = construir('vite.config.ts', { VITE_APP_URL: 'https://app.dev.example.com', VITE_API_URL: 'https://api.example.test' });
    const js = readdirSync(join(dir, 'assets')).filter((a) => a.endsWith('.js')).map((a) => readFileSync(join(dir, 'assets', a), 'utf8')).join('\n');
    expect(js).toContain('https://app.dev.example.com');
    // Quedan sólo el valor por defecto y lo que dice el texto legal; ninguna ruta de Google fija.
    expect(js).not.toContain('app.paymemx.com/auth/google');
  }, 120_000);
});
