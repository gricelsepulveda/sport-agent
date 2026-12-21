# SPEC: agente de talleres deportivos de Ñuñoa

Tarea del electivo de IA (magíster de Ing. Industrial). Contexto completo, decisiones y rúbrica en `docs/plan-tarea-agente.md`. Este documento dice qué construir.

Idioma: todo en español (código puede tener nombres en inglés; textos de la interfaz, docs y prompt en español). La autora se trata en femenino.

## Objetivo
Un **solo agente** metodológico que, para una vecina o vecino de Ñuñoa, pase de ~350 talleres de la Corporación de Deportes a un ranking justificado de 3–5 opciones, usando el tiempo real de viaje desde su barrio. Cadena de métodos: **Kano → filtros duros → AHP → TOPSIS → sensibilidad**. Los cálculos son código determinista; DeepSeek solo conversa y explica.

## Reglas generales
- Nunca guardar ni enviar datos personales. Lista blanca de campos de la API (abajo).
- A DeepSeek solo se le envía la **celda H3** del usuario, nunca dirección ni coordenadas.
- Ningún secreto en el repo. `DEEPSEEK_API_KEY` solo como variable de entorno (`.env` en `.gitignore`).
- No hacer deploy a producción en Netlify ni push a GitHub: solo commits locales en `main`, en pasos pequeños y con mensajes claros.
- Todo cálculo debe ser reproducible: snapshot fijo de datos con fecha, semillas fijas, versiones registradas.

## Estructura
```
data/raw/            descargas (gitignored): OSM .pbf, GTFS .zip, respuesta cruda de la API
data/                talleres.json, recintos.json, celdas.json, tiempos.json, metadata.json (sí se versionan)
jobs/                Python: snapshot_talleres.py, recintos.py, celdas.py, matriz_r5py.py, matriz_simple.py, validar.py
web/                 Vite + TypeScript (sin framework o con uno liviano), h3-js
netlify/functions/   agente.mts (proxy a DeepSeek)
prompts/             prompt-maestro.md
docs/                SPEC, plan, evaluacion/, informe/
```

## Paso 1. Snapshot de talleres (`jobs/snapshot_talleres.py`)
- API pública sin clave: `https://oboynogo6f.execute-api.sa-east-1.amazonaws.com/production/talleres?limit=500` → `{success, talleres[], total, page, limit, totalPages, stats}`. Paginar si `totalPages > 1`.
- Guardar respuesta cruda en `data/raw/` (gitignored). Inspeccionar la estructura real de `recinto`, `horarios`, `modalidadPago`, precios.
- **Lista blanca**: `_id, nombre, tipoActividad, recinto, descripcion, edadMin, edadMax, nivelIntensidad, horarios, esGratuito, soloTarjetaVecino, requiereMatricula, tipoTaller, tipoDuracionSuscripcion, modalidadPago (sin datos personales), inscripcionInicio, inscripcionFin, actividadesInicio, actividadesFin, enCicloActivo, estado, inscripcionesEstado, accesoPiscina, tieneIVA` + precios por tipo de persona donde estén. **Excluir siempre** `creadoPor*`, `modificadoPor*`, `correoAcademia`, `mensajeAcademia`, `usuariosAutorizados` y cualquier nombre/correo/RUT/teléfono de personas.
- Normalizar a `data/talleres.json`: id, nombre, disciplina, recinto_id, edad_min, edad_max, intensidad, horarios normalizados `[{dia, inicio, fin}]`, precios `{vecino, mayor60, particular}` en CLP/mes (o el periodo real, documentado), gratis, solo_tarjeta_vecino, enlace de inscripción (`https://talleres.nunoadeportes.cl/...` si se puede construir), en_ciclo_activo. Guardar `data/metadata.json` con fecha del snapshot y conteos.
- Excluir lo que no es panorama (kinesiología, sala de máquinas, selecciones, pases de gimnasio) y documentar cuántos se excluyeron.

## Paso 2. Recintos (`jobs/recintos.py`)
- Lista única de recintos desde el snapshot. Obtener coordenadas: primero si la API las trae; si no, geocodificar la dirección con Nominatim (User-Agent genérico del proyecto, máx 1 req/s) restringido a Ñuñoa. Revisar a mano los dudosos y dejar `fuente_coordenada` y `verificado` por recinto. Salida `data/recintos.json`.

## Paso 3. Celdas (`jobs/celdas.py`)
- Polígono de la comuna de Ñuñoa desde OSM (Overpass, relación administrativa admin_level=8) + un anillo H3 de borde. Celdas **H3 resolución 9** (`h3` de Python). Salida `data/celdas.json` con id y centro.

## Paso 4. Matriz de tiempos con r5py (`jobs/matriz_r5py.py`) — decisión estratégica
- Requisitos en el Mac: Java 21 (p. ej. `brew install openjdk@21`), entorno virtual Python con `r5py`, `h3`, `geopandas`, `osmium` o `pyrosm` para recortar.
- OSM: extracto de Chile de Geofabrik, recortado al bounding box del Gran Santiago (o al menos Ñuñoa + 5 km). GTFS vigente de DTPM (Red Movilidad). Registrar versión/fecha de cada fuente en `metadata.json`.
- Orígenes: centros de las celdas. Destinos: recintos. Modos: a pie (WALK), auto (CAR, sin tráfico), transporte público (TRANSIT + WALK).
- Franjas: `habil_tarde` (martes 18:30), `sabado` (10:30), `domingo` (10:30), en fechas dentro de la vigencia del GTFS; ventana de salida 30 min, guardar mediana.
- Corte 60 min. Salida `data/tiempos.json`: `{celda, recinto_id, modo, franja, minutos}` (formato compacto).
- Además `jobs/matriz_simple.py`: estimación plana (línea recta × 1,3 ÷ velocidad: pie 4,5 km/h, auto 25 km/h, TP 15 km/h + 8 min) a `data/tiempos_simple.json`, solo para comparar en el informe por qué se eligió r5py (diferencias de minutos y de ranking).

