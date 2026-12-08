/** La URL vive hasta el dibujo. El worker recibe únicamente el canvas reducido y se termina al salir. */
export function decodificarQr(foto: File, signal: AbortSignal): Promise<string | null> {
  if (signal.aborted) return Promise.resolve(null);
  return new Promise(resolve => {
    const imagen = new Image();
    const canvas = document.createElement('canvas');
    let url: string | undefined;
    let worker: Worker | undefined;
    let cerrado = false;
    const limite = performance.now() + 4000;
    const terminar = (texto: string | null) => {
      if (cerrado) return;
      cerrado = true;
      clearTimeout(reloj);
      signal.removeEventListener('abort', cancelar);
      imagen.onload = imagen.onerror = null;
      imagen.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      canvas.width = canvas.height = 0;
      worker?.terminate();
      resolve(performance.now() <= limite ? texto : null);
    };
    const cancelar = () => terminar(null);
    const reloj = setTimeout(cancelar, 4000);
    signal.addEventListener('abort', cancelar, { once: true });
    imagen.onerror = cancelar;
    imagen.onload = () => {
      try {
        const escala = Math.min(1, 1600 / Math.max(imagen.naturalWidth, imagen.naturalHeight));
        canvas.width = Math.round(imagen.naturalWidth * escala);
        canvas.height = Math.round(imagen.naturalHeight * escala);
        const ctx = canvas.getContext('2d');
        if (!ctx || Math.min(canvas.width, canvas.height) < 21) return cancelar();
        ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);
        const datos = ctx.getImageData(0, 0, canvas.width, canvas.height);
        canvas.width = canvas.height = 0;
        imagen.removeAttribute('src');
        if (url) { URL.revokeObjectURL(url); url = undefined; }
        worker = new Worker(new URL('./decodificarQr.worker.ts', import.meta.url), { type: 'module' });
        worker.onerror = cancelar;
        worker.onmessage = e => terminar(typeof e.data === 'string' ? e.data : null);
        worker.postMessage(datos, [datos.data.buffer]);
      } catch { cancelar(); }
    };
    try {
      url = URL.createObjectURL(foto);
      imagen.src = url;
    } catch { cancelar(); }
  });
}
