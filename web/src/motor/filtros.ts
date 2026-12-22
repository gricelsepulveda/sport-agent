import type {
  Combinacion, Datos, Evaluado, Factible, Franja, Motivo, Perfil, Sugerencia, TablaFiltros, Taller, Tramo,
} from './tipos.ts';

const MOTIVOS: readonly Motivo[] = [
  'sin_ubicacion', 'edad', 'excluida', 'dirigido', 'tarjeta_vecino', 'horario', 'presupuesto', 'cupos', 'tiempo',
];
const NO_SUGERIBLES: readonly Motivo[] = ['edad', 'dirigido', 'tarjeta_vecino', 'sin_ubicacion'];

/** Minutos por recinto desde una celda; null si no hay ruta o supera el corte. */
export function buscadorMinutos(datos: Datos, celda: string, perfil: Perfil, franja: Franja) {
  const { tiempos } = datos;
  const fila = tiempos.minutos[perfil.modo]?.[franja]?.[tiempos.celdas.indexOf(celda)];
  const columna = new Map(tiempos.recintos.map((id, i) => [id, i]));
  return (recintoId: string): number | null => {
    const i = columna.get(recintoId);
    return i === undefined ? null : (fila?.[i] ?? null);
  };
}

/** «miércoles» y «miercoles» son el mismo día. */
const normalizarDia = (dia: string) =>
  dia.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Todas las sesiones deben caber enteras en un tramo del mismo día. */
export function calzaHorario(horarios: Tramo[], disponibilidad: Tramo[]): boolean {
  return horarios.every((h) =>
    disponibilidad.some((d) =>
      normalizarDia(d.dia) === normalizarDia(h.dia) && d.inicio <= h.inicio && h.fin <= d.fin));
}

function motivosDeDescarte(
  t: Taller, p: Perfil, minutos: number | null, tieneUbicacion: boolean,
): Motivo[] {
  const m: Motivo[] = [];
  if (!tieneUbicacion) m.push('sin_ubicacion');
  if ((t.edad_min !== null && p.edad < t.edad_min) || (t.edad_max !== null && p.edad > t.edad_max)) {
    m.push('edad');
  }
  if (p.excluidos.includes(t.disciplina)) m.push('excluida');
  if (t.dirigido_a !== null && !p.dirigidos.includes(t.dirigido_a)) m.push('dirigido');
  if (t.solo_tarjeta_vecino && p.tarifa === 'particular') m.push('tarjeta_vecino');
  if (!calzaHorario(t.horarios, p.disponibilidad)) m.push('horario');
  if (p.presupuesto_max !== null && t.precios[p.tarifa] > p.presupuesto_max) m.push('presupuesto');
  if (p.solo_con_cupos && t.cupos_disponibles === 0) m.push('cupos');
  if (minutos === null || minutos > p.tiempo_max) m.push('tiempo');
  return m;
}

/** Cuántos talleres se recuperan al relajar un único motivo. */
export function sugerir(descartados: Evaluado[]): Sugerencia[] {
  const salida: Sugerencia[] = [];
  for (const motivo of MOTIVOS) {
    if (NO_SUGERIBLES.includes(motivo)) continue;
    const casos = descartados.filter(
      (d) => d.motivos.length === 1 && d.motivos[0] === motivo &&
        // Sin ruta dentro del corte, ningún tiempo máximo lo recupera.
        !(motivo === 'tiempo' && d.minutos === null));
    if (!casos.length) continue;
    const valores =
      motivo === 'tiempo' ? casos.map((c) => c.minutos as number)
      : motivo === 'presupuesto' ? casos.map((c) => c.precio)
      : null;
    salida.push({
      motivo, recupera: casos.length, valor_minimo: valores ? Math.min(...valores) : null,
    });
  }
  return salida.sort((a, b) => b.recupera - a.recupera);
}

/** El menor conjunto de motivos que, relajado a la vez, recupera talleres. */
export function combinar(descartados: Evaluado[]): Combinacion | null {
  const casos = descartados.filter((d) =>
    d.minutos !== null && d.motivos.every((m) => !NO_SUGERIBLES.includes(m)));
  if (!casos.length) return null;
  const minimo = Math.min(...casos.map((c) => c.motivos.length));
  const grupos = new Map<string, Evaluado[]>();
  for (const c of casos.filter((x) => x.motivos.length === minimo)) {
    const clave = [...c.motivos].sort().join(',');
    grupos.set(clave, [...(grupos.get(clave) ?? []), c]);
  }
  const [clave, talleres] = [...grupos].sort(([a, x], [b, y]) => y.length - x.length || (a < b ? -1 : 1))[0]!;
  const mejor = [...talleres].sort((a, b) =>
    a.minutos! - b.minutos! || a.precio - b.precio || (a.id < b.id ? -1 : 1))[0]!;
  return {
    motivos: clave.split(',') as Motivo[], recupera: talleres.length,
    ejemplo: { id: mejor.id, tiempo_max: mejor.minutos!, presupuesto_max: mejor.precio },
  };
}

/** Etapa 2: aplica los filtros duros y conserva todos los motivos de descarte. */
export function filtrar(
  datos: Datos, celda: string, perfil: Perfil, franja: Franja = perfil.franja,
): { factibles: Factible[]; tabla: TablaFiltros } {
  const minutosA = buscadorMinutos(datos, celda, perfil, franja);
  const ubicados = new Set(
    datos.recintos.filter((r) => r.lat !== null && r.lon !== null).map((r) => r.id));

  const factibles: Factible[] = [];
  const tabla: TablaFiltros = {
    total: datos.talleres.length,
    factibles: [],
    descartados: [],
    conteo_motivos: Object.fromEntries(MOTIVOS.map((m) => [m, 0])) as Record<Motivo, number>,
    sugerencias: [],
    combinacion: null,
  };

  for (const taller of datos.talleres) {
    const minutos = minutosA(taller.recinto_id);
    const precio = taller.precios[perfil.tarifa];
    const motivos = motivosDeDescarte(taller, perfil, minutos, ubicados.has(taller.recinto_id));
    const evaluado: Evaluado = {
      id: taller.id, nombre: taller.nombre, disciplina: taller.disciplina,
      recinto_id: taller.recinto_id, minutos, precio, motivos,
    };
    if (motivos.length === 0 && minutos !== null) {
      factibles.push({ taller, minutos, precio });
      tabla.factibles.push(evaluado);
    } else {
      tabla.descartados.push(evaluado);
      for (const m of motivos) tabla.conteo_motivos[m]++;
    }
  }
  if (factibles.length === 0) {
    tabla.sugerencias = sugerir(tabla.descartados);
    if (!tabla.sugerencias.length) tabla.combinacion = combinar(tabla.descartados);
  }
  return { factibles, tabla };
}
