import { describe, expect, it } from 'vitest';
import { calcularAhp } from '../src/motor/ahp.ts';
import { ejecutar } from '../src/motor/ejecutar.ts';
import { calzaHorario, filtrar } from '../src/motor/filtros.ts';
import { reescalarTiempo } from '../src/motor/sensibilidad.ts';
import { ajusteIntensidad, calcularTopsis } from '../src/motor/topsis.ts';
import type { Factible, Motivo, Perfil, Taller } from '../src/motor/tipos.ts';
import { CELDA, datos, mundo, perfilBase, taller } from './datos.ts';

const perfil = (c: Partial<Perfil> = {}): Perfil => ({ ...perfilBase, favoritos: [], excluidos: [], ...c });

describe('Kano', () => {
  it('no calcula y nombra cada obligatorio faltante', () => {
    const r = ejecutar({}, null, datos);
    expect(r.estado).toBe('faltan_datos');
    expect(r.kano.faltantes).toEqual(['celda', 'edad', 'tarifa', 'disponibilidad', 'modo']);
    expect(r.filtros).toBeNull();
  });

  it('acepta edad 0 y rechaza tramos invertidos', () => {
    const r = ejecutar(
      { ...perfilBase, edad: 0, disponibilidad: [{ dia: 'lunes', inicio: '20:00', fin: '18:00' }] },
      CELDA, datos);
    expect(r.kano.faltantes).toEqual(['disponibilidad']);
  });

  it('completa los opcionales con los valores del contrato', () => {
    const { edad, tarifa, disponibilidad, modo } = perfilBase;
    const r = ejecutar({ edad, tarifa, disponibilidad, modo }, CELDA, datos);
    expect(r.perfil).toMatchObject({
      franja: 'habil_tarde', tiempo_max: 30, presupuesto_max: null, solo_con_cupos: true,
      ahp: { tiempo_precio: 2, tiempo_intensidad: 3, precio_intensidad: 2 },
    });
  });
});

describe('filtros duros', () => {
  const motivos = (t: Partial<Taller>, p: Partial<Perfil> = {}, min: number | null = 10) =>
    filtrar(mundo([taller({ recinto_id: 'r', ...t })], { r: min }), 'c', perfil(p))
      .tabla.descartados[0]?.motivos ?? [];

  it.each<[Motivo, Partial<Taller>, Partial<Perfil>, number | null]>([
    ['edad', { edad_min: 60 }, {}, 10],
    ['edad', { edad_max: 12 }, {}, 10],
    ['excluida', { disciplina: 'Karate' }, { excluidos: ['Karate'] }, 10],
    ['dirigido', { dirigido_a: 'mujeres' }, {}, 10],
    ['dirigido', { dirigido_a: 'hombres' }, { dirigidos: ['mujeres'] }, 10],
    ['tarjeta_vecino', { solo_tarjeta_vecino: true }, { tarifa: 'particular' }, 10],
    ['horario', { horarios: [{ dia: 'sábado', inicio: '10:00', fin: '11:00' }] }, {}, 10],
    ['presupuesto', { precios: { vecino: 25001, mayor60: 0, particular: 0 } }, {}, 10],
    ['cupos', { cupos_disponibles: 0 }, {}, 10],
    ['tiempo', {}, {}, 31],
    ['tiempo', {}, {}, null],
  ])('descarta por %s', (motivo, t, p, min) => {
    expect(motivos(t, p, min)).toEqual([motivo]);
  });

  it('incluye un taller dirigido solo si la persona lo pide', () => {
    expect(motivos({ dirigido_a: 'mujeres' }, { dirigidos: ['mujeres'] })).toEqual([]);
  });

  it('si un solo cambio no basta, propone la combinación mínima', () => {
    const caro = { vecino: 40000, mayor60: 0, particular: 0 };
    const d = mundo([
      taller({ id: 'a', recinto_id: 'lejos', precios: caro }),
      taller({ id: 'b', recinto_id: 'mas_lejos', precios: caro }),
      taller({ id: 'c', recinto_id: 'lejos', precios: caro, cupos_disponibles: 0 }),
      taller({ id: 'd', recinto_id: 'lejos', edad_min: 60 }),
      taller({ id: 'e', recinto_id: 'sin_ruta', cupos_disponibles: 0 }),
    ], { lejos: 35, mas_lejos: 45, sin_ruta: null });
    const { sugerencias, combinacion } = ejecutar(perfil(), 'c', d).filtros!;
    expect(sugerencias).toEqual([]);
    expect(combinacion).toEqual({
      motivos: ['presupuesto', 'tiempo'], recupera: 2,
      ejemplo: { id: 'a', tiempo_max: 35, presupuesto_max: 40000 },
    });
  });

  it('conserva los casos en el borde exacto', () => {
    expect(motivos({
      edad_min: 34, edad_max: 34, cupos_disponibles: null,
      precios: { vecino: 25000, mayor60: 0, particular: 0 },
      horarios: [{ dia: 'lunes', inicio: '18:00', fin: '21:00' }],
    }, {}, 30)).toEqual([]);
  });

  it('acumula todos los motivos', () => {
    expect(motivos({ edad_min: 60, cupos_disponibles: 0 }, {}, 50)).toEqual(['edad', 'cupos', 'tiempo']);
  });

  it('marca sin_ubicacion cuando el recinto no tiene coordenadas', () => {
    const { tabla } = filtrar(datos, CELDA, perfil());
    expect(tabla.descartados.find((d) => d.id === 't13')!.motivos).toEqual(['sin_ubicacion', 'tiempo']);
    expect(tabla.factibles.length + tabla.descartados.length).toBe(tabla.total);
  });

  it('exige que quepan todas las sesiones, cada una en un solo tramo', () => {
    const lunes = { dia: 'lunes', inicio: '19:00', fin: '20:00' };
    expect(calzaHorario([lunes, { ...lunes, dia: 'martes' }], [{ dia: 'lunes', inicio: '18:00', fin: '21:00' }])).toBe(false);
    expect(calzaHorario([lunes], [
      { dia: 'lunes', inicio: '18:00', fin: '19:30' }, { dia: 'lunes', inicio: '19:30', fin: '21:00' },
    ])).toBe(false);
  });

  it('reconoce los días con y sin tilde', () => {
    const h = { dia: 'miércoles', inicio: '19:00', fin: '20:00' };
    expect(calzaHorario([h], [{ ...h, dia: 'miercoles' }])).toBe(true);
  });

  it('sugiere qué relajar y desde qué valor, sin proponer edad ni recintos sin ruta', () => {
    const caro = { vecino: 40000, mayor60: 0, particular: 0 };
    const d = mundo([
      taller({ id: 'a', recinto_id: 'lejos' }),
      taller({ id: 'b', recinto_id: 'mas_lejos' }),
      taller({ id: 'c', recinto_id: 'sin_ruta' }),
      taller({ id: 'd', recinto_id: 'cerca', precios: caro }),
      taller({ id: 'e', recinto_id: 'cerca', edad_min: 60 }),
      taller({ id: 'f', recinto_id: 'lejos', precios: caro }),
    ], { cerca: 5, lejos: 35, mas_lejos: 45, sin_ruta: null });
    const r = ejecutar(perfil(), 'c', d);
    expect(r.estado).toBe('sin_resultados');
    expect(r.filtros!.sugerencias).toEqual([
      { motivo: 'tiempo', recupera: 2, valor_minimo: 35 },
      { motivo: 'presupuesto', recupera: 1, valor_minimo: 40000 },
    ]);
  });
});

