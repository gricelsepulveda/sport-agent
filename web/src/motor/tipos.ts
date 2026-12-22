/** Tipos del contrato (docs/contratos.md). Sin DOM ni red. */

export type Nivel = 'baja' | 'moderada' | 'alta';
export type Objetivo = 'salud' | 'socializar' | 'competir' | 'relajarse';
export type Tarifa = 'vecino' | 'mayor60' | 'particular';
export type Modo = 'pie' | 'auto' | 'tp';
/** Grupo al que se dirige un taller, según su nombre. */
export type Dirigido = 'mujeres' | 'hombres' | 'embarazo' | 'inclusivo';
export type Franja = 'habil_tarde' | 'sabado' | 'domingo';

export const FRANJAS: readonly Franja[] = ['habil_tarde', 'sabado', 'domingo'];
/** Los días van con tilde, igual que en data/talleres.json. */
export const DIAS = [
  'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo',
] as const;

export interface Tramo {
  dia: string;
  inicio: string;
  fin: string;
}

export interface Taller {
  id: string;
  taller_id: string;
  nombre: string;
  disciplina: string;
  programa: string | null;
  recinto_id: string;
  edad_min: number | null;
  edad_max: number | null;
  intensidad: Nivel;
  intensidad_api: Nivel | null;
  objetivos: Objetivo[];
  horarios: Tramo[];
  gratis: boolean;
  dirigido_a: Dirigido | null;
  precios: Record<Tarifa, number>;
  periodo_precio: string;
  solo_tarjeta_vecino: boolean;
  requiere_matricula: boolean;
  cupos_disponibles: number | null;
  actividades_inicio: string | null;
  actividades_fin: string | null;
  enlace: string | null;
  en_ciclo_activo: boolean;
}

export interface Recinto {
  id: string;
  nombre: string;
  direccion: string | null;
  lat: number | null;
  lon: number | null;
  fuente_coordenada?: string | null;
  verificado?: boolean;
  nota?: string | null;
}

export interface Tiempos {
  corte_min: number;
  modos: Modo[];
  franjas: Franja[];
  celdas: string[];
  recintos: string[];
  minutos: Record<Modo, Record<Franja, (number | null)[][]>>;
}

export interface Datos {
  talleres: Taller[];
  recintos: Recinto[];
  tiempos: Tiempos;
}

export interface ComparacionesAhp {
  tiempo_precio: number;
  tiempo_intensidad: number;
  precio_intensidad: number;
}

export interface Perfil {
  edad: number;
  tarifa: Tarifa;
  favoritos: string[];
  excluidos: string[];
  disponibilidad: Tramo[];
  modo: Modo;
  franja: Franja;
  tiempo_max: number;
  presupuesto_max: number | null;
  intensidad: Nivel | null;
  objetivo: Objetivo | null;
  solo_con_cupos: boolean;
  /** Grupos cuyos talleres pide incluir. Por defecto, ninguno. */
  dirigidos: Dirigido[];
  ahp: ComparacionesAhp;
}

/** Lo que llega del formulario o de un archivo: puede venir incompleto. */
export type PerfilEntrada = { [K in keyof Omit<Perfil, 'ahp'>]?: Perfil[K] | null } & {
  ahp?: Partial<ComparacionesAhp> | null;
};

export type Obligatorio = 'celda' | 'edad' | 'tarifa' | 'disponibilidad' | 'modo';
export type Criterio = 'tiempo' | 'precio' | 'intensidad';
export const CRITERIOS: readonly Criterio[] = ['tiempo', 'precio', 'intensidad'];
export type Terna = [number, number, number];

export type Motivo =
  | 'sin_ubicacion' | 'edad' | 'excluida' | 'dirigido' | 'tarjeta_vecino'
  | 'horario' | 'presupuesto' | 'cupos' | 'tiempo';

export interface FilaKano {
  campo: string;
  categoria: 'obligatorio' | 'desempeno' | 'atractivo';
  uso: string;
  valor: string | number | boolean | null;
  completo: boolean;
}

export interface TablaKano {
  filas: FilaKano[];
  faltantes: Obligatorio[];
}

export interface Factible {
  taller: Taller;
  minutos: number;
  precio: number;
}

export interface Evaluado {
  id: string;
  nombre: string;
  disciplina: string;
  recinto_id: string;
  minutos: number | null;
  precio: number;
  motivos: Motivo[];
}

export interface Sugerencia {
  motivo: Motivo;
  /** Talleres que se recuperan al relajar solo este motivo. */
  recupera: number;
  /** Solo tiempo (min) y presupuesto (CLP): menor valor que recupera al menos uno. */
  valor_minimo: number | null;
}

/** Cambio de varios motivos a la vez, cuando ninguno basta por sí solo. */
export interface Combinacion {
  motivos: Motivo[];
  recupera: number;
  /** Valores que necesita el taller más conveniente del grupo. */
  ejemplo: { id: string; tiempo_max: number; presupuesto_max: number };
}

export interface TablaFiltros {
  total: number;
  factibles: Evaluado[];
  descartados: Evaluado[];
  conteo_motivos: Record<Motivo, number>;
  sugerencias: Sugerencia[];
  combinacion: Combinacion | null;
}

export interface TablaAhp {
  criterios: readonly Criterio[];
  comparaciones: ComparacionesAhp;
  matriz: Terna[];
  pesos: Terna;
  lambda: number;
  ci: number;
  cr: number;
  consistente: boolean;
}

export interface FilaTopsis {
  posicion: number;
  id: string;
  clave_grupo: string;
  minutos: number;
  precio: number;
  ajuste: number;
  normalizado: Terna;
  ponderado: Terna;
  d_mas: number;
  d_menos: number;
  cercania: number;
  favorito: boolean;
  objetivo: boolean;
  puntaje: number;
}

export interface Grupo {
  posicion: number;
  clave: string;
  id: string;
  puntaje: number;
  otros_horarios: string[];
}

export interface TablaTopsis {
  pesos: Terna;
  normas: Terna;
  ideal: Terna;
  anti_ideal: Terna;
  filas: FilaTopsis[];
  grupos: Grupo[];
}

export interface Escenario {
  id: string;
  pesos: Terna;
  franja: Franja;
  factibles: number;
  top3: string[];
  igual_al_base: boolean;
}

export interface TablaSensibilidad {
  base_top3: string[];
  escenarios: Escenario[];
  robustas: Record<string, boolean>;
  estable: boolean;
  escenarios_que_cambian: string[];
}

export type Estado =
  | 'ok' | 'faltan_datos' | 'fuera_de_cobertura' | 'sin_resultados' | 'ahp_inconsistente';

export interface Resultado {
  estado: Estado;
  celda: string | null;
  perfil: Perfil | null;
  kano: TablaKano;
  filtros: TablaFiltros | null;
  ahp: TablaAhp | null;
  topsis: TablaTopsis | null;
  sensibilidad: TablaSensibilidad | null;
  /** Hasta 5 grupos, en orden. */
  recomendaciones: Grupo[];
}
