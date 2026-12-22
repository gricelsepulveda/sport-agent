import type { DatosWeb } from './datos.ts';
import type { Resultado } from './motor/tipos.ts';

const TIMEOUT_MS = 25_000;

/** Arma el cuerpo de POST /api/agente: solo celda, perfil y resultados resumidos. */
export function armarSolicitud(r: Resultado, datos: DatosWeb, pregunta: string) {
  const { filtros, ahp, topsis, sensibilidad, perfil, celda } = r;
  if (!perfil || !celda || !filtros || !ahp) throw new Error('No hay resultados que explicar');
  const talleres = new Map(datos.talleres.map((t) => [t.id, t]));
  const recintos = new Map(datos.recintos.map((x) => [x.id, x.nombre]));
  const filas = new Map(topsis?.filas.map((f) => [f.id, f]));

  return {
    celda,
    perfil,
    resultados: {
      estado: r.estado,
      fecha_datos: datos.fecha,
      talleres_evaluados: filtros.total,
      talleres_factibles: filtros.factibles.length,
      pesos: { tiempo: ahp.pesos[0], precio: ahp.pesos[1], intensidad: ahp.pesos[2] },
      razon_consistencia: ahp.cr,
      ranking: r.recomendaciones.map((g) => {
        const t = talleres.get(g.id)!;
        const f = filas.get(g.id)!;
        return {
          posicion: g.posicion,
          nombre: t.nombre,
          disciplina: t.disciplina,
          recinto: recintos.get(t.recinto_id) ?? t.recinto_id,
          minutos: f.minutos,
          precio_mensual: f.precio,
          horarios: t.horarios,
          otros_horarios: g.otros_horarios.length,
          cupos: t.cupos_disponibles,
          intensidad_supuesta: t.intensidad,
          favorito: f.favorito,
          calza_objetivo: f.objetivo,
          puntaje: Math.round(f.puntaje * 1000) / 1000,
          robusta: sensibilidad?.robustas[g.clave] ?? null,
        };
      }),
      estable: sensibilidad?.estable ?? null,
      escenarios_que_cambian: sensibilidad?.escenarios_que_cambian ?? [],
      sugerencias: filtros.sugerencias,
      combinacion: filtros.combinacion && {
        motivos: filtros.combinacion.motivos,
        // Nombres explícitos: DeepSeek juntó el total con los minutos del ejemplo (corrida 1).
        total_sin_limite: filtros.combinacion.recupera,
        ejemplo: talleres.get(filtros.combinacion.ejemplo.id)!.nombre,
        minutos_para_ejemplo: filtros.combinacion.ejemplo.tiempo_max,
        presupuesto_para_ejemplo: filtros.combinacion.ejemplo.presupuesto_max,
      },
    },
    ...(pregunta.trim() ? { pregunta: pregunta.trim() } : {}),
  };
}

export interface Explicacion {
  texto: string;
  modelo: string;
  version_agente: string;
}

/** Se llegó a un límite de uso: por minuto (Netlify) o diario (la función). */
export class LimiteDeUso extends Error {}

export async function pedirExplicacion(solicitud: object): Promise<Explicacion> {
  const r = await fetch('/api/agente', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(solicitud),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (r.status === 429) throw new LimiteDeUso();
  if (!r.ok) throw new Error(`Estado ${r.status}`);
  const datos = await r.json() as Partial<Explicacion>;
  if (typeof datos.texto !== 'string') throw new Error('Respuesta inesperada');
  return { texto: datos.texto, modelo: String(datos.modelo), version_agente: String(datos.version_agente) };
}
