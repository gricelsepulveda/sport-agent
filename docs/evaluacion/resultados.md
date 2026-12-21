# Resultados de la evaluación

Cálculo v2.1 (sin cambios en la v2.2) · snapshot de talleres del 21-dic-2026 · protocolo en [protocolo.md](protocolo.md) · datos en `resultados.json`, `exactitud.csv` y `r5py_vs_simple.csv`

## Resumen

| Prueba | Umbral | Resultado | ¿Cumple? |
|---|---|---|---|
| Exactitud (3 casos) | Diferencia < 0,001 y top 3 idéntico | Diferencia máxima del orden de 10⁻¹⁶; top 3 y orden completo idénticos | Sí |
| Robustez (2 casos) | Pide datos o dice qué relajar, sin recomendar | Cumple en la segunda corrida; en la primera falló el caso 5 | Sí, tras corregir |
| Repetibilidad de DeepSeek | 3 de 3 sin invenciones | **No ejecutada**: la API rechazó la clave (401) | Pendiente |
| Línea base v1.0 | Sin umbral, descriptiva | **No ejecutada**, por lo mismo | Pendiente |

## Exactitud

| Caso | Factibles | Pesos (tiempo, precio, intensidad) | CR | Top 3 | Estabilidad |
|---|---|---|---|---|---|
| 1. Persona mayor, a pie | 62 | 0,333 / 0,333 / 0,333 | 0,000 | Yoga (Villa Frei), Gimnasia personas mayores (Ramón Cruz), Yoga (Micalvi) | Estable |
| 2. Estudiante, transporte público | 80 | 0,297 / 0,540 / 0,163 | 0,008 | Básquetbol, Boxeo y HIIT (Brígida Walker) | Frágil: cambia en 3 de 4 escenarios |
| 3. Madre o padre, auto, sábado | 7 | 0,648 / 0,230 / 0,122 | 0,003 | Chikung y Yoga (Club Ñuñoa), Zumba (Polideportivo) | Estable |

La referencia es otra implementación, en Python, escrita a partir del contrato y sin reutilizar código. Comprueba que el cálculo es correcto, no que la recomendación le guste a la persona.

## Qué encontró la primera corrida

Se conserva en `resultados-corrida-1.json` (v2.0). Los números cuadraban, pero la revisión manual mostró tres problemas:

1. **Recomendaba «Futsal Femenino» como primera opción al estudiante**, sin haber preguntado nada. La API no marca los talleres dirigidos a un grupo. Corrección: se detectan por el nombre (10 talleres) y solo entran si la persona los pide.
2. **El caso 5 no decía qué relajar.** Ningún cambio único bastaba y la lista de sugerencias quedaba vacía. Corrección: se propone la combinación mínima de cambios.
3. **La matriz traía valores de 61 minutos**, sobre el corte de 60. Corrección: se aplica el corte.

Los casos se volvieron a correr con la v2.1. Como las correcciones 1 y 2 nacieron de estos mismos casos, para una prueba realmente independiente conviene sumar un perfil nuevo.

## r5py frente a la estimación plana

Diferencia de minutos entre ambas matrices, en la franja hábil de tarde:

| Modo | Diferencia absoluta media | 9 de cada 10 difieren en menos de | Máxima | Sesgo de la estimación plana |
|---|---|---|---|---|
| A pie | 2,5 min | 6 min | 13 min | 2,0 min de más |
| Auto | 1,7 min | 4 min | 8 min | 0,9 min de más |
| Transporte público | 5,2 min | 10 min | 19 min | 3,9 min de menos |

Celdas (de 249) en que cambia la recomendación si se usa la estimación plana:

| Caso | Cambia el top 3 | Cambia la primera opción |
|---|---|---|
| 1. A pie | 61 (24%) | 31 (12%) |
| 2. Transporte público | 175 (70%) | 56 (22%) |
| 3. Auto | 63 (25%) | 28 (11%) |

**Lectura.** La matriz r5py importa sobre todo en transporte público, donde la estimación plana ignora esperas y recorridos. A pie y en auto la mejora es menor, porque Ñuñoa es una comuna compacta.

**Cautela.** r5py también es un modelo: esto mide cuánto difieren, no cuál acierta frente a viajes reales. En transporte público, dos corridas idénticas difirieron hasta en 2 minutos en una muestra de 84 pares, así que una parte de los cambios del caso 2 puede ser ruido de la simulación.

## Limitaciones

- La intensidad y los objetivos son supuestos por disciplina.
- 19 de 32 recintos tienen ubicación aproximada (43 registros de taller). El primer y el segundo lugar del caso 1 están entre ellos.
- Los tiempos en auto no consideran tráfico ni estacionamiento.
- El origen es el centro de la celda, no la dirección exacta.
- Las tres franjas de viaje son fijas: no se usa la hora real de cada taller.
- Los cupos corresponden al momento del snapshot.
- No hubo evaluación con usuarios.
