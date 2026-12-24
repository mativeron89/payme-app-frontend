import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { ResponderInvitacionAViaje, RevisarPagoDeViaje } from './avisosDeViajeVista';

const nada = () => undefined;
const AVISOS = readFileSync(new URL('../AvisosScreen.tsx', import.meta.url), 'utf8');

describe('AF-VIAJES · 1f · responder una invitación a un viaje desde Avisos', () => {
  it('ayuda + «Rechazar» (gris) y «Aceptar» (navy), atados al texto de la fila', () => {
    const html = renderToStaticMarkup(
      <ResponderInvitacionAViaje tituloId="aviso-titulo-n1" ocupada={false} onAceptar={nada} onRechazar={nada} />,
    );
    expect(html).not.toContain('Al aceptar, ves los tickets del viaje y eliges lo que consumiste.');
    const rechazar = html.indexOf('>Rechazar</button>');
    const aceptar = html.indexOf('>Aceptar</button>');
    expect(rechazar).toBeGreaterThan(0);
    expect(aceptar).toBeGreaterThan(rechazar);
    expect(html).toMatch(/class="btn btn-ghost btn-sm"[^>]*aria-describedby="aviso-titulo-n1"[^>]*>Rechazar/);
    expect(html).toMatch(/class="btn btn-navy btn-sm"[^>]*aria-describedby="aviso-titulo-n1"[^>]*>Aceptar/);
    expect(html).not.toContain('disabled');
    // Mínimo táctil: 44 px.
    expect(html.match(/min-height:var\(--tap-min\)/g)).toHaveLength(2);
  });

  it('mientras responde, los dos botones se apagan', () => {
    const html = renderToStaticMarkup(
      <ResponderInvitacionAViaje tituloId="t" ocupada onAceptar={nada} onRechazar={nada} />,
    );
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });

  it('1t · «Revisar» en «marcó que te pagó»', () => {
    const html = renderToStaticMarkup(<RevisarPagoDeViaje tituloId="t2" deshabilitado={false} onRevisar={nada} />);
    expect(html).toMatch(/class="btn btn-teal btn-sm btn-fit"[^>]*aria-describedby="t2"[^>]*>Revisar<\/button>/);
  });

  it('🔴 la pantalla sólo muestra los botones con la invitación pendiente y Viajes encendido', () => {
    expect(AVISOS).toContain("const deViaje = viajesHabilitado && esAvisoDeViaje(n.type);");
    expect(AVISOS).toContain("{invitacionAViaje?.tipo === 'pendiente' && viajeId !== null && (");
    expect(AVISOS).toContain('{deViaje && destino !== null && llevaRevisar(n.type, destino) && (');
    // «Revisar» hace lo mismo que tocar la fila: marca leído y navega.
    expect(AVISOS).toContain('onRevisar={() => openNotification(n, destino)}');
  });

  it('🔴 errores al responder: 404 ⇒ «ya no está disponible»; cualquier otro ⇒ «Prueba de nuevo»', () => {
    const responder = AVISOS.match(/async function responderInvitacionAViaje[\s\S]*?\n  }\n/)?.[0] ?? '';
    expect(responder).toContain("if (tipo === 'no_disponible') toast(t('Este viaje ya no está disponible.'), { sobreLaBarra: true });");
    expect(responder).toContain("else toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });");
    expect(responder.indexOf('setRespuestasAViajes')).toBeGreaterThan(responder.indexOf('await api.aceptarViaje(viajeId)'));
    expect(responder).toContain('await api.rechazarViaje(viajeId)');
  });
});

describe('D1153 · posición y mensaje de los avisos del viaje', () => {
  function mensajesSobreLaBarra(fuente: string, funcion?: string): string[] {
    const ast = ts.createSourceFile('pantalla.tsx', fuente, ts.ScriptTarget.Latest, true);
    const mensajes: string[] = [];
    function visitar(nodo: ts.Node): void {
      if (ts.isCallExpression(nodo) && ts.isIdentifier(nodo.expression) && nodo.expression.text === 'toast'
        && nodo.arguments.length === 2 && nodo.arguments[1].getText(ast) === '{ sobreLaBarra: true }') {
        mensajes.push(nodo.arguments[0].getText(ast));
      }
      ts.forEachChild(nodo, visitar);
    }
    function buscar(nodo: ts.Node): void {
      if (!funcion || (ts.isFunctionDeclaration(nodo) && nodo.name?.text === funcion)) visitar(nodo);
      else ts.forEachChild(nodo, buscar);
    }
    buscar(ast);
    return mensajes;
  }

  const configuracion = mensajesSobreLaBarra(readFileSync(new URL('./ConfiguracionDelViaje.tsx', import.meta.url), 'utf8'));
  const invitacion = mensajesSobreLaBarra(AVISOS, 'responderInvitacionAViaje');

  const casos = [
    [configuracion, "t('Muchas fotos seguidas. Prueba en unos minutos.')"],
    [configuracion, "t('Esa foto no sirve: usa una JPG, PNG o WEBP de hasta 5 MB.')"],
    [configuracion, "t('No pudimos guardarlo. Prueba de nuevo.')"],
    [configuracion, "t('Le mandamos la invitación a {0}.', filaDe(c, buscador.arrobaHabilitada).nombre)"],
    [configuracion, 'mensajeAlCrear(e, t)'],
    [configuracion, "t('Guardamos los cambios.')"],
    [configuracion, 'avisoSinSerCreador(cambios, t)'],
    [configuracion, "archivo ? t('Listo: el viaje tiene foto nueva.') : t('Quitamos la foto del viaje.')"],
    [invitacion, "t('Este viaje ya no está disponible.')"],
    [invitacion, "t('No pudimos guardarlo. Prueba de nuevo.')"],
  ] as const;
  it.each(casos)('aviso %# con el texto exacto sobre la barra', (mensajes, esperado) => {
    expect(mensajes).toContain(esperado);
  });
});
