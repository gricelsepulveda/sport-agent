import { cellToBoundary, cellToLatLng } from 'h3-js';
import type { DatosWeb } from '../datos.ts';
import { h, svg } from './dom.ts';

const ANCHO = 600;

/** Mapa de celdas H3 sin servicios externos: tu zona, los recintos y las opciones del ranking. */
export function mapa(datos: DatosWeb, celda: string, opciones: { recinto_id: string; posicion: number }[]) {
  const bordes = datos.celdas.map((c) => ({ ...c, puntos: cellToBoundary(c.id) }));
  const todos = bordes.flatMap((b) => b.puntos);
  const norte = Math.max(...todos.map((p) => p[0]));
  const sur = Math.min(...todos.map((p) => p[0]));
  const oeste = Math.min(...todos.map((p) => p[1]));
  const este = Math.max(...todos.map((p) => p[1]));
  const k = ANCHO / (este - oeste);
  const kLat = k / Math.cos((norte * Math.PI) / 180);
  const xy = (lat: number, lon: number) => [(lon - oeste) * k, (norte - lat) * kLat] as const;

  const porRecinto = new Map<string, number[]>();
  for (const o of opciones) {
    porRecinto.set(o.recinto_id, [...(porRecinto.get(o.recinto_id) ?? []), o.posicion]);
  }

  // La celda propia va al final para que su contorno quede sobre las vecinas.
  bordes.sort((a, b) => Number(a.id === celda) - Number(b.id === celda));
  const hexagonos = bordes.map((b) => svg('polygon', {
    class: b.id === celda ? 'hex hex-tuyo' : b.borde ? 'hex hex-borde' : 'hex',
    points: b.puntos.map(([lat, lon]) => xy(lat, lon).map((n) => n.toFixed(1)).join(',')).join(' '),
  }));
  const ubicados = datos.recintos.flatMap((r) =>
    r.lat === null || r.lon === null ? [] : [{ ...r, punto: xy(r.lat, r.lon) }]);
  const puntos = ubicados.filter((r) => !porRecinto.has(r.id))
    .map(({ punto: [x, y] }) => svg('circle', { class: 'recinto', cx: x, cy: y, r: 4 }));
  const pines = ubicados.filter((r) => porRecinto.has(r.id)).map(({ id, punto: [x, y] }) => {
    const texto = porRecinto.get(id)!.join('·');
    const ancho = 22 + texto.length * 8;
    return svg('g', {},
      svg('rect', { class: 'pin', x: x - ancho / 2, y: y - 15, width: ancho, height: 30, rx: 15 }),
      svg('text', { class: 'pin-texto', x, y: y + 6 }, texto));
  });
  const [tx, ty] = xy(...cellToLatLng(celda));

  return h('figure', { class: 'mapa' },
    svg('svg', {
      viewBox: `-4 -4 ${ANCHO + 8} ${((norte - sur) * kLat + 8).toFixed(0)}`, role: 'img',
      'aria-label': 'Mapa de Ñuñoa con tu zona y los recintos recomendados, numerados según el ranking',
    }, ...hexagonos, ...puntos, svg('circle', { class: 'tuyo', cx: tx, cy: ty, r: 5 }), ...pines),
    h('figcaption', {},
      h('span', { class: 'leyenda l-tuyo' }, 'Tu zona'),
      h('span', { class: 'leyenda l-pin' }, 'Recomendados'),
      h('span', { class: 'leyenda l-recinto' }, 'Otros recintos')));
}
