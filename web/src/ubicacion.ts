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
    limit: '10',
    addressdetails: '1',
    countrycodes: 'cl',
    viewbox: [Math.min(...lons), Math.max(...lats), Math.max(...lons), Math.min(...lats)].join(','),
    bounded: '1',
    'accept-language': 'es',
  }).toString();
  return url.href;
}

/** [número, lat, lon]; un 1 al final marca el extremo de la calle, con número estimado. */
type Fila = [number, number, number, 1?];
/** Calle → filas ordenadas por número. */
export type Calles = Record<string, Fila[]>;

const TIPOS: Record<string, string> = {
  avenida: 'avenida', av: 'avenida', avda: 'avenida', ave: 'avenida', calle: 'calle',
  pasaje: 'pasaje', pje: 'pasaje', psje: 'pasaje', pasage: 'pasaje',
};
const OMITIDAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y']);

/** «Av. Zañartu» → { tipo: 'avenida', clave: 'zanartu' }: sin tildes, eñes ni mayúsculas. */
export function normalizarCalle(nombre: string): { tipo: string | null; clave: string } {
  const palabras = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const tipo = palabras.length > 1 ? TIPOS[palabras[0]!] ?? null : null;
  return { tipo, clave: (tipo ? palabras.slice(1) : palabras).filter((p) => !OMITIDAS.has(p)).join(' ') };
}

/** Separa calle y número, sin comuna, departamento ni casa. */
export function partirDireccion(texto: string): { calle: string; numero: number | null } {
  const limpio = texto.split(',')[0]!
    .replace(/\s+(depto|dpto|departamento|dep|casa|oficina|of|block|torre)\b.*$/i, '')
    .replace(/\s+(ñuñoa|nunoa)\s*$/i, '').trim();
  const m = /^(.*?\p{L}.*?)\s*(?:\s|#|n[º°.]|n[úu]mero)\s*(\d{1,5})\s*-?[a-z]?$/iu.exec(limpio);
  return m ? { calle: m[1]!.trim(), numero: Number(m[2]) } : { calle: limpio, numero: null };
}

const metros = (a: Fila, b: Fila) => Math.hypot((a[1] - b[1]) * 111_000, (a[2] - b[2]) * 92_600);

/** Máxima diferencia de numeración para usar el número conocido más cercano (unos 400 m). */
const MAX_DIFERENCIA = 400;

/** Busca en el índice propio. Devuelve null si no hay una coincidencia razonable. */
export function buscarEnCalles(texto: string, calles: Calles): Ubicacion | null {
  const { calle, numero } = partirDireccion(texto);
  if (numero === null) return null;
  const { tipo, clave } = normalizarCalle(calle);
  if (!clave) return null;
  let iguales = Object.keys(calles).filter((c) => normalizarCalle(c).clave === clave);
  const mismoTipo = iguales.filter((c) => tipo && normalizarCalle(c).tipo === tipo);
  if (mismoTipo.length) iguales = mismoTipo;

  let mejor: { nombre: string; fila: Fila; diferencia: number } | null = null;
  for (const nombre of iguales) {
    const filas = calles[nombre]!;
    const cubre = filas.length > 1 && filas[0]![0] <= numero && numero <= filas.at(-1)![0];
    for (const fila of filas) {
      if (fila[3] && !cubre) continue;
      const diferencia = Math.abs(fila[0] - numero);
      if (!mejor || diferencia < mejor.diferencia) mejor = { nombre, fila, diferencia };
    }
  }
  if (!mejor || mejor.diferencia > MAX_DIFERENCIA) return null;
  const { nombre, fila } = mejor;
  if (mejor.diferencia === 0 && !fila[3]) {
    return { celda: aCelda(fila[1], fila[2]), detalle: `Encontramos: ${nombre} ${numero}.` };
  }
  const filas = calles[nombre]!;
  const antes = filas.findLast((f) => f[0] <= numero);
  const despues = filas.find((f) => f[0] > numero) ?? filas.findLast((f) => f[0] >= numero);
  if (antes && despues && metros(antes, despues) <= 500) {
    const t = (numero - antes[0]) / (despues[0] - antes[0] || 1);
    return {
      celda: aCelda(antes[1] + t * (despues[1] - antes[1]), antes[2] + t * (despues[2] - antes[2])),
      detalle: `El mapa no trae el número ${numero}. Lo ubicamos en ${nombre} según la numeración de la calle, así que puede variar algunos metros.`,
    };
  }
  return {
    celda: aCelda(fila[1], fila[2]),
    detalle: `El mapa no trae el número ${numero}. Usamos el más cercano que conocemos: ${nombre} ${fila[0]}. `
      + 'Para más precisión, usa tu ubicación.',
  };
}

interface Lugar {
  lat: string;
  lon: string;
  category?: string;
  display_name?: string;
  address?: { house_number?: string; road?: string };
}

/** Busca primero en el índice propio y, si no basta, hace una sola consulta a Nominatim. No guarda nada. */
export async function ubicarPorDireccion(
  direccion: string, celdas: Celda[], cargarCalles: () => Promise<Calles>,
): Promise<Ubicacion> {
  const propia = buscarEnCalles(direccion, await cargarCalles().catch((): Calles => ({})));
  if (propia) return propia;

  let lugares: Lugar[];
  try {
    const r = await fetch(urlNominatim(direccion, celdas), { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error();
    lugares = await r.json();
  } catch {
    throw new ErrorUbicacion('El buscador de direcciones no respondió. Intenta de nuevo o usa tu ubicación.');
  }
  const { numero } = partirDireccion(direccion);
  const exacto = numero === null ? undefined
    : lugares.find((l) => Number.parseInt(l.address?.house_number ?? '', 10) === numero);
  const via = lugares.find((l) => l.category === 'highway');
  // Con número escrito, un barrio o un local de nombre parecido no sirve: puede quedar a kilómetros.
  const lugar = exacto ?? via ?? (numero === null ? lugares[0] : undefined);
  if (!lugar) {
    throw new ErrorUbicacion('No encontramos esa dirección en Ñuñoa. Revisa la calle y el número, o usa tu ubicación.');
  }
  const nombre = lugar.address?.road && (exacto || lugar === via)
    ? lugar.address.road
    : (lugar.display_name ?? '').split(',').slice(0, 2).join(',').trim();
  let detalle = `Encontramos: ${nombre}. Es un punto aproximado; agrega el número para afinar.`;
  if (exacto) detalle = `Encontramos: ${nombre} ${numero}.`;
  else if (numero !== null) {
    detalle = `No encontramos el número ${numero}. Usamos un punto de ${nombre}, que puede quedar lejos del tuyo. `
      + 'Para más precisión, usa tu ubicación.';
  }
  return { celda: aCelda(Number(lugar.lat), Number(lugar.lon)), detalle };
}
