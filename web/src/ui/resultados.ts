import { armarSolicitud, LimiteDeUso, pedirExplicacion } from '../agente.ts';
import type { DatosWeb } from '../datos.ts';
import type { Combinacion, Grupo, Resultado, Sugerencia, Taller } from '../motor/tipos.ts';
import { h, urlSegura } from './dom.ts';
import { etapas } from './etapas.ts';
import {
  cupos, decimal, ESCENARIO, enumerar, fecha, horario, MODO, NIVEL, OBJETIVO, pesos, plural, precio,
} from './formato.ts';
import { mapa } from './mapa.ts';

export interface Acciones {
  /** Aplica una sugerencia al formulario y vuelve a calcular. */
  relajar(s: Sugerencia): void;
  revisarAhp(): void;
}

const enlaceOficial = (t: Taller, texto: string) => {
  const url = urlSegura(t.enlace);
  return url && h('a', {
    class: 'oficial', href: url, target: '_blank', rel: 'noopener noreferrer',
    'aria-label': `${texto}: ${t.nombre} (se abre en otra pestaña)`,
  }, texto);
};

function tarjeta(g: Grupo, r: Resultado, datos: DatosWeb) {
  const t = datos.talleres.find((x) => x.id === g.id)!;
  const f = r.topsis!.filas.find((x) => x.id === g.id)!;
  const recinto = datos.recintos.find((x) => x.id === t.recinto_id);
  const aproximada = recinto?.nota?.startsWith('aproximada') ?? false;
  const robusta = r.sensibilidad!.robustas[g.clave];
  const otros = g.otros_horarios.map((id) => ({
    taller: datos.talleres.find((x) => x.id === id)!,
    fila: r.topsis!.filas.find((x) => x.id === id)!,
  }));
  const fechaDatos = datos.fecha ? ` al ${fecha(datos.fecha)}` : '';
  const barra = h('span', { class: 'puntaje-lleno' });
  barra.style.width = `${f.puntaje * 100}%`;

  return h('li', { class: g.posicion === 1 ? 'tarjeta primera' : 'tarjeta' },
    h('p', { class: 'lugar' }, h('span', { class: 'solo-lectores' }, 'Lugar '), g.posicion),
    h('div', { class: 'tarjeta-cuerpo' },
      h('h3', {}, t.nombre),
      h('p', { class: 'recinto-nombre' }, `${t.disciplina} · ${recinto?.nombre ?? t.recinto_id}`,
        aproximada && ' (ubicación aproximada)'),
      h('dl', { class: 'datos' },
        h('div', {}, h('dt', {}, `Viaje ${MODO[r.perfil!.modo]}`), h('dd', {}, `${f.minutos} min`)),
        h('div', {}, h('dt', {}, 'Precio mensual'), h('dd', {}, precio(f.precio))),
        h('div', {}, h('dt', {}, `Cupos${fechaDatos}`), h('dd', {}, cupos(t.cupos_disponibles)))),
      h('p', { class: 'horario' }, horario(t.horarios),
        t.actividades_inicio && t.actividades_fin &&
          h('span', { class: 'ciclo' }, `Del ${fecha(t.actividades_inicio)} al ${fecha(t.actividades_fin)}`)),
      h('ul', { class: 'marcas' },
        f.favorito && h('li', {}, 'Favorito'),
        f.objetivo && h('li', {}, `Objetivo: ${OBJETIVO[r.perfil!.objetivo!]} (supuesto)`),
        h('li', {}, `Intensidad ${NIVEL[t.intensidad]} (supuesto)`),
        t.dirigido_a && h('li', {}, t.dirigido_a === 'inclusivo' ? 'Taller inclusivo' : `Dirigido a ${t.dirigido_a}`),
        t.solo_tarjeta_vecino && h('li', {}, 'Exige Tarjeta Vecino'),
        t.requiere_matricula && h('li', {}, 'Requiere matrícula'),
        robusta === true && h('li', {}, 'Se mantiene entre las 3 primeras'),
        robusta === false && h('li', {}, 'Podría salir de las 3 primeras')),
      otros.length > 0 && h('details', { class: 'otros' },
        h('summary', {}, plural(otros.length, 'otro horario', 'otros horarios')),
        h('ul', {}, ...otros.map(({ taller, fila }) => h('li', {},
          h('strong', {}, taller.nombre), h('span', {}, horario(taller.horarios)),
          h('span', {}, `${precio(fila.precio)} · ${cupos(taller.cupos_disponibles)}`),
          enlaceOficial(taller, 'Ver ficha'))))),
      h('div', { class: 'cierre' },
        h('p', { class: 'puntaje' }, `Puntaje ${decimal(f.puntaje, 2)}`,
          h('span', { class: 'puntaje-barra', 'aria-hidden': 'true' }, barra)),
        enlaceOficial(t, 'Ver en el sitio oficial'))));
}