describe('AHP', () => {
  it('coincide con la media geométrica, solución exacta para matrices 3×3', () => {
    const r = calcularAhp({ tiempo_precio: 2, tiempo_intensidad: 3, precio_intensidad: 2 });
    const g = [Math.cbrt(6), Math.cbrt(1), Math.cbrt(1 / 6)];
    const s = g.reduce((a, b) => a + b);
    r.pesos.forEach((w, i) => expect(w).toBeCloseTo(g[i]! / s, 12));
    expect(r.lambda).toBeCloseTo(1 + Math.cbrt(3 / 4) + Math.cbrt(4 / 3), 12);
    expect(r.consistente).toBe(true);
  });

  it('da CR 0 en una matriz perfectamente consistente', () => {
    const r = calcularAhp({ tiempo_precio: 2, tiempo_intensidad: 4, precio_intensidad: 2 });
    expect(r.cr).toBeCloseTo(0, 12);
    expect(r.pesos[0]).toBeCloseTo(4 / 7, 12);
  });

  it('no rankea comparaciones contradictorias', () => {
    const r = ejecutar(perfil({ ahp: { tiempo_precio: 9, tiempo_intensidad: 1 / 9, precio_intensidad: 9 } }), CELDA, datos);
    expect(r.estado).toBe('ahp_inconsistente');
    expect(r.ahp!.cr).toBeGreaterThan(0.1);
    expect(r.topsis).toBeNull();
    expect(r.recomendaciones).toEqual([]);
  });

  it('rechaza valores no positivos', () => {
    expect(() => calcularAhp({ tiempo_precio: 0, tiempo_intensidad: 1, precio_intensidad: 1 })).toThrow(RangeError);
  });
});

