import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { CONTRATO_VIAJES, decodeDetalleViaje } from '../../api/viajes';
import { partirPorViaje } from './BuscadorDeMiembros';
import { traducir } from '../../i18n/idioma';
import { avisoSinSerCreador, cambiosDeNombreYFechas, ConfiguracionVista, nombreDelColor } from './ConfiguracionDelViaje';
import { sinResultados, type Candidato, type VistaDeBusqueda } from './crearViajeView';

/**
 * D255-8 · «Configuración» del viaje. Mati: «abajo de "Ver balance del viaje"
 * coloca un botón de configuración. En ese botón tiene que estar la opción de
 * agregar nuevos miembros, de ajustar el color de la burbuja del encabezado (y
 * cómo se ve luego en viajes abiertos), foto, fecha». Agregar miembros (tramo
 * 1) y nombre, fechas, color y foto (tramo 2, App Backend 2.174.0).
 */
const nada = () => undefined;
const persona = { first_name: 'Ana', last_name: 'López', username: 'ana.lopez', eliminada: false };
const VIAJE = decodeDetalleViaje({
  contract: CONTRATO_VIAJES,
  viaje: {
    id: '0e000000-0000-4000-8000-000000000001', nombre: 'Cancún 2026', fecha_desde: '2026-10-05', fecha_hasta: '2026-10-11',
    estado: 'abierto', dias_antes_en_inicio: 30, creado_en: null, mi_miembro_id: 'm1',
    miembros: [{ id: 'm1', ...persona, monedas: [], puedo_quitar: false, es_yo: true, balance_cents: 0, falta_elegir: 0, has_avatar: false, pagado_cents: 0 }],
    invitados: [{ id: 'm2', first_name: 'Leo', last_name: 'Paz', username: null, eliminada: false }],
    destino_pais: null, moneda: 'MXN', monedas: [], mi_balance_cents: 0, gasto_del_grupo_cents: 0, tickets: [], sin_repartir: [], transferencias: [], transferencias_pendientes: 0,
    color: null, has_photo: false, hora_cierre: '23:59', puedo_cerrar: true, se_cierra_en: null,
    notas: { escribieron: 0, total: 1, nuevo: false },
  },
});
const LEO = { clave: 'm2', nombre: 'Leo Paz', iniciales: 'LP', arroba: null };
const JUAN = { clave: 'u:j', nombre: 'Juan López', iniciales: 'JL', arroba: '@juan.lopez' };
const LUIS = { clave: '@luis.perez', nombre: 'Luis Pérez', iniciales: 'LP', arroba: '@luis.perez' };

const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const busqueda = (extra: Partial<VistaDeBusqueda> = {}): VistaDeBusqueda =>
  ({ texto: 'j', amigos: [], otros: [], yaAgregados: [], fase: 'quieta', arrobaCorta: false, ...extra });
const render = (extra: Partial<Parameters<typeof ConfiguracionVista>[0]> = {}) => renderToStaticMarkup(
  <ConfiguracionVista
    hoy="2026-09-01" viaje={VIAJE} foto={null} texto="" busqueda={null} invitados={[LEO]} lleno={false} ocupado={null}
    editor={null} guardando={false}
    onVolver={nada} onTexto={nada} onAgregar={nada} onEditor={nada} onGuardarNombre={nada} onAnticipacion={nada} onColor={nada} onFoto={nada}
    onCerrarViaje={nada} onSalirDelViaje={nada}
    {...extra}
  />,
);