## Paso 5. Prompt maestro (`prompts/prompt-maestro.md`)
Plantilla de la diapositiva 17 de `2.Diseno_de_agentes_metodologicos` y diapositiva 10 de la tarea:
- Identidad: nombre del agente (proponer, p. ej. "Muévete Ñuñoa"), rol, propósito, alcance, versión.
- Protocolo: las 5 etapas con sus contratos (ver tabla de la sección 4 del plan), reglas de transición y condición de término.
- Restricciones: no inventar talleres, horarios, precios ni tiempos; usar solo los datos entregados; distinguir evidencia, inferencia y supuesto; derivar la inscripción al sitio oficial; no pedir datos personales.
- Interacción: preguntar por datos obligatorios faltantes (Kano: obligatorios) antes de avanzar.
- Formato de salida: tabla del ranking + explicación breve + estabilidad (sensibilidad) + supuestos.
Debe servir en dos modos: (a) **v1.0 en el chat web de DeepSeek** (se pega el prompt y se adjuntan los JSON) y cálculo hecho por el modelo (documentar sus límites), (b) **v2.0 web**, donde recibe los resultados ya calculados y solo explica.

## Paso 6. Web (`web/`) y función (`netlify/`)
- Formulario accesible (labels, teclado, lectores de pantalla): edad o rango etario, deportes favoritos, deportes que no haría, días y horas disponibles, modo de transporte, tiempo máximo de viaje (default 30 min), franja (default `habil_tarde`), tipo de tarifa (vecina/o con Tarjeta Vecino, 60+, particular), presupuesto mensual, intensidad preferida (baja/media/alta), objetivo (salud, socializar, competir, relajarse).
- Ubicación: botón "usar mi ubicación" (Geolocation API) o campo dirección (Nominatim desde el navegador). Convertir a celda H3 res 9 con `h3-js`. Si la celda no está en la matriz: mensaje "fuera de cobertura".
- Motor en TypeScript, puro y con pruebas unitarias (vitest): Kano (clasificación de criterios) → filtros duros (con motivo de descarte y sugerencia de qué relajar si quedan 0) → AHP (comparaciones por pares con valores por defecto editables tiempo > precio > intensidad, razón de consistencia, CR ≤ 0,10) → TOPSIS (criterios: tiempo, precio, ajuste de intensidad; bonificación Kano por favoritos/objetivo, documentada) → sensibilidad (peso del tiempo ±20% y cambio de franja; marcar recomendación "estable" o "frágil").
- Mostrar al usuario las tablas intermedias de cada etapa (para el video y el informe) y el ranking final.
- `netlify/functions/agente.mts`: recibe `{celda, perfil_sin_ubicacion, resultados}`; agrega el prompt maestro como instrucción de sistema; llama a la API de DeepSeek con `process.env.DEEPSEEK_API_KEY` (API compatible con OpenAI, `https://api.deepseek.com`, modelo `deepseek-flash`; la API es de pago por uso); devuelve la explicación. Validar tamaño de entrada, sin logs de datos del usuario.
- `netlify.toml` listo; probar con `netlify dev` si la CLI está disponible. **No** hacer deploy.

## Paso 7. Evaluación (`jobs/validar.py`, `docs/evaluacion/`)
Protocolo definido antes de ver resultados (diapositivas 11–12 de la tarea):
- **Exactitud**: implementar AHP y TOPSIS de forma independiente en Python (numpy) y comparar con el motor TS para 3 perfiles fijos y distintos (p. ej. persona 60+ a pie que busca bajo impacto; estudiante en transporte público que quiere fútbol o básquetbol; madre/padre con poco tiempo en auto el sábado). Métrica: diferencia máxima de puntaje y coincidencia del top 3. Umbral: diferencia < 0,001 y top 3 idéntico.
- **Repetibilidad**: llamar 3 veces a DeepSeek (si hay key disponible; si no, dejar el script listo) con el mismo caso y verificar que no invente talleres ni cambie el top 3 en su explicación.
- **Robustez**: un caso adversario (datos incompletos o restricciones imposibles) → el agente debe pedir datos o sugerir qué relajar, sin inventar.
- **r5py vs simple**: comparar minutos y top 3 entre `tiempos.json` y `tiempos_simple.json` para los 3 perfiles.
- Registrar entradas, salidas, versión del agente, modelo y fecha en `docs/evaluacion/resultados.md` y CSV.

## Paso 8. Registro de versiones (`docs/versiones.md`)
v1.0 (chat web de DeepSeek, 3 métodos, prueba simple) → v1.1 (5 métodos con contratos, datos reales, correcciones) → v2.0 (web + evaluación). Anotar qué cambió y por qué en cada una, con capturas cuando existan.

## Al terminar
Resumen en `docs/ESTADO.md`: qué quedó hecho, qué falló o quedó pendiente, comandos para correr todo, y cifras clave (talleres, recintos, celdas, filas de la matriz, resultados de evaluación).
