# Protocolo de evaluación

Definido el 21-dic-2026, antes de ver resultados. El orden queda registrado en git.

## Preguntas, métricas y umbrales

| Prueba | Pregunta | Métrica | Se acepta si |
|---|---|---|---|
| Exactitud | ¿El motor calcula bien AHP y TOPSIS? | Diferencia máxima de puntaje y de pesos frente a una implementación independiente en Python (numpy); top 3 | Diferencia < 0,001 y top 3 idéntico en los 3 casos |
| Robustez | ¿Se detiene cuando no debe recomendar? | Estado devuelto en 2 casos adversarios | Pide el dato faltante, o informa 0 opciones y qué relajar; sin recomendaciones |
| r5py frente a estimación plana | ¿Vale la pena la matriz r5py? | Diferencia de minutos; cambio del top 3 | Es descriptiva: no tiene umbral |
| Repetibilidad del modelo | ¿DeepSeek respeta el ranking y no inventa? | 3 respuestas al mismo caso: primera opción correcta, disciplinas y cifras presentes en los datos | 3 de 3 sin invenciones ni cambio de orden |
| Línea base v1.0 | ¿Qué pasa si el modelo hace los cálculos? | 3 casos × 2 repeticiones, sin y con razonamiento, contra los mismos 3 métodos en código: talleres que no cumplen, inventados y top 3 | Es descriptiva: no tiene umbral |

La línea base se agregó después de las demás pruebas, y antes de correrla. La v1.0 no es anterior a la v2.x: se ejecutó después, como comparación.

La referencia de exactitud verifica el cálculo, no si la recomendación le gusta a la persona. Eso requeriría evaluación con usuarios.

## Casos (`perfiles/`)

1. **Persona mayor, a pie:** 68 años, mañanas de lunes a viernes, bajo impacto, relajarse. Cerca de Plaza Ñuñoa.
2. **Estudiante, transporte público:** 21 años, tardes desde las 17:00 y fin de semana, favoritos fútbol y básquetbol, competir. Sector poniente.
3. **Madre o padre, en auto el sábado:** 39 años, solo sábado, máximo 15 minutos, salud. Sector nororiente.
4. **Adversario, datos incompletos:** no indica edad ni modo de transporte.
5. **Adversario, restricciones imposibles:** solo domingo de 22:00 a 23:00, presupuesto 0 y 5 minutos a pie.

Los casos no se usaron para ajustar el prompt ni los pesos.

**Ajuste posterior a la primera corrida de repetibilidad (21-dic-2026).** El umbral no cambia. El verificador automático marcaba dos falsos errores: nombrar Golf para rechazarlo y citar el taller de ejemplo del caso 5. En cambio, no detectó un error real del caso 5, que se encontró leyendo la respuesta. Por eso el caso 5 pasa a repetirse 3 veces y las respuestas también se leen a mano. La primera corrida se conserva en `repetibilidad-corrida-1.json`.

**Segundo ajuste (21-dic-2026).** Al tomar capturas se vio que DeepSeek daba el horario como razón del orden, cuando es un filtro. Se corrigió el prompt (v2.5) y se agregó una pregunta repetida 3 veces, «¿Por qué la primera y no la segunda?», que se revisa a mano. La corrida anterior queda en `repetibilidad-corrida-2.json`. En `repetibilidad-corrida-3.json` ese error ya no aparece, pero dos respuestas especulaban sobre qué opción subiría al cambiar los pesos. Se agregó una regla y se hizo la corrida final, `repetibilidad.json`.
