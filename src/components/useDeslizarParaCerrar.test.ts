import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { useDeslizarParaCerrar } from './useDeslizarParaCerrar';

const ciclo = vi.hoisted(() => ({ limpiar: undefined as (() => void) | undefined }));
vi.mock('react', async original => ({
  ...await original<typeof import('react')>(),
  useRef: (current: unknown) => ({ current }),
  useEffect: (efecto: () => () => void) => { ciclo.limpiar = efecto(); },
}));
afterEach(() => {
  ciclo.limpiar?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('cada hoja tiene una manija común, salvo el ticket que usa sólo su encabezado', () => {
  const nombres = ['CreateMesaFlow', 'DiagnosticoPantalla', 'GuiaAgregarAInicio', 'HojaDeDecision', 'HojaDeLaMesa',
    'InformacionDeAmigo', 'AvisosScreen', 'MesaDetailView', 'MesasScreen', 'SocialScreen',
    'HojaParaQueViaje', 'NotasScreen', 'SelectorDeMoneda', 'ViajeScreen', 'Hoja'];
  const hojas = execFileSync('git', ['ls-files', 'src/**/*.tsx'], { encoding: 'utf8' }).trim().split('\n')
    .filter(p => !p.endsWith('.test.tsx'))
    .map(p => ({ nombre: basename(p, '.tsx'), codigo: readFileSync(p, 'utf8') }))
    .filter(({ codigo }) => /className="(?:[^"]* )?sheet-overlay\b/.test(codigo));
  expect(hojas.map(h => h.nombre).sort()).toEqual(nombres.sort());
  for (const { nombre, codigo } of hojas) {
    if (nombre === 'CreateMesaFlow') {
      expect(codigo).toContain('useDeslizarParaCerrar(hoja,');
      expect(codigo).toContain('className="ticket-sheet-head" data-cabecera-hoja');
      expect(codigo.match(/data-cabecera-hoja/g)).toHaveLength(1);
      expect(codigo).not.toContain('ticketTouchStartY');
      continue;
    }
    expect(codigo.match(/<ManijaDeLaHoja\s*\/>/g), nombre).toHaveLength(1);
    expect(codigo, nombre).toMatch(/className="sheet(?: [^"]*)?"[^]*?stopPropagation\(\)\}\s*>\s*<ManijaDeLaHoja \/>/);
    expect(codigo, nombre).not.toMatch(/vjv-hoja-asa|nts-hoja-agarradera/);
  }
});

it('las reglas conservan el área segura y el fallback en vh de cada familia', () => {
  const regla = (ruta: string, selector: string) => {
    const css = readFileSync(ruta, 'utf8');
    return css.split('\n' + selector + ' {')[1]?.split('}')[0];
  };
  const global = 'src/styles/global.css';
  for (const clase of ['.sheet', '.social-confirmacion', '.hoja-de-decision']) {
    expect(regla(global, clase)).toContain('padding-bottom: max(var(--sp-6), env(safe-area-inset-bottom))');
  }
  expect(regla(global, '.sheet')).toMatch(/70vh;\s*max-height: 70dvh/);
  const notas = regla('src/screens/viajes/notas.css', '.sheet.nts-hoja');
  expect(notas).toContain('padding-bottom: max(28px, env(safe-area-inset-bottom))');
  expect(notas).toMatch(/88vh;\s*max-height: 88dvh/);
  const viaje = regla('src/screens/viajes/viaje.css', '.sheet.vjv-sheet');
  expect(viaje).toContain('padding-bottom: calc(var(--sp-6) + env(safe-area-inset-bottom))');
  expect(viaje).toMatch(/85vh;\s*max-height: 85dvh/);
});

// Ejecuta el efecto real con un reloj controlado. La matriz representa lo que
// el navegador pintó entre dos cuadros, aunque el destino inline ya sea el final.
function montar() {
  vi.useFakeTimers();
  let yPintada = 0;
  let arriba = true;
  const alCerrar = vi.fn();
  const eventos = new Map<string, (e: Partial<PointerEvent>) => void>();
  class Zona {
    closest(selector: string) { return selector.includes('[data-manija]') ? this : null; }
  }
  vi.stubGlobal('Element', Zona);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('getComputedStyle', () => ({
    transform: yPintada ? 'matrix' : 'none', backgroundColor: 'rgba(16,30,59,0.45)', getPropertyValue: () => '250ms',
  }));
  vi.stubGlobal('DOMMatrixReadOnly', class { m42 = yPintada; });
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  const hoja = {
    parentElement: { classList: { contains: (s: string) => s === 'sheet-overlay' }, style: {} },
    offsetHeight: 200, style: { transform: '' }, isConnected: true,
    setPointerCapture() {}, hasPointerCapture: () => false,
    addEventListener: eventos.set.bind(eventos), removeEventListener: eventos.delete.bind(eventos),
  };
  useDeslizarParaCerrar({ current: hoja as unknown as HTMLElement }, () => arriba, alCerrar);
  const enviar = (tipo: string, y: number, id = 1) => eventos.get(tipo)!({
    type: tipo, pointerId: id, isPrimary: true, button: 0, clientY: y, timeStamp: Date.now(),
    target: new Zona() as unknown as Element, preventDefault() {},
  });
  return { hoja, enviar, alCerrar, pintar: (y: number) => { yPintada = y; }, tapar: () => { arriba = false; } };
}

it('retoma la bajada a mitad del recorrido y cancela el temporizador anterior', () => {
  const { hoja, enviar, pintar, alCerrar } = montar();
  enviar('pointerdown', 0);
  enviar('pointermove', 70);
  enviar('pointerup', 70);
  expect(hoja.style.transform).toBe('translateY(200px)');
  vi.advanceTimersByTime(75);
  pintar(124);
  enviar('pointerdown', 124);
  expect(hoja.style.transform).toBe('translateY(124px)');
  enviar('pointermove', 99);
  expect(hoja.style.transform).toBe('translateY(99px)');
  enviar('pointercancel', 99);
  vi.advanceTimersByTime(400);
  expect(alCerrar).not.toHaveBeenCalled();
  expect(hoja.style.transform).toBe('translateY(0px)');
});

it('ignora otro puntero, la subida y los primeros 7 px; a los 8 sigue al dedo', () => {
  const { hoja, enviar, alCerrar } = montar();
  enviar('pointerdown', 100);
  enviar('pointermove', 200, 2);
  enviar('pointermove', 96);
  enviar('pointermove', 107);
  expect(hoja.style.transform).toBe('translateY(0px)');
  enviar('pointermove', 108);
  expect(hoja.style.transform).toBe('translateY(8px)');
  enviar('pointercancel', 108);
  vi.advanceTimersByTime(400);
  expect(alCerrar).not.toHaveBeenCalled();
});

it('una capa superior suspende el cierre incluso después de soltar', () => {
  const { enviar, tapar, alCerrar } = montar();
  enviar('pointerdown', 100);
  enviar('pointermove', 170);
  enviar('pointerup', 170);
  tapar();
  vi.advanceTimersByTime(400);
  expect(alCerrar).not.toHaveBeenCalled();
});

it('la velocidad se mide en los últimos 80 ms y exige al menos 24 px', () => {
  const { hoja, enviar } = montar();
  for (const [distancia, espera, destino] of [[23, 20, 0], [24, 40, 200], [24, 41, 0], [45, 81, 0]]) {
    enviar('pointerdown', 0);
    vi.advanceTimersByTime(espera);
    enviar('pointermove', distancia);
    enviar('pointerup', distancia);
    expect(hoja.style.transform).toBe(`translateY(${destino}px)`);
  }
});
