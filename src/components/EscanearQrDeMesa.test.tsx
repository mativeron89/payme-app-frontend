import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EscanearQrDeMesa } from './EscanearQrDeMesa';
import { parseHash } from '../router';
import { openInvitationCustody } from '../screens/invitationCustody';
import { tokenForMesa } from '../api/invitationLink';
import { decodificarQr } from '../qr/decodificarQr';

const doble = vi.hoisted(() => ({
  estado: 'listo', abrir: vi.fn(), retirar: vi.fn(), cambio: vi.fn(), desmontar: () => {},
  recibir: undefined as undefined | ((f: File) => Promise<void>),
  cancelar: undefined as undefined | (() => void),
  leer: vi.fn<typeof decodificarQr>(),
}));
vi.mock('react', async original => ({
  ...await original<typeof import('react')>(),
  useState: () => [doble.estado, doble.cambio],
  useRef: () => ({ current: undefined }),
  useEffect: (efecto: () => () => void) => { doble.desmontar = efecto(); },
}));
vi.mock('../camara/camaraNativa', () => ({
  abrirCamaraNativa: doble.abrir,
  alRecibirFotoDeLaCamara: (recibir: typeof doble.recibir, cancelar: typeof doble.cancelar) => {
    doble.recibir = recibir; doble.cancelar = cancelar;
    return doble.retirar;
  },
}));
vi.mock('../qr/decodificarQr', () => ({ decodificarQr: doble.leer }));
vi.mock('../i18n/idioma', () => ({ useIdioma: () => ({ t: (s: string) => s }) }));