/** Texto del modelo: párrafos, viñetas y negritas, siempre como nodos de texto. */
export function partirTexto(texto: string): { tipo: 'p' | 'li'; partes: { negrita: boolean; texto: string }[] }[] {
  return texto.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((linea) => {
    const vineta = /^[-*•]\s+/.exec(linea);
    const limpio = vineta ? linea.slice(vineta[0].length) : linea.replace(/^#+\s*/, '');
    return {
      tipo: vineta ? 'li' as const : 'p' as const,
      partes: limpio.split(/\*\*(.+?)\*\*/).map((t, i) => ({ negrita: i % 2 === 1, texto: t }))
        .filter((p) => p.texto),
    };
  });
}

function pintarTexto(texto: string): HTMLElement[] {
  const salida: HTMLElement[] = [];
  for (const { tipo, partes } of partirTexto(texto)) {
    const hijos = partes.map((p) => (p.negrita ? h('strong', {}, p.texto) : p.texto));
    if (tipo === 'p') {
      salida.push(h('p', {}, ...hijos));
      continue;
    }
    let lista = salida.at(-1);
    if (lista?.tagName !== 'UL') salida.push(lista = h('ul'));
    lista.append(h('li', {}, ...hijos));
  }
  return salida;
}

function seccionAgente(r: Resultado, datos: DatosWeb) {
  const pregunta = h('textarea', {
    id: 'pregunta', rows: 2, maxlength: 500, 'aria-describedby': 'ayuda-pregunta',
    placeholder: '¿Por qué la primera y no la segunda?',
  });
  const boton = h('button', { type: 'submit', class: 'secundario' }, 'Pedir explicación');
  const respuesta = h('div', { class: 'respuesta', role: 'status' });

  async function enviar(e: Event) {
    e.preventDefault();
    boton.disabled = true;
    respuesta.replaceChildren(h('p', {}, 'Preparando la explicación…'));
    try {
      const x = await pedirExplicacion(armarSolicitud(r, datos, pregunta.value));
      respuesta.replaceChildren(...pintarTexto(x.texto),
        h('p', { class: 'ayuda' }, `Texto generado por ${x.modelo}, agente v${x.version_agente}. Puede tener errores; ante la duda, vale la tabla.`));
    } catch (error) {
      respuesta.replaceChildren(h('p', { class: 'aviso' }, error instanceof LimiteDeUso
        ? 'Se llegó al límite de explicaciones por ahora. Espera un minuto; si sigue igual, vuelve mañana. Los resultados de esta página no dependen de ellas.'
        : 'La explicación con IA no está disponible ahora. Los resultados de esta página no dependen de ella.'));
    } finally {
      boton.disabled = false;
    }
  }

  return h('section', { class: 'agente', 'aria-labelledby': 't-agente' },
    h('h2', { id: 't-agente' }, 'Pregúntale al agente'),
    h('form', { submit: enviar },
      h('label', { for: 'pregunta' }, 'Tu pregunta (opcional)'),
      pregunta,
      h('p', { id: 'ayuda-pregunta', class: 'ayuda' },
        'Tu perfil, tu zona aproximada y estos resultados se envían a un modelo DeepSeek alojado en Deploy, en Estados Unidos. No escribas datos personales.'),
      boton),
    respuesta);
}

function seccionEtapas(r: Resultado, datos: DatosWeb) {
  return h('section', { 'aria-labelledby': 't-etapas' },
    h('h2', { id: 't-etapas' }, 'Cómo llegamos a esto'), ...etapas(r, datos));
}

function textoSugerencia(s: Sugerencia): string {
  const n = plural(s.recupera, 'taller', 'talleres');
  switch (s.motivo) {
    case 'tiempo': return `Viajar hasta ${s.valor_minimo} min. Con más tiempo hay hasta ${n}.`;
    case 'presupuesto': return `Subir el presupuesto a ${pesos(s.valor_minimo!)}. Con más presupuesto hay hasta ${n}.`;
    case 'horario': return `Agregar más días u horas. Hay ${n} que solo fallan en el horario.`;
    case 'cupos': return `Incluir talleres sin cupos. Hay ${n}.`;
    default: return `Aceptar deportes que descartaste. Hay ${n}.`;
  }
}

/** Qué habría que cambiar a la vez cuando un solo cambio no basta. */
function textoCombinacion(c: Combinacion, datos: DatosWeb): string {
  const cambios = c.motivos.map((m) => {
    switch (m) {
      case 'tiempo': return `viajar hasta ${c.ejemplo.tiempo_max} min`;
      case 'presupuesto': return `subir el presupuesto a ${pesos(c.ejemplo.presupuesto_max)}`;
      case 'horario': return 'agregar días u horas';
      case 'cupos': return 'incluir talleres sin cupos';
      default: return 'aceptar un deporte que descartaste';
    }
  });
  const ejemplo = datos.talleres.find((t) => t.id === c.ejemplo.id)!.nombre;
  return `Un solo cambio no basta. Tendrías que hacer todo esto a la vez: ${enumerar(cambios)}. ` +
    `Así podrías llegar, por ejemplo, a «${ejemplo}».`;
}

function sinResultados(r: Resultado, datos: DatosWeb, acciones: Acciones): Node[] {
  const { sugerencias, combinacion } = r.filtros!;
  const aplicables = ['tiempo', 'presupuesto', 'cupos'];
  return [
    h('h2', { tabindex: -1 }, 'Ningún taller cumple todo lo que pides'),
    sugerencias.length
      ? h('p', {}, 'Con un solo cambio ya tendrías opciones:')
      : h('p', {}, combinacion
        ? textoCombinacion(combinacion, datos)
        : 'Ningún taller del ciclo calza con tu perfil, aunque cambies tus preferencias.'),
    h('ul', { class: 'sugerencias' }, ...sugerencias.map((s) => h('li', {},
      h('span', {}, textoSugerencia(s)),
      aplicables.includes(s.motivo) &&
        h('button', { type: 'button', class: 'secundario', click: () => acciones.relajar(s) }, 'Aplicar y recalcular')))),
    seccionAgente(r, datos),
    seccionEtapas(r, datos),
  ];
}

export function pintarResultados(r: Resultado, datos: DatosWeb, acciones: Acciones): Node[] {
  switch (r.estado) {
    case 'fuera_de_cobertura':
      return [
        h('h2', { tabindex: -1 }, 'Fuera de cobertura'),
        h('p', {}, 'Solo tenemos tiempos de viaje desde Ñuñoa y sus bordes. Prueba con otra dirección de la comuna.')];
    case 'ahp_inconsistente':
      return [
        h('h2', { tabindex: -1 }, 'Tus comparaciones se contradicen'),
        h('p', {}, `La razón de consistencia es ${decimal(r.ahp!.cr)} y el máximo es 0,10. Ajusta una para poder ordenar los talleres.`),
        h('button', { type: 'button', class: 'secundario', click: acciones.revisarAhp }, 'Revisar comparaciones'),
        seccionEtapas(r, datos)];
    case 'sin_resultados':
      return sinResultados(r, datos, acciones);
    case 'faltan_datos':
      return [];
  }

  const s = r.sensibilidad!;
  const n = r.recomendaciones.length;
  const cambios = s.escenarios_que_cambian.map((id) => (ESCENARIO[id] ?? id).toLowerCase());
  return [
    h('h2', { tabindex: -1 }, n === 1 ? 'Tu mejor opción' : `Tus ${n} mejores opciones`),
    h('p', { class: `sello ${s.estable ? 'estable' : 'fragil'}` },
      h('strong', {}, s.estable ? '✓ Estable' : '! Frágil'),
      s.estable
        ? ' Las primeras no cambian al variar el peso del tiempo ni el día del viaje.'
        : ` Las primeras cambian si ${enumerar(cambios)}.`),
    n < 3 && h('p', { class: 'ayuda' }, 'Menos de tres opciones cumplen tus filtros. Amplía tu horario o tu tiempo de viaje para ver más.'),
    h('div', { class: 'ranking' },
      h('ol', { class: 'tarjetas' }, ...r.recomendaciones.map((g) => tarjeta(g, r, datos))),
      mapa(datos, r.celda!, r.recomendaciones.map((g) => ({
        posicion: g.posicion, recinto_id: g.clave.slice(g.clave.lastIndexOf('|') + 1),
      })))),
    seccionAgente(r, datos),
    seccionEtapas(r, datos),
  ].filter((x) => x instanceof Node);
}
