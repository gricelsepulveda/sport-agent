import type {
  FilaKano, Obligatorio, Perfil, PerfilEntrada, TablaKano,
} from './tipos.ts';

export const BONO_FAVORITO = 0.1;
export const BONO_OBJETIVO = 0.05;

const TARIFAS = ['vecino', 'mayor60', 'particular'];
const MODOS = ['pie', 'auto', 'tp'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Completa los campos opcionales con los valores por defecto del contrato. */
export function completarPerfil(p: PerfilEntrada): Perfil {
  return {
    edad: p.edad as number,
    tarifa: p.tarifa as Perfil['tarifa'],
    favoritos: p.favoritos ?? [],
    excluidos: p.excluidos ?? [],
    disponibilidad: p.disponibilidad ?? [],
    modo: p.modo as Perfil['modo'],
    franja: p.franja ?? 'habil_tarde',
    tiempo_max: p.tiempo_max ?? 30,
    presupuesto_max: p.presupuesto_max ?? null,
    intensidad: p.intensidad ?? null,
    objetivo: p.objetivo ?? null,
    solo_con_cupos: p.solo_con_cupos ?? true,
    dirigidos: p.dirigidos ?? [],
    ahp: {
      tiempo_precio: p.ahp?.tiempo_precio ?? 2,
      tiempo_intensidad: p.ahp?.tiempo_intensidad ?? 3,
      precio_intensidad: p.ahp?.precio_intensidad ?? 2,
    },
  };
}

/** Etapa 1: clasifica los campos del perfil y detecta obligatorios faltantes. */
export function clasificarKano(entrada: PerfilEntrada, celda: string | null | undefined): TablaKano {
  const p = completarPerfil(entrada);
  const disponibilidadOk =
    p.disponibilidad.length > 0 &&
    p.disponibilidad.every((t) => HORA.test(t.inicio) && HORA.test(t.fin) && t.inicio < t.fin);

  const fila = (
    campo: string, categoria: FilaKano['categoria'], uso: string,
    valor: FilaKano['valor'], completo = true,
  ): FilaKano => ({ campo, categoria, uso, valor, completo });

  const lista = (xs: string[]) => (xs.length ? xs.join(', ') : null);
  const tramos = p.disponibilidad.map((t) => `${t.dia} ${t.inicio}–${t.fin}`);

  const filas: FilaKano[] = [
    fila('celda', 'obligatorio', 'filtro', celda || null, Boolean(celda)),
    fila('edad', 'obligatorio', 'filtro', numero(p.edad) ? p.edad : null, numero(p.edad) && p.edad >= 0),
    fila('tarifa', 'obligatorio', 'filtro', p.tarifa ?? null, TARIFAS.includes(p.tarifa)),
    fila('disponibilidad', 'obligatorio', 'filtro', lista(tramos), disponibilidadOk),
    fila('modo', 'obligatorio', 'filtro', p.modo ?? null, MODOS.includes(p.modo)),
    fila('excluidos', 'obligatorio', 'filtro', lista(p.excluidos)),
    fila('presupuesto_max', 'obligatorio', 'filtro', p.presupuesto_max),
    fila('tiempo_max', 'obligatorio', 'filtro', p.tiempo_max),
    fila('solo_con_cupos', 'obligatorio', 'filtro', p.solo_con_cupos),
    fila('dirigidos', 'obligatorio', 'filtro', lista(p.dirigidos)),
    fila('tiempo', 'desempeno', 'criterio', 'menos minutos es mejor'),
    fila('precio', 'desempeno', 'criterio', 'menos precio es mejor'),
    fila('intensidad', 'desempeno', 'criterio', p.intensidad),
    fila('favoritos', 'atractivo', `bonificación ${BONO_FAVORITO}`, lista(p.favoritos)),
    fila('objetivo', 'atractivo', `bonificación ${BONO_OBJETIVO}`, p.objetivo),
  ];

  const faltantes = filas.filter((f) => !f.completo).map((f) => f.campo as Obligatorio);
  return { filas, faltantes };
}
