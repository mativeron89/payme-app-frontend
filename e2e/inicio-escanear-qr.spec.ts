import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';
import { codificarQr } from '../src/qr/codificarQr';

async function png(page: Page, texto: string | null) {
  const modulos = texto === null ? [] : codificarQr(texto)!.modulos;
  const url = await page.evaluate(m => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (m.length + 12) * 8;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = 'black';
    m.forEach((fila,y) => fila.forEach((v,x) => { if (v) ctx.fillRect((x+6)*8,(y+6)*8,8,8); }));
    return canvas.toDataURL('image/png');
  },modulos);
  return { name:'qr-sintetico.png', mimeType:'image/png', buffer:Buffer.from(url.split(',')[1],'base64') };
}

for (const ancho of [320,375,390]) {
  test.describe(`lector de Inicio a ${ancho} px`, () => {
    test.use({ viewport:{width:ancho,height:844} });
    test('código, lectura, rechazo, reintento y mesa del mock con sesión', async ({page}) => {
      await ingresar(page);
      await page.addStyleTag({content:'html { font-size: 125%; -webkit-text-size-adjust: 125%; }'});
      const codigo = page.getByRole('button',{name:'Unirme con código',exact:true});
      const qr = page.getByRole('button',{name:'Escanear QR de la mesa',exact:true});
      const a = (await codigo.boundingBox())!, b = (await qr.boundingBox())!;
      expect(a.width).toBe(b.width);
      expect(a.y+a.height).toBeLessThan(b.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
      const dir = ancho === 390 && process.env.PAYME_E2E_CAPTURAS;
      const capturar = async (estado: string) => {
        if (dir) await page.screenshot({path:`${dir}/c367-${estado}.png`, animations:'disabled'});
      };
      await qr.scrollIntoViewIfNeeded();
      await capturar('inicio');
      await codigo.click();
      await expect(page.locator('.unirse-input')).toBeVisible();
      await codigo.click();
      const inicio = page.url();
      const archivo = await png(page,'https://ejemplo.invalid/#/mesa/PA-2847');
      // Sostener sólo la carga del módulo local para fotografiar el estado transitorio.
      let seguir!: () => void;
      const permiso = new Promise<void>(r => { seguir = r; });
      await page.route('**/decodificarQr.worker.ts*', async ruta => { await permiso; await ruta.continue(); }, {times:1});
      await qr.click();
      await page.locator('input[data-camara]').setInputFiles(archivo);
      try {
        await expect(page.getByRole('button',{name:'Leyendo el QR…'})).toBeDisabled();
        await capturar('leyendo');
      } finally { seguir(); }
      await expect(page.getByText('Ese QR no es de una mesa de PayMe.')).toBeVisible();
      expect(page.url()).toBe(inicio);
      await capturar('otro-origen');
      const reintento = page.getByRole('button',{name:'Probar de nuevo'});
      await reintento.click();
      await page.locator('input[data-camara]').setInputFiles(await png(page,null));
      await expect(page.getByText('No pudimos leer el QR.',{exact:false})).toBeVisible();
      expect(page.url()).toBe(inicio);
      await capturar('ilegible');
      await reintento.click();
      await page.locator('input[data-camara]').setInputFiles(await png(page,new URL(inicio).origin+'/#/mesa/PA-2847'));
      await expect(page).toHaveURL(/\/mesa\/PA-2847$/);
      await expect(page.locator('.mesa-selection-title')).toBeVisible();
    });
  });
}
