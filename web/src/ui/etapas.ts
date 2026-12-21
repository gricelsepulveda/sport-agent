import type { DatosWeb } from '../datos.ts';
import { CR_MAXIMO } from '../motor/ahp.ts';
import type { Motivo, Resultado } from '../motor/tipos.ts';
import { h, tabla } from './dom.ts';
import {
  CRITERIO, cupos, decimal, enumerar, ESCENARIO, FRANJA, MODO, MOTIVO, NIVEL, OBJETIVO, pesos, plural, porcentaje,
  precio, TARIFA,
} from './formato.ts';

const CAMPO: Record<string, string> = {
  celda: 'Zona (celda H3)', edad: 'Edad', tarifa: 'Tarifa', disponibilidad: 'Horario disponible',
  modo: 'Modo de viaje', excluidos: 'Deportes que no harías', presupuesto_max: 'Presupuesto mensual',
  tiempo_max: 'Viaje máximo', solo_con_cupos: 'Solo con cupos', dirigidos: 'Incluye talleres dirigidos a', tiempo: 'Tiempo de viaje',
  precio: 'Precio', intensidad: 'Intensidad preferida', favoritos: 'Deportes favoritos', objetivo: 'Objetivo',
};
const CATEGORIA = { obligatorio: 'Obligatorio', desempeno: 'Desempeño', atractivo: 'Atractivo' };

function etapa(n: number, nombre: string, hallazgo: string, ...contenido: Node[]) {
  return h('details', { class: 'etapa', id: `etapa-${n}` },
    h('summary', {},
      h('span', { class: 'etapa-n', 'aria-hidden': 'true' }, n),
      h('span', { class: 'etapa-nombre' }, nombre),
      h('span', { class: 'etapa-hallazgo' }, hallazgo)),
    h('div', { class: 'etapa-cuerpo' }, ...contenido));
}

function valorKano(campo: string, valor: string | number | boolean | null): string {
  if (valor === null) return campo === 'presupuesto_max' ? 'Sin límite' : campo === 'dirigidos' ? 'Ninguno' : 'Sin preferencia';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  const v = String(valor);
  switch (campo) {
    case 'presupuesto_max': return pesos(Number(valor));
    case 'dirigidos': return v.replace('inclusivo', 'natación inclusiva');
    case 'tiempo_max': return `${v} min`;
    case 'tarifa': return TARIFA[v as keyof typeof TARIFA] ?? v;
    case 'modo': return MODO[v as keyof typeof MODO] ?? v;
    case 'intensidad': return NIVEL[v as keyof typeof NIVEL] ?? v;
    case 'objetivo': return OBJETIVO[v as keyof typeof OBJETIVO] ?? v;
    default: return v;
  }
}