const origen = 'https://mesa.test';
const archivo = () => new File([Uint8Array.of(7)], 'sintetica.png');
function tocar() {
  const nodo = EscanearQrDeMesa();
  nodo.props.children[0].props.onClick();
}
beforeEach(() => {
  vi.clearAllMocks();
  doble.estado = 'listo';
  doble.cambio.mockImplementation((estado: string) => { doble.estado = estado; });
  vi.stubGlobal('window', { location: { origin: origen, hash: '#/home' } });
  doble.recibir = doble.cancelar = undefined;
});
afterEach(() => { doble.desmontar(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('abre dentro del toque y retira el receptor al cancelar, al recibir y al desmontar', async () => {
  tocar();
  expect(doble.abrir).toHaveBeenCalledWith('qr');
  doble.cancelar!();
  expect(doble.retirar).toHaveBeenCalledTimes(1);
  expect(doble.cambio).not.toHaveBeenCalled();
  tocar();
  doble.leer.mockResolvedValueOnce(null);
  await doble.recibir!(archivo());
  expect(doble.retirar).toHaveBeenCalledTimes(2);
  expect(doble.cambio.mock.calls).toEqual([['leyendo'], ['ilegible']]);
  tocar();
  doble.desmontar();
  expect(doble.retirar).toHaveBeenCalledTimes(3);
});

it.each(['https://otro.test/#/mesa/ABC', origen+'/#/pagos',
  origen+'/#/pagos/ABC', origen+'/#/viaje/ABC', 'javascript:void(0)', 'texto',
  origen+'/#/mesa/ABC/extra', origen+'/#/mesa/ABC?x=1', 'blob:'+origen+'/#/mesa/ABC'])(
  'rechaza el texto sintético %s', async texto => {
    tocar();
    doble.leer.mockResolvedValueOnce(texto);
    await doble.recibir!(archivo());
    expect(window.location.hash).toBe('#/home');
    expect(doble.cambio).toHaveBeenLastCalledWith('ajeno');
  });

it('entrega el hash al camino del link con su token y conserva la custodia existente', async () => {
  const memoria = new Map<string,string>();
  vi.stubGlobal('sessionStorage', { getItem:(k:string) => memoria.get(k), setItem:(k:string,v:string) => memoria.set(k,v) });
  tocar();
  doble.leer.mockResolvedValueOnce(origen+'/#/mesa/ABC?t=muestra');
  await doble.recibir!(archivo());
  expect(window.location.hash).toBe('#/mesa/ABC?t=muestra');
  const ruta = parseHash(window.location.hash);
  expect(openInvitationCustody(ruta.param!,ruta.query.get('t')!)).toBe(true);
  expect(tokenForMesa('ABC',null)).toBe('muestra');
});

it('lee el archivo sintético con canvas y worker sin pedir red ni almacenamiento', async () => {
  const real = await vi.importActual<typeof import('../qr/decodificarQr')>('../qr/decodificarQr');
  // Ninguna de estas interfaces tiene transporte ni persistencia.
  const red = vi.fn(), xhr = vi.fn(), escribir = vi.fn(), abrirBase = vi.fn();
  vi.stubGlobal('fetch',red); vi.stubGlobal('XMLHttpRequest',xhr);
  vi.stubGlobal('localStorage',{setItem:escribir}); vi.stubGlobal('sessionStorage',{setItem:escribir});
  vi.stubGlobal('indexedDB',{open:abrirBase});
  const terminar = vi.fn();
  vi.stubGlobal('Worker',class {
    onmessage?: (e:{data:string})=>void;
    postMessage() { this.onmessage!({data:'ejemplo'}); }
    terminate = terminar;
  });
  const imagen = {naturalWidth:4000,naturalHeight:3000,onload:()=>{}, removeAttribute:vi.fn(),src:''};
  vi.stubGlobal('Image',class { constructor() { return imagen; } });
  const dibujar = vi.fn();
  const canvas = {width:0,height:0,getContext:()=>({drawImage:dibujar,getImageData:()=>({data:new Uint8ClampedArray(4)})})};
  vi.stubGlobal('document',{createElement:()=>canvas});
  const revocar = vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
  vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:sintetico');
  const lectura = real.decodificarQr(archivo(),new AbortController().signal);
  imagen.onload();
  expect(await lectura).toBe('ejemplo');
  expect(dibujar).toHaveBeenCalledWith(imagen,0,0,1600,1200);
  expect(terminar).toHaveBeenCalledOnce();
  expect(revocar).toHaveBeenCalledWith('blob:sintetico');
  expect([canvas.width,canvas.height]).toEqual([0,0]);
  for (const espia of [red,xhr,escribir,abrirBase]) expect(espia).not.toHaveBeenCalled();
});

it('aborta al desmontar y descarta el resultado de una lectura en vuelo', async () => {
  let resolver!: (texto: string) => void;
  doble.leer.mockReturnValueOnce(new Promise(r => { resolver = r; }));
  tocar();
  const pendiente = doble.recibir!(archivo());
  const signal = doble.leer.mock.lastCall![1];
  expect(signal.aborted).toBe(false);
  doble.desmontar();
  expect(signal.aborted).toBe(true);
  resolver(origen + '/#/mesa/ABC');
  await pendiente;
  expect(doble.cambio.mock.calls).toEqual([['leyendo']]);
  expect(window.location.hash).toBe('#/home');
});

it.each(['error de imagen', 'aborto', 'worker sin respuesta'])('libera la URL de foto ante %s', async cierre => {
  const real = await vi.importActual<typeof import('../qr/decodificarQr')>('../qr/decodificarQr');
  vi.useFakeTimers();
  const revocar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:foto-local');
  const terminar = vi.fn();
  const enviar = vi.fn();
  vi.stubGlobal('Worker', class { terminate = terminar; postMessage = enviar; });
  const imagen = { naturalWidth: 24, naturalHeight: 24, onload: () => {}, onerror: () => {}, removeAttribute: vi.fn() };
  vi.stubGlobal('Image', class { constructor() { return imagen; } });
  const ctx = { drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(24 * 24 * 4) }) };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  doble.leer.mockImplementationOnce(real.decodificarQr);
  tocar();
  const pendiente = doble.recibir!(archivo());
  if (cierre === 'worker sin respuesta') {
    imagen.onload();
    expect(enviar).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(3999);
    expect(doble.cambio.mock.calls).toEqual([['leyendo']]);
    await vi.advanceTimersByTimeAsync(1);
    expect(terminar).toHaveBeenCalledOnce();
  } else if (cierre === 'aborto') {
    doble.desmontar();
  } else {
    imagen.onerror();
  }
  await pendiente;
  expect(revocar.mock.calls).toEqual([['blob:foto-local']]);
  if (cierre === 'aborto') expect(doble.cambio.mock.calls).toEqual([['leyendo']]);
  else {
    expect(doble.cambio).toHaveBeenLastCalledWith('ilegible');
    const aviso = EscanearQrDeMesa().props.children[1].props.children[0];
    expect(aviso.props.role).toBe('alert');
    expect(aviso.props.children).toBe('No pudimos leer el QR. Saca otra foto con el QR entero y buena luz.');
  }
});

it('anuncia la lectura en curso con aria-live polite', async () => {
  let resolver!: (texto: null) => void;
  doble.leer.mockReturnValueOnce(new Promise(r => { resolver = r; }));
  tocar();
  const lectura = doble.recibir!(archivo());
  const cabecera = EscanearQrDeMesa().props.children[0];
  const etiqueta = cabecera.props.children[1];
  expect(cabecera.props.disabled).toBe(true);
  expect(etiqueta.props.children).toBe('Leyendo el QR…');
  expect(etiqueta.props['aria-live']).toBe('polite');
  resolver(null);
  await lectura;
});
