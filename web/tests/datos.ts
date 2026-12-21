import type { Datos, Perfil, Taller } from '../src/motor/tipos.ts';
import perfil from './fixtures/perfil.json';
import recintos from './fixtures/recintos.json';
import talleres from './fixtures/talleres.json';
import tiempos from './fixtures/tiempos.json';

export const datos = { talleres, recintos, tiempos } as unknown as Datos;
export const perfilBase = perfil as Perfil;
export const CELDA = tiempos.celdas[0]!;

export const tallerBase = datos.talleres[0]!;
export const taller = (cambios: Partial<Taller>): Taller => ({ ...tallerBase, ...cambios });

/** Un mundo de una celda y los recintos indicados, con minutos fijos en todo modo y franja. */
export function mundo(ts: Taller[], minutos: Record<string, number | null>): Datos {
  const ids = Object.keys(minutos);
  const tabla = [ids.map((id) => minutos[id]!)];
  const franjas = () => ({ habil_tarde: tabla, sabado: tabla, domingo: tabla });
  return {
    talleres: ts,
    recintos: ids.map((id) => ({ id, nombre: id, direccion: null, lat: -33.45, lon: -70.6 })),
    tiempos: {
      corte_min: 60, modos: ['pie', 'auto', 'tp'],
      franjas: ['habil_tarde', 'sabado', 'domingo'],
      celdas: ['c'], recintos: ids,
      minutos: { pie: franjas(), auto: franjas(), tp: franjas() },
    },
  };
}
