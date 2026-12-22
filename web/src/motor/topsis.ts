import { BONO_FAVORITO, BONO_OBJETIVO } from './kano.ts';
import type {
  Factible, FilaTopsis, Grupo, Nivel, Perfil, TablaTopsis, Terna,
} from './tipos.ts';

const VALOR_NIVEL: Record<Nivel, number> = { baja: 1, moderada: 2, alta: 3 };
const EJES = [0, 1, 2] as const;
/** Tiempo y precio son costos; el ajuste de intensidad es beneficio. */
const ES_COSTO = [true, true, false] as const;

export const claveGrupo = (disciplina: string, recintoId: string) => `${disciplina}|${recintoId}`;

export function ajusteIntensidad(preferida: Nivel | null, taller: Nivel): number {
  return preferida === null
    ? 1
    : 1 - Math.abs(VALOR_NIVEL[preferida] - VALOR_NIVEL[taller]) / 2;
}

const redondear9 = (x: number) => Math.round(x * 1e9) / 1e9;

function comparar(a: FilaTopsis, b: FilaTopsis): number {
  return redondear9(b.puntaje) - redondear9(a.puntaje) ||
    a.minutos - b.minutos ||
    a.precio - b.precio ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Une talleres de igual disciplina y recinto; `filas` viene ordenado. */
export function agrupar(filas: FilaTopsis[]): Grupo[] {
  const grupos = new Map<string, Grupo>();
  for (const f of filas) {
    const g = grupos.get(f.clave_grupo);
    if (g) g.otros_horarios.push(f.id);
    else {
      grupos.set(f.clave_grupo, {
        posicion: grupos.size + 1, clave: f.clave_grupo, id: f.id,
        puntaje: f.puntaje, otros_horarios: [],
      });
    }
  }
  return [...grupos.values()];
}

/** Etapa 4: TOPSIS con bonificación Kano. Requiere al menos un factible. */
export function calcularTopsis(factibles: Factible[], pesos: Terna, perfil: Perfil): TablaTopsis {
  const valores = factibles.map(({ taller, minutos, precio }): Terna =>
    [minutos, precio, ajusteIntensidad(perfil.intensidad, taller.intensidad)]);
  const normas = EJES.map((j) => Math.sqrt(valores.reduce<number>((s, v) => s + v[j] ** 2, 0))) as Terna;
  const normalizados = valores.map((v) =>
    EJES.map((j) => (normas[j] === 0 ? 0 : v[j] / normas[j])) as Terna);
  const ponderados = normalizados.map((v) => EJES.map((j) => v[j] * pesos[j]) as Terna);

  const extremo = (j: 0 | 1 | 2, mejor: boolean) => {
    const columna = ponderados.map((v) => v[j]);
    return ES_COSTO[j] === mejor ? Math.min(...columna) : Math.max(...columna);
  };
  const ideal = EJES.map((j) => extremo(j, true)) as Terna;
  const anti_ideal = EJES.map((j) => extremo(j, false)) as Terna;
  const distancia = (v: Terna, ref: Terna) =>
    Math.sqrt(EJES.reduce<number>((s, j) => s + (v[j] - ref[j]) ** 2, 0));

  const filas = factibles.map(({ taller, minutos, precio }, i): FilaTopsis => {
    const d_mas = distancia(ponderados[i]!, ideal);
    const d_menos = distancia(ponderados[i]!, anti_ideal);
    const cercania = d_mas + d_menos === 0 ? 0.5 : d_menos / (d_mas + d_menos);
    const favorito = perfil.favoritos.includes(taller.disciplina);
    const objetivo = perfil.objetivo !== null && taller.objetivos.includes(perfil.objetivo);
    const puntaje =
      (cercania + (favorito ? BONO_FAVORITO : 0) + (objetivo ? BONO_OBJETIVO : 0)) /
      (1 + BONO_FAVORITO + BONO_OBJETIVO);
    return {
      posicion: 0, id: taller.id, clave_grupo: claveGrupo(taller.disciplina, taller.recinto_id),
      minutos, precio, ajuste: valores[i]![2], normalizado: normalizados[i]!,
      ponderado: ponderados[i]!, d_mas, d_menos, cercania, favorito, objetivo, puntaje,
    };
  }).sort(comparar);
  filas.forEach((f, i) => { f.posicion = i + 1; });

  return { pesos, normas, ideal, anti_ideal, filas, grupos: agrupar(filas) };
}
