import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BotonWhatsAppDeLaMesa, enlaceDeWhatsApp, linkDelQrDeLaHoja, mensajeDeWhatsApp } from './whatsappDeLaMesa';
import { CodigoQr } from '../CodigoQr';

/**
 * C318 · D1018 (recomendación 6) · «Compartir por WhatsApp» en la hoja del
 * engranaje: abre `https://wa.me/?text=` con el MISMO mensaje que arma
 * «Compartir la mesa» y el MISMO link que copia «Copiar link» y codifica el QR.
 */

const t = (s: string, ...a: unknown[]): string => s.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)]));
// Un link con forma real de invitación: código, `?t=` y caracteres que hay que codificar.
const LINK = ['https://app.paymemx.com/#/mesa/PA-48213', '?t=', 'abc', '&x=1 2'].join('');

describe('C318 · el mensaje y el enlace de WhatsApp', () => {
  it('🔴 el mensaje es el de «Compartir la mesa», con el código y el link exactos', () => {
    expect(mensajeDeWhatsApp('PA-48213', LINK, t)).toBe(`Súmate a la mesa PA-48213 en PayMe: ${LINK}`);
  });

  it('🔴 el enlace es wa.me con el mensaje codificado: al decodificarlo vuelve el link exacto', () => {
    const enlace = enlaceDeWhatsApp('PA-48213', LINK, t);
    expect(enlace.startsWith('https://wa.me/?text=')).toBe(true);
    const texto = decodeURIComponent(enlace.slice('https://wa.me/?text='.length));
    expect(texto).toBe(`Súmate a la mesa PA-48213 en PayMe: ${LINK}`);
    // Sin codificar, el `&` y el espacio del link cortarían el mensaje.
    expect(enlace).not.toContain('&x=1');
    expect(enlace).not.toContain(' ');
  });
});

describe('C318 · el botón', () => {
  it('🔴 un enlace con su texto, que abre WhatsApp aparte y no manda la página de origen', () => {
    const html = renderToStaticMarkup(<BotonWhatsAppDeLaMesa codigo="PA-48213" link={LINK} t={t} />);
    expect(html).toContain('Compartir por WhatsApp');
    expect(html).toContain(`href="${enlaceDeWhatsApp('PA-48213', LINK, t).replace(/&/g, '&amp;')}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
    // Ningún importe ni porcentaje: compartir no lleva plata de nadie (ni en el texto ni en el mensaje).
    const visible = html.replace(/<[^>]+>/g, '').trim();
    expect(visible).toBe('Compartir por WhatsApp');
    expect(mensajeDeWhatsApp('PA-48213', LINK, t)).not.toMatch(/\$\s?\d|\d\s?%/);
  });
});

describe('C318 · el link de la hoja sale del QR que ya recibe', () => {
  it('🔴 del `CodigoQr` saca su link y su código', () => {
    expect(linkDelQrDeLaHoja(<CodigoQr texto={LINK} codigo="PA-48213" t={t} />)).toEqual({ link: LINK, codigo: 'PA-48213' });
  });

  it('sin QR, con otro elemento o con un link vacío no hay botón', () => {
    expect(linkDelQrDeLaHoja(null)).toBeNull();
    expect(linkDelQrDeLaHoja(<p>{LINK}</p>)).toBeNull();
    // Otro componente con las mismas props no es el QR: el botón sólo lleva el link que el QR dibuja.
    const Otro = (_: { texto: string; codigo: string }) => null;
    expect(linkDelQrDeLaHoja(<Otro texto={LINK} codigo="PA-48213" />)).toBeNull();
    expect(linkDelQrDeLaHoja(<CodigoQr texto="" codigo="PA-48213" t={t} />)).toBeNull();
  });
});