describe('TOPSIS', () => {
  const f = (id: string, minutos: number, precio: number, c: Partial<Taller> = {}): Factible =>
    ({ taller: taller({ id, disciplina: id, objetivos: [], ...c }), minutos, precio });
  const pesos: [number, number, number] = [0.5, 0.3, 0.2];

  it('reproduce un caso calculado a mano', () => {
    // Minutos 3 y 4 (norma 5), precios 6 y 8 (norma 10), ajuste 1 y 1.
    const r = calcularTopsis([f('a', 3, 6), f('b', 4, 8)], pesos, perfil({ intensidad: null, objetivo: null }));
    expect(r.normas[0]).toBeCloseTo(5, 12);
    expect(r.normas[1]).toBeCloseTo(10, 12);
    expect(r.ideal[0]).toBeCloseTo(0.3, 12);
    expect(r.ideal[1]).toBeCloseTo(0.18, 12);
    expect(r.filas[1]!.d_mas).toBeCloseTo(Math.hypot(0.1, 0.06), 12);
    expect(r.filas.map((x) => [x.id, x.cercania])).toEqual([['a', 1], ['b', 0]]);
    expect(r.filas[0]!.puntaje).toBeCloseTo(1 / 1.15, 12);
  });

  it('usa C = 0,5 si todas son iguales, tolera precio 0 y desempata por id', () => {
    const r = calcularTopsis([f('b', 10, 0), f('a', 10, 0)], pesos, perfil({ objetivo: null }));
    expect(r.filas.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.filas.every((x) => x.cercania === 0.5 && x.normalizado[1] === 0)).toBe(true);
  });

  it('suma las bonificaciones de favorito y objetivo', () => {
    const r = calcularTopsis(
      [f('a', 10, 0), f('b', 10, 0, { objetivos: ['salud'] })], pesos,
      perfil({ favoritos: ['b'], objetivo: 'salud' }));
    expect(r.filas[0]!.id).toBe('b');
    expect(r.filas[0]!.puntaje).toBeCloseTo(0.65 / 1.15, 12);
    expect(r.filas[1]!.puntaje).toBeCloseTo(0.5 / 1.15, 12);
  });

  it('mide el ajuste de intensidad', () => {
    expect(ajusteIntensidad('baja', 'alta')).toBe(0);
    expect(ajusteIntensidad('baja', 'moderada')).toBe(0.5);
    expect(ajusteIntensidad(null, 'alta')).toBe(1);
  });

  it('agrupa por disciplina y recinto, y cuenta el top sobre grupos', () => {
    const r = ejecutar(perfilBase, CELDA, datos);
    const yoga = r.topsis!.grupos.find((g) => g.clave === 'Yoga|r1')!;
    expect([yoga.id, ...yoga.otros_horarios].sort()).toEqual(['t01', 't01-2']);
    expect(new Set(r.recomendaciones.map((g) => g.clave)).size).toBe(r.recomendaciones.length);
  });
});

describe('sensibilidad', () => {
  it('reescala manteniendo la suma, la proporción y el tope', () => {
    const w = reescalarTiempo([0.5, 0.3, 0.2], 1.2);
    expect(w[0]).toBeCloseTo(0.6, 12);
    expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 12);
    expect(w[1] / w[2]).toBeCloseTo(1.5, 12);
    expect(reescalarTiempo([0.9, 0.05, 0.05], 1.2)[0]).toBe(0.95);
  });

  it('corre los cuatro escenarios y es estable si nada cambia', () => {
    const d = mundo([taller({ recinto_id: 'r' })], { r: 10 });
    const s = ejecutar(perfil(), 'c', d).sensibilidad!;
    expect(s.escenarios.map((e) => e.id)).toEqual(
      ['tiempo_mas_20', 'tiempo_menos_20', 'franja_sabado', 'franja_domingo']);
    expect(s.estable).toBe(true);
    expect(s.robustas).toEqual({ 'Yoga|r': true });
  });

  it('marca frágil cuando una franja deja fuera una opción', () => {
    const d = mundo([taller({ recinto_id: 'r' })], { r: 10 });
    d.tiempos.minutos.pie.domingo = [[null]];
    const s = ejecutar(perfil(), 'c', d).sensibilidad!;
    expect(s.estable).toBe(false);
    expect(s.escenarios_que_cambian).toEqual(['franja_domingo']);
    expect(s.robustas).toEqual({ 'Yoga|r': false });
  });
});

describe('orquestador', () => {
  it('detecta una celda fuera de la matriz', () => {
    expect(ejecutar(perfilBase, '89283082803ffff', datos).estado).toBe('fuera_de_cobertura');
  });

  it('es determinista, no muta la entrada y se serializa sin pérdida', () => {
    const antes = JSON.stringify([perfilBase, datos]);
    const a = ejecutar(perfilBase, CELDA, datos);
    expect(a.estado).toBe('ok');
    expect(JSON.parse(JSON.stringify(a))).toEqual(ejecutar(perfilBase, CELDA, datos));
    expect(JSON.stringify([perfilBase, datos])).toBe(antes);
  });
});
