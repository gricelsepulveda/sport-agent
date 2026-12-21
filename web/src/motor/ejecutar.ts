import { calcularAhp } from './ahp.ts';
import { filtrar } from './filtros.ts';
import { clasificarKano, completarPerfil } from './kano.ts';
import { analizarSensibilidad } from './sensibilidad.ts';
import { calcularTopsis } from './topsis.ts';
import type { Datos, PerfilEntrada, Resultado } from './tipos.ts';

const MAX_RECOMENDACIONES = 5;

/** Kano → filtros duros → AHP → TOPSIS → sensibilidad. Función pura. */
export function ejecutar(
  entrada: PerfilEntrada, celda: string | null | undefined, datos: Datos,
): Resultado {
  const kano = clasificarKano(entrada, celda);
  const r: Resultado = {
    estado: 'faltan_datos', celda: celda || null, perfil: null, kano,
    filtros: null, ahp: null, topsis: null, sensibilidad: null, recomendaciones: [],
  };
  if (kano.faltantes.length > 0 || !celda) return r;

  const perfil = completarPerfil(entrada);
  r.perfil = perfil;
  if (!datos.tiempos.celdas.includes(celda)) return { ...r, estado: 'fuera_de_cobertura' };

  const { factibles, tabla } = filtrar(datos, celda, perfil);
  r.filtros = tabla;
  r.ahp = calcularAhp(perfil.ahp);
  if (factibles.length === 0) return { ...r, estado: 'sin_resultados' };
  if (!r.ahp.consistente) return { ...r, estado: 'ahp_inconsistente' };

  r.topsis = calcularTopsis(factibles, r.ahp.pesos, perfil);
  r.sensibilidad = analizarSensibilidad(datos, celda, perfil, r.ahp.pesos, r.topsis.grupos);
  r.recomendaciones = r.topsis.grupos.slice(0, MAX_RECOMENDACIONES);
  return { ...r, estado: 'ok' };
}
