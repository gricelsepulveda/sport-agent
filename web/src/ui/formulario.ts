import { cargarCalles, type DatosWeb } from '../datos.ts';
import { calcularAhp, CR_MAXIMO } from '../motor/ahp.ts';
import { DIAS, type ComparacionesAhp, type PerfilEntrada, type Tramo } from '../motor/tipos.ts';
import { ErrorUbicacion, ubicarPorDireccion, ubicarPorNavegador, type Ubicacion } from '../ubicacion.ts';
import { $, h } from './dom.ts';
import { CRITERIO, decimal, porcentaje } from './formato.ts';

const campo = (id: string) => $<HTMLInputElement>(`#${id}`);
const mayuscula = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// --- Comparaciones AHP -----------------------------------------------------------

type Par = keyof ComparacionesAhp;
const PARES: { par: Par; a: string; b: string; inicial: number }[] = [
  { par: 'tiempo_precio', a: 'Llegar rápido', b: 'Pagar menos', inicial: -1 },
  { par: 'tiempo_intensidad', a: 'Llegar rápido', b: 'Mi intensidad', inicial: -2 },
  { par: 'precio_intensidad', a: 'Pagar menos', b: 'Mi intensidad', inicial: -1 },
];

/** Posición −8…8 del control → escala de Saaty 9…1/9. A la izquierda gana el primero. */
export const aSaaty = (posicion: number) => (posicion <= 0 ? 1 - posicion : 1 / (posicion + 1));

function describirPar(posicion: number, a: string, b: string): string {
  if (posicion === 0) return 'Pesan lo mismo';
  return `${posicion < 0 ? a : b} importa ${Math.abs(posicion) + 1} veces más`;
}

const leerAhp = () => Object.fromEntries(
  PARES.map(({ par }) => [par, aSaaty(Number(campo(par).value))])) as unknown as ComparacionesAhp;

function actualizarAhp() {
  for (const { par, a, b } of PARES) {
    const control = campo(par);
    const texto = describirPar(Number(control.value), a, b);
    control.setAttribute('aria-valuetext', texto);
    $(`#${par}-texto`).textContent = texto;
  }
  const r = calcularAhp(leerAhp());
  $('#barra-pesos').replaceChildren(...r.criterios.map((c, i) => {
    const tramo = h('div', { class: `peso-${c}` });
    tramo.style.flexGrow = String(r.pesos[i]);
    return tramo;
  }));
  $('#leyenda-pesos').replaceChildren(...r.criterios.map((c, i) =>
    h('li', {}, h('span', { class: `punto peso-${c}` }), `${CRITERIO[c]} ${porcentaje(r.pesos[i]!)}`)));
  const estado = $('#consistencia');
  estado.classList.toggle('malo', !r.consistente);
  estado.textContent = r.consistente
    ? `Tus respuestas son coherentes (CR ${decimal(r.cr)}, máximo ${decimal(CR_MAXIMO, 2)}).`
    : `Tus respuestas se contradicen (CR ${decimal(r.cr)}, máximo ${decimal(CR_MAXIMO, 2)}). Ajusta una.`;
}

function montarAhp() {
  $('#comparaciones').replaceChildren(...PARES.map(({ par, a, b, inicial }) =>
    h('div', { class: 'comparacion' },
      h('label', { for: par }, `¿${a} o ${b.toLowerCase()}?`),
      h('div', { class: 'extremos', 'aria-hidden': 'true' }, h('span', {}, a), h('span', {}, b)),
      h('input', { id: par, type: 'range', min: -8, max: 8, step: 1, value: inicial, input: actualizarAhp }),
      h('p', { id: `${par}-texto`, class: 'valor', 'aria-hidden': 'true' }))));
  $('#reiniciar-ahp').addEventListener('click', () => {
    for (const { par, inicial } of PARES) campo(par).value = String(inicial);
    actualizarAhp();
  });
  actualizarAhp();
}

// --- Disponibilidad --------------------------------------------------------------

