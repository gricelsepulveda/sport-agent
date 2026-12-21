# Registro de versiones del agente

Solo se registra lo que de verdad se hizo. Lo pendiente queda marcado como tal, sin fechas ni resultados supuestos.

| Versión | Qué es | Métodos | Estado |
|---|---|---|---|
| v1.0 | Línea base: el modelo hace los cálculos, vía API | Filtros, AHP y TOPSIS | **Preparada, sin ejecutar.** Prompt en `prompts/prompt-v1.0.md` y prueba en `jobs/linea_base_v1.py`. Falta una clave válida |
| v2.0 | Web con el cálculo en código; DeepSeek solo explica | Los mismos 5 | **Construida en local el 21-dic-2026.** La primera evaluación encontró tres problemas |
| v2.1 | Correcciones de esa evaluación | Los mismos 5 | **Hecha en local el 21-dic-2026** y evaluada (`docs/evaluacion/`). Falta publicarla y probar la explicación con la API |
| v2.2 | Conexión con DeepSeek a través de Deploy | Los mismos 5 | **Código listo, 75 pruebas aprobadas con respuestas simuladas.** Falta una respuesta real: la API rechaza la clave actual (401) |

## Qué cambia entre versiones y por qué

**Sobre el orden.** La v1.0 se numera primero porque es la más simple, pero se preparó después de la v2.1, como comparación. El desarrollo no pasó por un chat externo: el código se construyó con Claude y DeepSeek es solo el motor que conversa y explica.

**De v1.0 a v2.0.** El cálculo sale del modelo de lenguaje y pasa a código. Se agregan Kano, para separar lo obligatorio de lo deseable, y sensibilidad, para saber si la recomendación es firme. La línea base mostrará cuánto se equivoca el modelo si calcula solo.

**De v2.0 a v2.1.** Los talleres dirigidos a un grupo entran solo si la persona los pide, se propone una combinación de cambios cuando uno solo no basta, y se aplica el corte de 60 minutos en la matriz. El detalle está en `docs/evaluacion/resultados.md`.

**De v2.1 a v2.2.** La función usa el modelo DeepSeek alojado en Deploy (ex Hive) y permite cambiar proveedor y modelo con variables de entorno. El prompt maestro pierde el modo chat.

## Decisiones tomadas al construir la v2.0 con los datos reales

| Hallazgo | Decisión |
|---|---|
| La API marca intensidad «moderada» en casi todos los talleres | Intensidad estimada por disciplina, declarada como supuesto. El valor original se conserva en `intensidad_api` |
| Una tarifa de adulto mayor igual a 0 significa «sin tarifa», no «gratis» (así lo trata el sitio oficial) | Se usa la tarifa vecino. Interpretarla como gratis habría distorsionado el ranking |
| Muchos «recintos» de la API son programas, no lugares | El lugar se obtiene del nombre del taller y se ubica con OpenStreetMap |
| 4 lugares no tienen ubicación pública confiable | Sus talleres quedaron fuera, sin inventar coordenadas, hasta tener las direcciones. Se agregaron el 21-dic-2026 |
| Hay talleres sin cupos | Se descartan por defecto, y la persona puede cambiarlo |
| El mismo taller se repite en varios horarios y llenaba el top 5 | Se agrupa por disciplina y recinto |
| El transporte público del GTFS se define por frecuencias, y r5py lo simula con azar | La matriz se calcula una vez y se versiona como archivo |
| Proveedor de IA: Gemini → DeepSeek, alojado en Deploy | Es el servicio con saldo disponible. Modelo `deepseek-ai/deepseek-v4.1-flash-1214`, de pago por uso |

## Evidencia que falta reunir

- [ ] v1.0: resultados de la línea base.
- [ ] v2.2: capturas de la web publicada y resultado de la prueba de repetibilidad.
