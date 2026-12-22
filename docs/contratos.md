# Contratos de datos y de cálculo

Este documento es la referencia común del motor web (TypeScript) y de la verificación independiente (Python). Si algo cambia aquí, cambian ambos.

## 1. Datos (`data/`)

### `talleres.json`: arreglo de
```
{ id, taller_id, nombre, disciplina, programa, recinto_id,
  edad_min: int|null, edad_max: int|null,
  intensidad: "baja"|"moderada"|"alta",      // estimada por disciplina (SUPUESTO)
  intensidad_api: "baja"|"moderada"|"alta",  // la que publica la Corporación
  objetivos: ["salud"|"socializar"|"competir"|"relajarse"],  // por disciplina (SUPUESTO)
  horarios: [{dia:"lunes".."domingo", inicio:"HH:MM", fin:"HH:MM"}],
  gratis: bool, precios: {vecino, mayor60, particular} (int CLP),
  periodo_precio: "mensual",
  dirigido_a: "mujeres"|"hombres"|"embarazo"|"inclusivo"|null,  // según el nombre del taller
  solo_tarjeta_vecino: bool, requiere_matricula: bool,
  cupos_disponibles: int|null,   // null = sin límite
  actividades_inicio, actividades_fin: "AAAA-MM-DD"|null,
  enlace, en_ciclo_activo }
```
Un taller con grupos de horario alternativos se separa en un registro por grupo (`id` = `taller_id` + `-2`, `-3`…).

### `recintos.json`: arreglo de
`{ id, nombre, direccion, lat, lon, fuente_coordenada, verificado, nota }`. Si `lat` es null, no hay tiempos.

### `celdas.json`
`{ resolucion: 9, celdas: [{id, lat, lon, borde: bool}] }`

### `calles.json`
`{ "Avenida Grecia": [[número, lat, lon], …] }`, ordenado por número y solo dentro de las celdas. Un `1` como cuarto valor marca el extremo de la calle, con número estimado. Sirve para ubicar direcciones antes de recurrir a Nominatim.

### `tiempos.json` y `tiempos_simple.json`
```
{ corte_min: 60, modos: ["pie","auto","tp"], franjas: ["habil_tarde","sabado","domingo"],
  celdas: [id...], recintos: [id...],
  minutos: { modo: { franja: [ [int|null por recinto] por celda ] } } }
```
`null` = más de 60 minutos o sin ruta.

### `metadata.json`
Fecha del snapshot, conteos y fuentes con su versión.

## 2. Perfil (entrada del motor)
```
{ edad: int, tarifa: "vecino"|"mayor60"|"particular",
  favoritos: [disciplina], excluidos: [disciplina],
  disponibilidad: [{dia, inicio, fin}],
  modo: "pie"|"auto"|"tp", franja, tiempo_max: int (30),
  presupuesto_max: int|null, intensidad: "baja"|"moderada"|"alta"|null,
  objetivo: "salud"|"socializar"|"competir"|"relajarse"|null,
  solo_con_cupos: bool (true),
  dirigidos: ["mujeres"|"hombres"|"embarazo"|"inclusivo"] ([]),  // grupos que la persona pide incluir
  ahp: { tiempo_precio: 2, tiempo_intensidad: 3, precio_intensidad: 2 } }
```
Obligatorios (Kano): celda, edad, tarifa, disponibilidad no vacía, modo. Si falta uno, el motor no calcula y devuelve cuáles faltan.

## 3. Etapas

**1. Kano.** Obligatorios → filtros (edad, disciplinas excluidas, horario, presupuesto, tiempo máximo, acceso). Desempeño → criterios (tiempo, precio, intensidad). Atractivos → bonificación (favoritos 0,10; objetivo 0,05).

