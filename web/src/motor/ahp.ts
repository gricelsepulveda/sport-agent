import { CRITERIOS, type ComparacionesAhp, type TablaAhp, type Terna } from './tipos.ts';

const INDICE_ALEATORIO_3 = 0.58;
export const CR_MAXIMO = 0.1;

const sumar = (v: Terna) => v[0] + v[1] + v[2];
const multiplicar = (m: Terna[], v: Terna): Terna =>
  m.map((f) => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]) as Terna;

/** Etapa 3: pesos por autovector principal (iteración de potencias) y consistencia. */
export function calcularAhp(c: ComparacionesAhp): TablaAhp {
  for (const v of Object.values(c)) {
    if (!Number.isFinite(v) || v <= 0) {
      throw new RangeError('Las comparaciones AHP deben ser números positivos.');
    }
  }
  const { tiempo_precio: tp, tiempo_intensidad: ti, precio_intensidad: pi } = c;
  const matriz: Terna[] = [
    [1, tp, ti],
    [1 / tp, 1, pi],
    [1 / ti, 1 / pi, 1],
  ];

  let pesos: Terna = [1 / 3, 1 / 3, 1 / 3];
  for (let i = 0; i < 10_000; i++) {
    const y = multiplicar(matriz, pesos);
    const s = sumar(y);
    const nuevo = y.map((x) => x / s) as Terna;
    const cambio = Math.max(...nuevo.map((x, j) => Math.abs(x - pesos[j]!)));
    pesos = nuevo;
    if (cambio < 1e-15) break;
  }

  // Los pesos suman 1, así que la suma de A·w es el autovalor principal.
  const lambda = sumar(multiplicar(matriz, pesos));
  const ci = (lambda - 3) / 2;
  const cr = ci / INDICE_ALEATORIO_3;
  return {
    criterios: CRITERIOS, comparaciones: { ...c }, matriz, pesos, lambda, ci, cr,
    consistente: cr <= CR_MAXIMO,
  };
}
