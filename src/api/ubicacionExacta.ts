export type Punto = { lat: number; lon: number };
export type Posicion = Punto | 'negada' | 'sin-senal' | null;

export function valida(p: Posicion): p is Punto {
  return !!p && typeof p === 'object' && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90
    && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
}

// No se conserva el objeto del navegador, su error ni otros datos de la posición.
export function pedirExacta(adulto: unknown): Promise<Posicion> {
  if (adulto !== true) return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const p = { lat: coords.latitude, lon: coords.longitude };
        resolve(valida(p) ? p : 'sin-senal');
      }, e => resolve(e.code === 1 ? 'negada' : 'sin-senal'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
    } catch { resolve('sin-senal'); }
  });
}