/** Una sección por etapa ya calculada, con su tabla intermedia. */
export function etapas(r: Resultado, datos: DatosWeb): HTMLElement[] {
  const talleres = new Map(datos.talleres.map((t) => [t.id, t]));
  const recintos = new Map(datos.recintos.map((x) => [x.id, x.nombre]));
  const nombreDe = (id: string) => talleres.get(id)?.nombre ?? id;
  const nombreGrupo = (clave: string) => {
    const corte = clave.lastIndexOf('|');
    return `${clave.slice(0, corte)} en ${recintos.get(clave.slice(corte + 1)) ?? clave.slice(corte + 1)}`;
  };
  const salida: HTMLElement[] = [];

  salida.push(etapa(1, 'Kano', 'Tu perfil, separado en filtros, criterios y bonos',
    tabla('Cómo se usa cada dato de tu perfil', ['Dato', 'Tipo', 'Se usa como', 'Tu respuesta'],
      r.kano.filas.map((f) => [
        CAMPO[f.campo] ?? f.campo, CATEGORIA[f.categoria], f.uso.replace('.', ','), valorKano(f.campo, f.valor)]))));

  if (r.filtros) {
    const f = r.filtros;
    const conteo = (Object.entries(f.conteo_motivos) as [Motivo, number][])
      .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    salida.push(etapa(2, 'Filtros duros', `${f.total} talleres → ${plural(f.factibles.length, 'cumple', 'cumplen')}`,
      tabla('Motivos de descarte (un taller puede tener varios)', ['Motivo', 'Talleres'],
        conteo.map(([m, n]) => [MOTIVO[m], n])),
      tabla('Talleres que cumplen', ['Taller', 'Recinto', 'Minutos', 'Precio', 'Cupos'],
        f.factibles.map((t) => [
          t.nombre, recintos.get(t.recinto_id) ?? t.recinto_id, t.minutos, precio(t.precio),
          cupos(talleres.get(t.id)?.cupos_disponibles ?? null)])),
      tabla('Talleres descartados', ['Taller', 'Minutos', 'Precio', 'Motivos'],
        f.descartados.map((t) => [
          t.nombre, t.minutos ?? 'Sin ruta en 60 min', precio(t.precio),
          t.motivos.map((m) => MOTIVO[m]).join('; ')]))));
  }

  if (r.ahp) {
    const a = r.ahp;
    const mayor = a.pesos.indexOf(Math.max(...a.pesos));
    salida.push(etapa(3, 'AHP', `${CRITERIO[a.criterios[mayor]!]} pesa ${porcentaje(a.pesos[mayor]!)} · CR ${decimal(a.cr)}`,
      tabla('Comparaciones por pares y pesos', ['Criterio', ...a.criterios.map((c) => CRITERIO[c]), 'Peso'],
        a.criterios.map((c, i) => [CRITERIO[c], ...a.matriz[i]!.map((x) => decimal(x, 2)), decimal(a.pesos[i]!, 4)])),
      tabla('Consistencia', ['Indicador', 'Valor'], [
        ['Autovalor principal (λ)', decimal(a.lambda, 4)],
        ['Índice de consistencia (CI)', decimal(a.ci, 4)],
        [`Razón de consistencia (CR), máximo ${decimal(CR_MAXIMO, 2)}`, decimal(a.cr, 4)]])));
  }

  if (r.topsis) {
    const t = r.topsis;
    salida.push(etapa(4, 'TOPSIS', `${plural(t.filas.length, 'taller', 'talleres')} en ${plural(t.grupos.length, 'opción', 'opciones')}`,
      tabla('Puntaje de cada taller que cumple',
        ['Taller', 'Lugar', 'Puntaje', 'Minutos', 'Precio', 'Ajuste de intensidad', 'Distancia al ideal', 'Distancia al anti-ideal', 'Cercanía', 'Favorito', 'Objetivo'],
        t.filas.map((f) => [
          nombreDe(f.id), f.posicion, decimal(f.puntaje, 4), f.minutos, precio(f.precio), decimal(f.ajuste, 1),
          decimal(f.d_mas, 4), decimal(f.d_menos, 4), decimal(f.cercania, 4),
          f.favorito ? '+0,10' : '—', f.objetivo ? '+0,05' : '—'])),
      tabla('Referencias ponderadas', ['Referencia', ...['tiempo', 'precio', 'intensidad'].map((c) => CRITERIO[c as 'tiempo'])], [
        ['Ideal', ...t.ideal.map((x) => decimal(x, 4))],
        ['Anti-ideal', ...t.anti_ideal.map((x) => decimal(x, 4))]])));
  }

  if (r.sensibilidad) {
    const s = r.sensibilidad;
    salida.push(etapa(5, 'Sensibilidad',
      s.estable ? 'Estable en los 4 escenarios' : `Cambia en ${s.escenarios_que_cambian.length} de 4 escenarios`,
      tabla('Qué pasa con las 3 primeras opciones', ['Escenario', 'Peso del tiempo', 'Franja', 'Cumplen', 'Las 3 primeras', '¿Cambian?'],
        s.escenarios.map((e) => [
          ESCENARIO[e.id] ?? e.id, porcentaje(e.pesos[0]), FRANJA[e.franja], e.factibles,
          e.top3.length ? enumerar(e.top3.map(nombreGrupo)) : 'Ninguna', e.igual_al_base ? 'No' : 'Sí']))));
  }
  return salida;
}