**2. Filtros duros.** Cada taller guarda *todos* sus motivos de descarte:
- `sin_ubicacion`: recinto sin coordenadas.
- `edad`: edad < edad_min o edad > edad_max.
- `excluida`: disciplina en `excluidos`.
- `dirigido`: dirigido_a no es null y no está en `dirigidos`. No se pregunta ni se supone el género: la persona marca qué incluir.
- `tarjeta_vecino`: solo_tarjeta_vecino y tarifa `particular`.
- `horario`: alguna sesión no cabe entera en un tramo de `disponibilidad` del mismo día (deben caber todas, porque se paga el taller completo).
- `presupuesto`: precio de la tarifa > presupuesto_max (si no es null).
- `cupos`: solo_con_cupos y cupos_disponibles = 0.
- `tiempo`: minutos null o > tiempo_max.

Si quedan 0: para cada motivo, contar los talleres que se recuperarían al relajar solo ese motivo. Para `tiempo` y `presupuesto`, informar además el valor mínimo que recupera al menos uno. `edad`, `tarjeta_vecino`, `dirigido` y `sin_ubicacion` no se sugieren.

Si ningún cambio único basta, se informa una `combinacion`: entre los talleres con minutos no null cuyos motivos son todos sugeribles, los de menor cantidad de motivos; de ellos, el conjunto de motivos que recupera más talleres (empate: orden alfabético de los motivos unidos por coma). Lleva `motivos`, `recupera` y el `ejemplo` de menor (minutos, precio, id) con su `tiempo_max` y `presupuesto_max` necesarios. Es null si hay sugerencias simples o si nada se recupera.

**3. AHP.** Orden: tiempo, precio, intensidad. Matriz recíproca con los 3 valores de `ahp`. Pesos = autovector principal normalizado a suma 1. λ = autovalor principal; CI = (λ − 3)/2; CR = CI/0,58. Si CR > 0,10, no se rankea y se pide revisar las comparaciones.

**4. TOPSIS.** Columnas: minutos (costo), precio de la tarifa (costo), ajuste (beneficio) = 1 − |nivel preferido − nivel del taller|/2 con baja=1, moderada=2, alta=3; sin preferencia, 1 para todos. Normalización vectorial x/√Σx² (si la suma es 0, columna 0). Se pondera, distancia euclidiana al ideal (d+) y al anti-ideal (d−), C = d−/(d+ + d−); si d+ + d− = 0, C = 0,5.
Puntaje = (C + 0,10·favorito + 0,05·objetivo) / 1,15.
Orden: puntaje desc. (redondeado a 9 decimales), minutos asc., precio asc., id asc.
**Agrupación:** los talleres de igual disciplina y recinto se muestran como una sola opción: la mejor ubicada, con las demás en "otros horarios". El top 3 y el top 5 se cuentan sobre grupos. Clave del grupo: `disciplina|recinto_id`.

**5. Sensibilidad.** Cuatro escenarios que repiten filtros + TOPSIS: peso del tiempo ×1,2 (tope 0,95), ×0,8, y cada una de las otras dos franjas. Al cambiar el peso del tiempo, los otros dos se reescalan en proporción para sumar 1. Una opción del top 3 es robusta si sigue en el top 3 en los 4 escenarios. La recomendación es **estable** si el conjunto del top 3 (por clave de grupo) es idéntico en los 4; si no, **frágil**, indicando qué escenarios lo cambian.

## 4. Función `POST /api/agente`
Entrada: `{ celda, perfil, resultados, pregunta?: string (≤500) }`. El perfil no lleva dirección ni coordenadas; la función usa lista blanca de campos y rechaza el resto. Salida: `{ texto, modelo, version_agente }`. Proveedor: modelo DeepSeek alojado en Deploy (ex Hive), `POST {LLM_BASE_URL}/chat/completions`, formato OpenAI. Por defecto, `https://api.deploy.com/api/v1` y `deepseek-ai/deepseek-v4.1-flash-1214`; ambos se cambian con `LLM_BASE_URL` y `LLM_MODEL`. `reasoning_effort: "none"`, temperatura 0,2. Clave: `DEEPSEEK_API_KEY`.

Límites: 6 solicitudes por minuto por IP (Netlify) y un tope diario global de 100, configurable con `LIMITE_DIARIO`. Al superarlos responde 429. Solo se guarda un contador por día.
