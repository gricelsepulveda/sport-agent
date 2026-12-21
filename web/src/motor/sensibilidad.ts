import { filtrar } from './filtros.ts';
import { calcularTopsis } from './topsis.ts';
import {
  FRANJAS, type Datos, type Escenario, type Franja, type Grupo, type Perfil,
  type TablaSensibilidad, type Terna,
} from './tipos.ts';

const PESO_TIEMPO_MAX = 0.95;

/** Cambia el peso del tiempo y reescala los otros dos para que sumen 1. */
export function reescalarTiempo(pesos: Terna, factor: number): Terna {
  const tiempo = Math.min(pesos[0] * factor, PESO_TIEMPO_MAX);
  const k = (1 - tiempo) / (pesos[1] + pesos[2]);
  return [tiempo, pesos[1] * k, pesos[2] * k];
}

const clavesTop3 = (grupos: Grupo[]) => grupos.slice(0, 3).map((g) => g.clave);

/** Etapa 5: repite filtros + TOPSIS en cuatro escenarios y compara el top 3. */
export function analizarSensibilidad(
  datos: Datos, celda: string, perfil: Perfil, pesos: Terna, base: Grupo[],
): TablaSensibilidad {
  const base_top3 = clavesTop3(base);

  const correr = (id: string, w: Terna, franja: Franja): Escenario => {
    const { factibles } = filtrar(datos, celda, perfil, franja);
    const top3 = factibles.length ? clavesTop3(calcularTopsis(factibles, w, perfil).grupos) : [];
    return {
      id, pesos: w, franja, factibles: factibles.length, top3,
      igual_al_base: top3.length === base_top3.length && base_top3.every((c) => top3.includes(c)),
    };
  };

  const escenarios = [
    correr('tiempo_mas_20', reescalarTiempo(pesos, 1.2), perfil.franja),
    correr('tiempo_menos_20', reescalarTiempo(pesos, 0.8), perfil.franja),
    ...FRANJAS.filter((f) => f !== perfil.franja).map((f) => correr(`franja_${f}`, pesos, f)),
  ];
  const escenarios_que_cambian = escenarios.filter((e) => !e.igual_al_base).map((e) => e.id);

  return {
    base_top3,
    escenarios,
    robustas: Object.fromEntries(
      base_top3.map((c) => [c, escenarios.every((e) => e.top3.includes(c))])),
    estable: escenarios_que_cambian.length === 0,
    escenarios_que_cambian,
  };
}
