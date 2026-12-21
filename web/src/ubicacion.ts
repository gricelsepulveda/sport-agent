import { latLngToCell } from 'h3-js';
import type { Celda } from './datos.ts';

/** Las coordenadas exactas solo existen dentro de estas funciones: salen como celda H3. */
export const aCelda = (lat: number, lon: number) => latLngToCell(lat, lon, 9);

export interface Ubicacion {
  celda: string;
  detalle: string;
}

export class ErrorUbicacion extends Error {}

export function ubicarPorNavegador(): Promise<Ubicacion> {
  return new Promise((resolver, rechazar) => {
    if (!('geolocation' in navigator)) {
      rechazar(new ErrorUbicacion('Tu navegador no permite ubicarte. Escribe tu dirección.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolver({
        celda: aCelda(coords.latitude, coords.longitude),
        detalle: 'Usamos la ubicación de tu dispositivo.',
      }),
      (e) => rechazar(new ErrorUbicacion(
        e.code === e.PERMISSION_DENIED
          ? 'No diste permiso de ubicación. Escribe tu dirección.'
          : 'No pudimos ubicarte. Escribe tu dirección.')),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

/** Rectángulo de búsqueda: lon/lat extremos de las celdas con cobertura. */
export function urlNominatim(direccion: string, celdas: Celda[]): string {
  const lats = celdas.map((c) => c.lat);
  const lons = celdas.map((c) => c.lon);
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    q: `${direccion}, Ñuñoa, Chile`,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'cl',
    viewbox: [Math.min(...lons), Math.max(...lats), Math.max(...lons), Math.min(...lats)].join(','),
    bounded: '1',
    'accept-language': 'es',
  }).toString();
  return url.href;
}

/** Una sola consulta a Nominatim. No se guarda ni la dirección ni la respuesta. */
export async function ubicarPorDireccion(direccion: string, celdas: Celda[]): Promise<Ubicacion> {
  let lugares: { lat: string; lon: string; place_rank?: number; display_name?: string }[];
  try {
    const r = await fetch(urlNominatim(direccion, celdas), { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error();
    lugares = await r.json();
  } catch {
    throw new ErrorUbicacion('El buscador de direcciones no respondió. Intenta de nuevo o usa tu ubicación.');
  }
  const lugar = lugares[0];
  if (!lugar) {
    throw new ErrorUbicacion('No encontramos esa dirección en Ñuñoa. Prueba con calle y número.');
  }
  const nombre = (lugar.display_name ?? '').split(',').slice(0, 2).join(',').trim();
  const aproximada = (lugar.place_rank ?? 30) < 30;
  return {
    celda: aCelda(Number(lugar.lat), Number(lugar.lon)),
    detalle: `Encontramos: ${nombre}.${aproximada ? ' Es un punto aproximado; agrega el número para afinar.' : ''}`,
  };
}
