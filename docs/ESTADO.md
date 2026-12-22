# Estado del proyecto

Al 21-dic-2026, agente v2.7. Publicado en <https://muevete-nunoa.netlify.app>, con acceso público. Nada se ha subido a GitHub.

## Hecho

| Paso de SPEC | Resultado |
|---|---|
| 1. Talleres | 350 en la API, 20 excluidos, 330 talleres en 331 registros y 37 disciplinas |
| 2. Recintos | 32 lugares: 13 con ubicación exacta y 19 aproximada |
| 3. Celdas | 249 celdas H3 (187 en la comuna y 62 de borde) |
| 4. Tiempos | 71.712 combinaciones, 67.686 con tiempo; r5py 1.1.7, OSM del 20-dic y GTFS V171 |
| 5. Prompt maestro | `prompts/prompt-maestro.md` |
| 6. Web y función | Motor, página y función para DeepSeek; 88 pruebas aprobadas |
| 7. Evaluación | Exactitud, robustez y repetibilidad cumplen; línea base v1.0 ejecutada; ver `docs/evaluacion/resultados.md` |
| 8. Versiones | `docs/versiones.md`, con lo pendiente marcado |

La página se probó en un navegador, en escritorio y a 375 px, con los datos reales.

## Pendiente

**Necesita a la autora**
- Revisar y entregar `docs/informe/informe.pptx` (versión en texto: `informe.md`).
- Grabar el video de la Entrega 2 con `docs/informe/guion-video.md`.

**Resuelto el 21-dic-2026:** se aprobó publicar en Netlify y `docs/plan-tarea-agente.md` queda fuera del repositorio; la clave de Deploy funciona; los 4 recintos sin ubicación y la dirección del Departamento de la Persona Mayor (Av. Grecia 4369) se ubicaron con los datos que entregó la autora; la intensidad y los objetivos estimados fueron aceptados, y siguen declarados como supuesto.

**Publicación**
- Verificado en el sitio público: búsqueda por dirección, ranking, explicación de DeepSeek, vista en celular, límite por minuto (429), URL directa cerrada (404) y clave ausente de los archivos.
- Se publica desde una copia limpia, sin `.env` ni `docs/`: `git archive HEAD netlify.toml netlify prompts web data`.
- En el entorno local de Netlify se comprobaron la respuesta de DeepSeek, el tope diario, el rechazo de datos inválidos y el cierre de la URL directa.
- El tope diario es 100 y se cambia con `LIMITE_DIARIO`. Cada publicación usa 15 de los 300 créditos mensuales de la cuenta.
- Conviene desactivar la clave cuando termine la evaluación.

**Vigencia:** los talleres corresponden al ciclo de enero de 2027 y el GTFS vence el 31-dic-2026.

## Comandos

Ver la página en local:

```bash
npm --prefix web ci
```

```bash
npm --prefix web run dev
```

Pruebas del motor, la función y la web:

```bash
npm --prefix web test
```

Prueba de repetibilidad, después de crear `.env` a partir de `.env.example`:

```bash
cd web && node --env-file=../.env scripts/repetibilidad.ts
```

Línea base v1.0, en que el modelo calcula (12 llamadas, unos 7 minutos):

```bash
.venv/bin/python jobs/linea_base_v1.py
```

Validación contra Python (requiere el entorno de abajo):

```bash
.venv/bin/python jobs/validar.py
```

## Regenerar los datos

Solo si se quiere un snapshot nuevo: cambia los talleres y obliga a repetir la evaluación.

```bash
brew install openjdk@21 osmium-tool && python3.11 -m venv .venv && .venv/bin/pip install -r jobs/requirements.txt
```

Las fuentes de OSM y GTFS están en `data/metadata.json`. Se guardan como `data/raw/chile.osm.pbf` y `data/raw/gtfs_dtpm.zip`, y OSM se recorta así:

```bash
osmium extract -b -70.85,-33.65,-70.45,-33.30 data/raw/chile.osm.pbf -o data/raw/santiago.osm.pbf -s smart
```

Después, en orden: `snapshot_talleres.py`, `recintos.py`, `celdas.py`, `calles.py`, `matriz_r5py.py` (unos 10 minutos; los recintos nuevos o movidos se calculan solos; agrega `--rehacer` si cambian las celdas), `matriz_simple.py` y `validar.py`, todos en `jobs/`.
