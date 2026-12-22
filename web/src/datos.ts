import type { Datos } from './motor/tipos.ts';
import type { Calles } from './ubicacion.ts';

export interface Celda {
  id: string;
  lat: number;
  lon: number;
  borde: boolean;
}

export interface DatosWeb extends Datos {
  celdas: Celda[];
  /** Fecha ISO del snapshot, si está publicada. */
  fecha: string | null;
}

async function leer<T>(nombre: string): Promise<T> {
  const r = await fetch(`/data/${nombre}.json`);
  // Un servidor de archivos puede responder con el HTML del sitio si falta el JSON.
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) {
    throw new Error(`No se pudo leer ${nombre}.json`);
  }
  return r.json() as Promise<T>;
}

let calles: Promise<Calles> | undefined;
/** Se descarga recién al buscar una dirección. */
export const cargarCalles = () => (calles ??= leer<Calles>('calles').catch((e: unknown) => {
  calles = undefined;
  throw e;
}));

interface Metadata {
  talleres?: { fecha_snapshot?: string };
}

export async function cargarDatos(): Promise<DatosWeb> {
  const [talleres, recintos, tiempos, celdas, metadata] = await Promise.all([
    leer<Datos['talleres']>('talleres'),
    leer<Datos['recintos']>('recintos'),
    leer<Datos['tiempos']>('tiempos'),
    leer<{ celdas: Celda[] }>('celdas'),
    leer<Metadata>('metadata').catch((): Metadata => ({})),
  ]);
  return {
    talleres, recintos, tiempos,
    celdas: celdas.celdas,
    fecha: metadata.talleres?.fecha_snapshot ?? null,
  };
}