describe('🔴 D255-8 · Configuración del viaje', () => {
  it('el encabezado dice sólo «Configuración» (un solo título, plan OK)', () => {
    const html = render();
    // D285 · la tarjeta blanca: el cuadro con el engranaje y el título solo.
    expect(html).toMatch(/<div class="title-card"><div class="title-card-fila"><span class="title-card-cuadro" data-icono="engranaje" aria-hidden="true"><svg[^]*?<\/svg><\/span><div class="title-card-textos"><h1 class="title-card-title" tabindex="-1">Configuración<\/h1><\/div><\/div><\/div>/);
  });

  it('«Agregar miembros» con el buscador del alta; sin buscar, los invitados que faltan aceptar', () => {
    const leido = texto(render());
    expect(leido).toContain('Agregar miembros');
    expect(render()).toContain('placeholder="Busca en Amigos o escribe @usuario"');
    expect(leido).toContain('Invitados LP Leo Paz Falta que acepte');
  });

  it('🔴 D259 · sin «Les llega una invitación…» ni el título «El viaje»; las tres filas, sin título', () => {
    const html = render();
    const leido = texto(html);
    expect(leido).not.toContain('Les llega una invitación');
    expect(html).not.toMatch(/>El viaje</);
    expect(html).not.toContain('aria-labelledby="vjcfg-viaje"');
    // Sin ningún título: la tarjeta empieza con las tres filas.
    expect(html).toMatch(/<section class="vj-card vjcfg-viaje"><ul class="vjcfg-filas">/);
    expect(leido).toMatch(/Nombre y fechas.*Color.*Foto/);
  });

  it('buscando: «Agregar» para los que se pueden sumar; quien ya está, en «Ya están en el viaje» sin botón', () => {
    const html = render({ texto: 'l', busqueda: busqueda({ amigos: [JUAN], enElViaje: [LUIS], fase: 'quieta' }) });
    const leido = texto(html);
    expect(leido).toContain('En tus amigos JL Juan López @juan.lopez Agregar');
    expect(leido).toContain('Ya están en el viaje LP Luis Pérez @luis.perez');
    expect(leido).not.toContain('Luis Pérez @luis.perez Agregar');
    expect(html.match(/vjc-agregar/g)).toHaveLength(1);
    // Mientras busca, los invitados no se mezclan con los resultados.
    expect(leido).not.toContain('Falta que acepte');
  });

  it('mientras se manda una invitación, todos los «Agregar» esperan y el de esa persona se marca ocupado', () => {
    const html = render({ busqueda: busqueda({ amigos: [JUAN, { ...JUAN, clave: 'u:k', nombre: 'Kim' }] }), ocupado: 'u:j' });
    expect(html.match(/<button type="button" class="btn btn-teal btn-sm btn-fit vjc-agregar" disabled=""/g)).toHaveLength(2);
    expect(html.match(/aria-busy="true"/g)).toHaveLength(1);
  });

  it('con el viaje lleno, «Agregar» apagado y el aviso de 20 personas', () => {
    const html = render({ lleno: true, busqueda: busqueda({ amigos: [JUAN] }) });
    expect(texto(html)).toContain('Un viaje admite hasta 20 personas.');
    expect(html).toContain('vjc-agregar" disabled=""');
  });

  it('🔴 D255 · nombre y fechas, color y foto: cada uno abre su editor (cerrados al entrar)', () => {
    const html = render();
    expect(texto(html)).toContain('Nombre y fechas Cancún 2026 · 5–11 oct Destino y moneda MXN Color Sin color Foto C');
    expect(html.match(/<button type="button" class="vjcfg-fila" aria-expanded="false">/g)).toHaveLength(4);
    expect(html).not.toContain('disabled=""><span class="vjcfg-fila-rotulo">');
    expect(html).not.toContain('vjcfg-editor');
  });

  it('nombre y fechas: lo guardado en los campos; «Guardar» apagado mientras no cambie nada', () => {
    const html = render({ editor: 'nombre' });
    expect(html).toContain('<button type="button" class="vjcfg-fila" aria-expanded="true"><span class="vjcfg-fila-rotulo">Nombre y fechas</span>');
    expect(html).toContain('value="Cancún 2026"');
    expect(html).toContain('value="2026-10-05"');
    expect(html).toContain('value="2026-10-11"');
    expect(html).toMatch(/<button type="button" class="btn btn-navy" disabled="">Guardar<\/button>/);
    expect(render({ editor: 'nombre', guardando: true })).toContain('Guardando…');
  });

  it('🔴 el color: siete muestras con nombre (sin color y la paleta), la actual marcada', () => {
    const html = render({ editor: 'color', viaje: { ...VIAJE, color: 'verde' } });
    const radios = [...html.matchAll(/role="radio" aria-checked="(true|false)" aria-label="([^"]+)"/g)].map((m) => [m[2], m[1]]);
    expect(radios).toEqual([['Sin color', 'false'], ['Azul', 'false'], ['Verde', 'true'], ['Violeta', 'false'],
      ['Rojo', 'false'], ['Naranja', 'false'], ['Turquesa', 'false']]);
    expect(html).toContain('style="background:#15803D"');
    expect(html).toContain('role="radiogroup" aria-label="Color"');
  });

  it('🔴 la foto: el archivo de imagen del teléfono (cámara o galería), JPG, PNG o WEBP; quitar sólo si hay', () => {
    const sinFoto = render({ editor: 'foto' });
    expect(sinFoto).toContain('type="file" accept="image/jpeg,image/png,image/webp"');
    expect(texto(sinFoto)).toContain('La ven sólo los miembros del viaje. Elegir foto');
    expect(sinFoto).not.toContain('Eliminar foto');
    const conFoto = render({ editor: 'foto', viaje: { ...VIAJE, has_photo: true }, foto: 'blob:foto' });
    expect(texto(conFoto)).toContain('Cambiar la foto Eliminar foto');
    expect(conFoto).toContain('<img class="vj-insignia-foto" src="blob:foto" alt=""/>');
  });

  it('«Ya están en el viaje» cuenta como resultado: no dice «No encontramos»', () => {
    expect(sinResultados(busqueda({ enElViaje: [LUIS], fase: 'lista' }))).toBe(false);
    expect(sinResultados(busqueda({ fase: 'lista' }))).toBe(true);
  });
});

