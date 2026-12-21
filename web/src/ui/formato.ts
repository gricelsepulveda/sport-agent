import type { Criterio, Franja, Modo, Motivo, Nivel, Objetivo, Tarifa, Tramo } from '../motor/tipos.ts';

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
export const precio = (n: number) => (n === 0 ? 'Gratis' : clp.format(n));
export const pesos = (n: number) => clp.format(n);
export const decimal = (n: number, d = 3) =>
  n.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const porcentaje = (n: number) =>
  n.toLocaleString('es-CL', { style: 'percent', maximumFractionDigits: 0 });
const y = new Intl.ListFormat('es', { type: 'conjunction' });
export const enumerar = (xs: string[]) => y.format(xs);
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Las fechas AAAA-MM-DD se leen como día local, sin corrimiento por zona horaria. */
export function fecha(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return iso;
  return new Date(a, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** «lunes y miércoles, 19:00–20:00»: junta los días que comparten hora. */
export function horario(tramos: Tramo[]): string {
  if (!tramos.length) return 'Horario no publicado';
  const porHora = new Map<string, string[]>();
  for (const t of tramos) {
    const hora = `${t.inicio}–${t.fin}`;
    porHora.set(hora, [...(porHora.get(hora) ?? []), t.dia]);
  }
  return [...porHora].map(([hora, dias]) => `${enumerar(dias)}, ${hora}`).join(' · ');
}

export const cupos = (n: number | null) =>
  n === null ? 'Sin límite de cupos' : n === 0 ? 'Sin cupos' : plural(n, 'cupo', 'cupos');

export const MODO: Record<Modo, string> = { pie: 'a pie', auto: 'en auto', tp: 'en transporte público' };
export const FRANJA: Record<Franja, string> = {
  habil_tarde: 'día hábil en la tarde', sabado: 'sábado en la mañana', domingo: 'domingo en la mañana',
};
export const NIVEL: Record<Nivel, string> = { baja: 'baja', moderada: 'media', alta: 'alta' };
export const OBJETIVO: Record<Objetivo, string> = {
  salud: 'salud', socializar: 'socializar', competir: 'competir', relajarse: 'relajarse',
};
export const TARIFA: Record<Tarifa, string> = {
  vecino: 'con Tarjeta Vecino', mayor60: '60 años o más', particular: 'particular',
};
export const CRITERIO: Record<Criterio, string> = {
  tiempo: 'Tiempo', precio: 'Precio', intensidad: 'Intensidad',
};
export const MOTIVO: Record<Motivo, string> = {
  sin_ubicacion: 'Recinto sin ubicación conocida',
  edad: 'Edad fuera de rango',
  excluida: 'Deporte que no harías',
  dirigido: 'Dirigido a un grupo que no marcaste',
  tarjeta_vecino: 'Exige Tarjeta Vecino',
  horario: 'No calza con tu horario',
  presupuesto: 'Supera tu presupuesto',
  cupos: 'Sin cupos',
  tiempo: 'Queda muy lejos',
};
export const ESCENARIO: Record<string, string> = {
  tiempo_mas_20: 'El tiempo pesa 20% más',
  tiempo_menos_20: 'El tiempo pesa 20% menos',
  franja_habil_tarde: 'Viajas un día hábil en la tarde',
  franja_sabado: 'Viajas un sábado en la mañana',
  franja_domingo: 'Viajas un domingo en la mañana',
};