function agregarTramo(dia: string, inicio = '18:00', fin = '21:00') {
  const lista = $(`[data-tramos="${dia}"]`);
  const fila = h('div', { class: 'tramo' },
    h('input', { type: 'time', value: inicio, 'aria-label': `${dia}, desde`, 'data-inicio': true }),
    h('span', { 'aria-hidden': 'true' }, 'a'),
    h('input', { type: 'time', value: fin, 'aria-label': `${dia}, hasta`, 'data-fin': true }),
    h('button', {
      type: 'button', class: 'icono', 'aria-label': `Quitar este horario del ${dia}`,
      click: () => {
        fila.remove();
        if (!lista.childElementCount) marcarDia(dia, false);
        campo(`dia-${dia}`).focus();
      },
    }, '×'));
  lista.append(fila);
}

function marcarDia(dia: string, activo: boolean) {
  campo(`dia-${dia}`).checked = activo;
  $(`[data-mas="${dia}"]`).hidden = !activo;
  if (!activo) $(`[data-tramos="${dia}"]`).replaceChildren();
}

function montarDias() {
  $('#dias').replaceChildren(...DIAS.map((dia) => h('div', { class: 'dia' },
    h('label', {},
      h('input', {
        type: 'checkbox', id: `dia-${dia}`,
        change: (e) => {
          const activo = (e.target as HTMLInputElement).checked;
          marcarDia(dia, activo);
          if (activo) agregarTramo(dia);
        },
      }), ` ${mayuscula(dia)}`),
    h('div', { class: 'tramos', 'data-tramos': dia }),
    h('button', {
      type: 'button', class: 'enlace', 'data-mas': dia, hidden: true,
      'aria-label': `Agregar otro horario el ${dia}`, click: () => agregarTramo(dia, '09:00', '13:00'),
    }, '+ otro horario'))));

  const rapidos: Record<string, [readonly string[], string, string]> = {
    tardes: [DIAS.slice(0, 5), '18:00', '22:00'],
    mananas: [DIAS.slice(0, 5), '07:00', '13:00'],
    finde: [DIAS.slice(5), '09:00', '19:00'],
  };
  for (const boton of document.querySelectorAll<HTMLElement>('[data-rapido]')) {
    boton.addEventListener('click', () => {
      const [dias, inicio, fin] = rapidos[boton.dataset.rapido!]!;
      for (const dia of dias) {
        const yaEsta = leerTramos().some((t) => t.dia === dia && t.inicio <= inicio && t.fin >= fin);
        if (yaEsta) continue;
        marcarDia(dia, true);
        agregarTramo(dia, inicio, fin);
      }
    });
  }
}

const leerTramos = (): Tramo[] => DIAS.flatMap((dia) =>
  [...$(`[data-tramos="${dia}"]`).children].map((f) => ({
    dia,
    inicio: $<HTMLInputElement>('[data-inicio]', f).value,
    fin: $<HTMLInputElement>('[data-fin]', f).value,
  })));