describe('D255-8 · quién ya está en el viaje (por su @)', () => {
  const c = (clave: string, username: string | null): Candidato =>
    ({ tipo: 'amigo', clave, user_id: clave, first_name: 'X', last_name: 'Y', username });

  it('con el conjunto, quien tiene un @ del viaje no se ofrece; sin @, se ofrece (el dueño lo ignora)', () => {
    const r = partirPorViaje([c('a', 'luis.perez'), c('b', 'juan.lopez'), c('d', null)], new Set(['luis.perez']));
    expect(r.ofrecer.map((x) => x.clave)).toEqual(['b', 'd']);
    expect(r.yaEstan.map((x) => x.clave)).toEqual(['a']);
  });

  it('sin conjunto (Crear viaje), todos se ofrecen', () => {
    const todos = [c('a', 'luis.perez'), c('d', null)];
    expect(partirPorViaje(todos, undefined)).toEqual({ ofrecer: todos, yaEstan: [] });
  });
});

describe('D255-8 · el cableado', () => {
  const config = readFileSync(new URL('./ConfiguracionDelViaje.tsx', import.meta.url), 'utf8');
  const viaje = readFileSync(new URL('./ViajeScreen.tsx', import.meta.url), 'utf8');

  it('una relectura fallida no publica datos ni se confunde con un rechazo del guardado', () => {
    expect(config).toContain('const actual = await api.getViaje(viaje.id).catch(() => null);');
    expect(config).toContain('if (actual) onActualizado(actual);');
  });

  it('cada «Agregar» manda UNA persona a la ruta existente, y con la respuesta se actualiza el viaje y se avisa', () => {
    expect(config).toMatch(/await api\.invitarAlViaje\(viaje\.id, miembrosDelPedido\(\[c\]\)\);/);
    expect(config).toMatch(/await releer\(\);\s*toast\(t\('Le mandamos la invitación a \{0\}\.', /);
    expect(config).toMatch(/const buscador = useBuscadorDeMiembros\(invitadosAhora, enElViaje\);/);
  });

  it('si el viaje ya se cerró o ya no está, se sale de Configuración; los demás errores, los mensajes del alta', () => {
    expect(config).toMatch(/if \(e\.tipo === 'no_abierto' \|\| e\.tipo === 'no_disponible'\) onYaSeCerro\(\);\s*else toast\(mensajeAlCrear\(e, t\), \{ sobreLaBarra: true \}\);/);
  });

  it('Configuración es una vista dentro del viaje abierto (plan OK, respuesta A): sin ruta nueva', () => {
    expect(viaje).toMatch(/if \(configuracion && viaje\?\.estado === 'abierto'\) \{/);
    expect(viaje).toMatch(/onConfiguracion=\{\(\) => setConfiguracion\(true\)\}/);
    expect(viaje).toContain('onVolver={cerrarConfiguracion}');
    expect(viaje).toContain('useCallback(() => setConfiguracion(false), [])');
    expect(config).toContain('apilarCentinela(onVolver)');
  });
});

describe('D255 · lo que se manda al editar el nombre y las fechas', () => {
  const V = { nombre: 'Cancún 2026', fecha_desde: '2026-10-05', fecha_hasta: null, hora_cierre: '23:59', puedo_cerrar: true };

  it('sólo lo que cambió; vacío es borrar la fecha; sin cambios, nada', () => {
    expect(cambiosDeNombreYFechas(V, 'Cancún 2026', '2026-10-05', '')).toBeNull();
    expect(cambiosDeNombreYFechas(V, '  Cancún 2027 ', '2026-10-05', '')).toEqual({ nombre: 'Cancún 2027' });
    expect(cambiosDeNombreYFechas(V, 'Cancún 2026', '', '2026-10-11')).toEqual({ fecha_desde: null, fecha_hasta: '2026-10-11' });
  });

  it('el nombre de cada color, en los dos idiomas', () => {
    const es = (s: string, ...a: unknown[]) => traducir(s, 'es', ...a);
    const en = (s: string, ...a: unknown[]) => traducir(s, 'en', ...a);
    expect(nombreDelColor('turquesa', es)).toBe('Turquesa');
    expect(nombreDelColor('turquesa', en)).toBe('Teal');
    expect(nombreDelColor(null, en)).toBe('No color');
  });
});

describe('D255 · el cableado de nombre y fechas, color y foto', () => {
  const config = readFileSync(new URL('./ConfiguracionDelViaje.tsx', import.meta.url), 'utf8');

  it('D1156 · los nueve avisos de Configuración piden la posición sobre la barra', () => {
    const ast = ts.createSourceFile('ConfiguracionDelViaje.tsx', config, ts.ScriptTarget.Latest, true);
    const llamadas: ts.CallExpression[] = [];
    function visitar(nodo: ts.Node): void {
      if (ts.isCallExpression(nodo) && ts.isIdentifier(nodo.expression) && nodo.expression.text === 'toast') {
        llamadas.push(nodo);
      }
      ts.forEachChild(nodo, visitar);
    }
    visitar(ast);
    expect(llamadas).toHaveLength(9);
    for (const llamada of llamadas) {
      const opciones = llamada.arguments[1];
      const propiedad = opciones && ts.isObjectLiteralExpression(opciones) && opciones.properties.length === 1
        ? opciones.properties[0] : undefined;
      expect(propiedad && ts.isPropertyAssignment(propiedad)
        && propiedad.name.getText(ast) === 'sobreLaBarra'
        && propiedad.initializer.kind === ts.SyntaxKind.TrueKeyword, llamada.getText(ast)).toBe(true);
    }
  });

  it('editar va por `PATCH` y actualiza el viaje; el color, apenas se elige', () => {
    expect(config).toMatch(/await api\.editarViaje\(viaje\.id, cambios\);\s*await releer\(\);/);
    expect(config).toMatch(/onColor=\{\(color\) => void editar\(\{ color \}\)\}/);
  });

  it('subir o quitar la foto: después se vuelve a pedir la foto y el viaje (`has_photo`)', () => {
    expect(config).toMatch(/if \(archivo\) await api\.subirFotoDeViaje\(viaje\.id, archivo\);\s*else await api\.quitarFotoDeViaje\(viaje\.id, session\);\s*onFotoCambiada\(\);\s*await releer\(\);/);
  });
});

describe('🔴 D279 · «Cerrar viaje» y «Salir del viaje», al pie de Configuración', () => {
  it('lo último de la pantalla: «Cerrar viaje» (rojo clarito) y «Salir del viaje», con el aire del círculo', () => {
    const html = render();
    expect(html).toMatch(/<div class="vjv-pie-abierto"><button type="button" class="vjv-cerrar">Cerrar viaje<\/button><button type="button" class="vjv-salir">Salir del viaje<\/button><\/div><\/div>$/);
    expect(html).toContain('class="scroll vj-scroll vjcfg-scroll"');
  });

  it('cada botón abre su hoja de siempre: la pantalla del viaje pasa las mismas', () => {
    const fuente = readFileSync(new URL('./ViajeScreen.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain('onCerrarViaje={pedirCierre}');
    expect(fuente).toContain('onSalirDelViaje={pedirSalida}');
    expect(fuente).toContain("setHoja({ tipo: 'salir', abiertaEn: performance.now() })");
    const salida = fuente.slice(fuente.indexOf('async function confirmarSalida()'), fuente.indexOf('async function marcar('));
    expect(salida).toContain('if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;');
    // Las hojas se dibujan también con Configuración abierta.
    expect(fuente.match(/\{hojas\}/g)).toHaveLength(2);
    // Al cerrar, se vuelve a la pantalla del viaje (que ya espera pagos).
    expect(fuente).toMatch(/setHoja\(null\);\s*\/\/ D279[^\n]*\n\s*setConfiguracion\(false\);\s*mostrar\(v\);/);
  });
});

describe('🔴 D279 · Configuración con `viaje_version=8`: el botón para quien lo creó, la hora y cuándo se cierra solo', () => {
  const t = (x: string, ...a: unknown[]) => traducir(x, 'es', ...a);
  const viaje = (cambios: Partial<typeof VIAJE>) => ({ ...VIAJE, ...cambios });

  it('«Cerrar viaje» sólo con `puedo_cerrar`; «Salir del viaje» siempre', () => {
    expect(render()).toContain('class="vjv-cerrar">Cerrar viaje<');
    const ajeno = render({ viaje: viaje({ puedo_cerrar: false }) });
    expect(ajeno).not.toContain('Cerrar viaje');
    expect(ajeno).toMatch(/<div class="vjv-pie-abierto"><button type="button" class="vjv-salir">Salir del viaje<\/button><\/div><\/div>$/);
  });

  it('la hora de cierre, en «Nombre y fechas», sólo para quien lo creó y con fecha hasta', () => {
    const conHora = render({ editor: 'nombre' });
    expect(conHora).toMatch(/<label class="vjc-sub" for="vjcfg-hora">Hora de cierre<\/label><input id="vjcfg-hora" class="input vjc-input" type="time" required="" value="23:59"\/>/);
    // Va en la grilla de las fechas, en la celda de «Al».
    expect(conHora).toMatch(/<div class="vjc-fechas" role="group" aria-label="Fechas">.*<div class="vjc-fecha vjc-hora">.*<\/div><\/div>/);
    expect(render({ editor: 'nombre', viaje: viaje({ puedo_cerrar: false }) })).not.toContain('Hora de cierre');
    expect(render({ editor: 'nombre', viaje: viaje({ fecha_hasta: null }) })).not.toContain('Hora de cierre');
    expect(render({ editor: 'nombre', viaje: viaje({ hora_cierre: '18:30' }) })).toContain('value="18:30"');
  });

  it('con `se_cierra_en`, la línea debajo de «Nombre y fechas», en la hora del teléfono; sin ella, nada', () => {
    const en = new Date(2026, 9, 11, 23, 59).toISOString();
    const html = render({ viaje: viaje({ se_cierra_en: en }) });
    expect(html).toContain('<p class="vjcfg-cierre">Cierra solo el 11 oct a las 23:59</p>');
    // Debajo de la fila, antes de «Color».
    expect(texto(html)).toMatch(/Nombre y fechas.*Cierra solo el 11 oct a las 23:59.*Color/);
    // La ve también quien no lo creó (es del viaje).
    expect(render({ viaje: viaje({ se_cierra_en: en, puedo_cerrar: false }) })).toContain('Cierra solo el');
    expect(render()).not.toContain('vjcfg-cierre');
  });

  it('el PATCH lleva la hora sólo si cambió, con fecha hasta y si la puede elegir quien mira', () => {
    expect(cambiosDeNombreYFechas(VIAJE, 'Cancún 2026', '2026-10-05', '2026-10-11', '20:00')).toEqual({ hora_cierre: '20:00' });
    expect(cambiosDeNombreYFechas(VIAJE, 'Cancún 2026', '2026-10-05', '2026-10-11', '23:59')).toBeNull();
    expect(cambiosDeNombreYFechas(VIAJE, 'Cancún 2026', '2026-10-05', '2026-10-11')).toBeNull();
    expect(cambiosDeNombreYFechas(viaje({ puedo_cerrar: false }), 'Cancún 2026', '2026-10-05', '2026-10-11', '20:00')).toBeNull();
    expect(cambiosDeNombreYFechas(VIAJE, 'Cancún 2026', '2026-10-05', '', '20:00')).toEqual({ fecha_hasta: null });
  });

  it('el 403 `viaje_not_creator` del PATCH se explica según lo que se quiso cambiar', () => {
    expect(avisoSinSerCreador({ hora_cierre: '20:00' }, t)).toBe('Sólo quien creó el viaje cambia la hora de cierre.');
    expect(avisoSinSerCreador({ fecha_hasta: '2026-10-12' }, t)).toBe('Con esa fecha el viaje se cerraría ahora, y eso sólo lo hace quien lo creó.');
  });

  it('🔴 cerrar sin haberlo creado (la pantalla quedó vieja): sin pantalla de error, el aviso y el viaje de nuevo', () => {
    const fuente = readFileSync(new URL('./ViajeScreen.tsx', import.meta.url), 'utf8');
    expect(fuente).toMatch(/e\.tipo === 'no_creador'\) \{[^}]*setHoja\(null\);[^}]*toast\(t\('Sólo quien creó el viaje puede cerrarlo\.'\), \{ sobreLaBarra: true \}\);[^}]*void refrescar\(\);/);
  });
});

it('Aparece en Inicio sólo expone la anticipación de la sesión y sólo con un viaje abierto', () => {
  const html = render({ viaje: { ...VIAJE, dias_antes_en_inicio: 15 } });
  expect(html).toContain('Aparece en Inicio');
  expect(render({ viaje: { ...VIAJE, fecha_desde: null, fecha_hasta: null } })).not.toContain('Aparece en Inicio');
  expect(render({ viaje: { ...VIAJE, fecha_desde: null, fecha_hasta: '2026-10-11' } })).not.toContain('Aparece en Inicio');
  expect([...html.matchAll(/<option value="(\d+)"( selected="")?>/g)].map(m => [m[1], !!m[2]]))
    .toEqual([['7', false], ['15', true], ['30', false], ['60', false], ['90', false]]);
  expect(render({ viaje: { ...VIAJE, estado: 'cerrado' } })).not.toContain('Aparece en Inicio');
  expect(render({ viaje: { ...VIAJE, estado: 'esperando_pagos' } })).not.toContain('Aparece en Inicio');
});

it('D1168 · se oculta en el límite personal, desde hoy y sin fechas', () => {
  expect(render({ hoy: '2026-09-04' })).toContain('Aparece en Inicio');
  for (const hoy of ['2026-09-05', '2026-10-05', '2026-10-06']) {
    expect(render({ hoy })).not.toContain('vjcfg-anticipacion');
  }
  expect(render({ hoy: '2026-09-05', viaje: { ...VIAJE, dias_antes_en_inicio: 15 } })).toContain('Aparece en Inicio');
});