/** Une tramos contiguos o superpuestos: el motor exige que la clase quepa en uno solo. */
export function unirTramos(tramos: Tramo[]): Tramo[] {
  const salida: Tramo[] = [];
  const orden = [...tramos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (const t of orden) {
    const previo = salida.find((s) =>
      s.dia === t.dia && s.inicio < s.fin && t.inicio < t.fin && t.inicio <= s.fin);
    if (previo) previo.fin = previo.fin > t.fin ? previo.fin : t.fin;
    else salida.push({ ...t });
  }
  return salida;
}

// --- Deportes --------------------------------------------------------------------

function montarDeportes(disciplinas: string[]) {
  const grupos = ['favoritos', 'excluidos'] as const;
  const contar = () => grupos.forEach((g) => {
    const n = marcados(g).length;
    $(`#cuenta-${g}`).textContent = n ? `(${n})` : '';
  });
  for (const grupo of grupos) {
    const otro = grupo === 'favoritos' ? 'excluidos' : 'favoritos';
    $(`#${grupo}`).replaceChildren(...disciplinas.map((d) => h('label', {},
      h('input', {
        type: 'checkbox', value: d,
        change: (e) => {
          // Un deporte no puede ser favorito y excluido a la vez.
          if ((e.target as HTMLInputElement).checked) {
            for (const c of $(`#${otro}`).querySelectorAll('input')) if (c.value === d) c.checked = false;
          }
          contar();
        },
      }), ` ${d}`)));
  }
}

const marcados = (grupo: string) =>
  [...$(`#${grupo}`).querySelectorAll<HTMLInputElement>('input:checked')].map((c) => c.value);

// --- Formulario ------------------------------------------------------------------

export interface Lectura {
  perfil: PerfilEntrada;
  celda: string | null;
}

export interface Formulario {
  /** Si hay una dirección escrita sin buscar, la busca antes de leer. */
  leer(): Promise<Lectura>;
}

export function montarFormulario(datos: DatosWeb): Formulario {
  const cobertura = new Set(datos.tiempos.celdas);
  const direccion = campo('direccion');
  const estado = $('#estado-ubicacion');
  const botones = [$<HTMLButtonElement>('#buscar'), $<HTMLButtonElement>('#ubicarme')];
  let celda: string | null = null;
  let ultimaBusqueda = '';
  let enCurso: Promise<void> | null = null;

  const decir = (texto: string, malo = false) => {
    estado.textContent = texto;
    estado.classList.toggle('malo', malo);
  };

  function ubicar(buscar: () => Promise<Ubicacion>): Promise<void> {
    enCurso ??= (async () => {
      botones.forEach((b) => { b.disabled = true; });
      decir('Buscando…');
      try {
        const u = await buscar();
        celda = u.celda;
        if (cobertura.has(celda)) decir(u.detalle);
        else decir('Fuera de cobertura: solo tenemos tiempos de viaje desde Ñuñoa y sus bordes.', true);
      } catch (e) {
        celda = null;
        decir(e instanceof ErrorUbicacion ? e.message : 'No pudimos ubicarte. Intenta de nuevo.', true);
      } finally {
        botones.forEach((b) => { b.disabled = false; });
        enCurso = null;
      }
    })();
    return enCurso;
  }

  function buscarDireccion(): Promise<void> {
    const texto = direccion.value.trim();
    if (!texto) {
      decir('Escribe una calle y un número.', true);
      direccion.focus();
      return Promise.resolve();
    }
    ultimaBusqueda = texto;
    return ubicar(() => ubicarPorDireccion(texto, datos.celdas, cargarCalles));
  }

  $('#buscar').addEventListener('click', () => void buscarDireccion());
  $('#ubicarme').addEventListener('click', () => {
    direccion.value = '';
    ultimaBusqueda = '';
    void ubicar(ubicarPorNavegador);
  });
  direccion.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void buscarDireccion();
    }
  });

  montarDias();
  montarDeportes([...new Set(datos.talleres.map((t) => t.disciplina))].sort((a, b) => a.localeCompare(b, 'es')));
  montarAhp();

  const entero = (id: string, min: number, max: number) => {
    const { value, valueAsNumber } = campo(id);
    return value.trim() === '' || !Number.isFinite(valueAsNumber)
      ? null : Math.min(max, Math.max(min, Math.round(valueAsNumber)));
  };
  const opcion = (id: string) => campo(id).value || null;

  return {
    async leer() {
      if (enCurso) await enCurso;
      const texto = direccion.value.trim();
      if (texto && texto !== ultimaBusqueda) await buscarDireccion();
      const tiempo_max = entero('tiempo_max', 1, 60) ?? 30;
      campo('tiempo_max').value = String(tiempo_max);
      return {
        celda,
        perfil: {
          edad: entero('edad', 0, 120),
          tarifa: opcion('tarifa'),
          favoritos: marcados('favoritos'),
          excluidos: marcados('excluidos'),
          disponibilidad: unirTramos(leerTramos()),
          modo: document.querySelector<HTMLInputElement>('input[name=modo]:checked')?.value ?? null,
          franja: opcion('franja'),
          tiempo_max,
          presupuesto_max: entero('presupuesto', 0, 10_000_000),
          intensidad: opcion('intensidad'),
          objetivo: opcion('objetivo'),
          solo_con_cupos: campo('solo_con_cupos').checked,
          dirigidos: marcados('dirigidos'),
          ahp: leerAhp(),
        } as PerfilEntrada,
      };
    },
  };
}
