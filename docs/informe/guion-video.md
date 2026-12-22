# Guion del video · Entrega 2

**Duración:** unos 11 minutos. **Material:** `informe.pptx` y la página publicada.

Los textos son para decirlos con tus palabras, no para leerlos.

## Antes de grabar

- Abre <https://muevete-nunoa.netlify.app> en una ventana sin pestañas personales a la vista y haz una consulta de prueba.
- Usa una dirección de ejemplo, no la tuya: por ejemplo, Avenida Irarrázaval 3550.
- La explicación admite 6 consultas por minuto y 100 al día. Si falla, muestra la diapositiva 11 y sigue.
- DeepSeek redacta distinto cada vez. Comenta lo que aparezca, sin prometer una frase exacta.
- Los minutos y puntajes del guion corresponden a los datos del 21-dic-2026.

## Resumen de tiempos

| Bloque | Tiempo | En pantalla |
|---|---|---|
| 1. El problema | 0:00 – 1:15 | Diapositivas 1 y 4 |
| 2. Qué hace el agente | 1:15 – 2:00 | Diapositivas 2 y 3 |
| 3. Los cinco métodos | 2:00 – 4:00 | Diapositivas 5 a 8 |
| 4. Demo 1: tardes y yoga | 4:00 – 6:30 | Página en vivo |
| 5. Demo 2: sin opciones | 6:30 – 7:30 | Página en vivo |
| 6. Cómo lo evalué | 7:30 – 9:00 | Diapositivas 13 a 15 |
| 7. Utilidad y qué costó | 9:00 – 10:15 | Diapositiva 16 |
| 8. A futuro y cierre | 10:15 – 11:00 | Diapositiva 17 |

## 1. El problema (0:00 – 1:15)

**Pantalla:** diapositiva 1 y luego la 4.

> Hola, soy [tu nombre]. Les presento Muévete Ñuñoa, un agente que ayuda a elegir un taller deportivo.
>
> La Corporación de Deportes de Ñuñoa ofrece 330 talleres, de 37 disciplinas, en 32 recintos. Para elegir uno hay que cruzar edad, horario, precio según tu tarifa, cupos y cuánto te demoras en llegar. Hoy esa tarea la hace cada persona, taller por taller.
>
> En uno de mis casos de prueba, una estudiante con tardes libres podía tomar 81 de 331 registros. El problema no es que falte oferta: es encontrar la que te sirve.

## 2. Qué hace el agente (1:15 – 2:00)

**Pantalla:** diapositivas 2 y 3.

> El agente pasa de esos cientos de talleres a un ranking justificado de hasta cinco opciones. La decisión final es de la persona, y la inscripción se hace en el sitio oficial.
>
> La idea central es separar funciones: el código calcula y el modelo de lenguaje, DeepSeek, explica. Más adelante muestro por qué.

## 3. Los cinco métodos (2:00 – 4:00)

**Pantalla:** diapositiva 5, siguiendo los pasos con el cursor. Después, 6, 7 y 8, unos segundos cada una.

> Encadené cinco métodos, y la salida de cada uno alimenta al siguiente.
>
> Primero, Kano separa lo obligatorio, lo que se compara y lo que suma puntos. Aclaro que aquí la clasificación la definí yo, no una encuesta.
>
> Segundo, los filtros duros descartan lo que no cumple y guardan el motivo. Tercero, AHP convierte tus preferencias entre tiempo, precio e intensidad en pesos, y revisa que no se contradigan.
>
> Cuarto, TOPSIS ordena los talleres según su cercanía a una opción ideal. Y quinto, la sensibilidad cambia los pesos y el día de viaje para ver si el resultado se mantiene.
>
> Filtrar antes de ordenar es importante: evita que un precio bajo compense un horario imposible.
>
> Los tiempos de viaje los calculé con r5py, que usa las calles y los recorridos publicados del transporte público, para 249 zonas de la comuna.

## 4. Demo 1: tardes libres y yoga (4:00 – 6:30)

**Pantalla:** la página. Completa el formulario:

| Campo | Valor |
|---|---|
| Dirección | Avenida Irarrázaval 3550 |
| Cómo te mueves | Transporte público |
| Viaje máximo | 30 minutos |
| Edad y tarifa | 34, con Tarjeta Vecino |
| Horario | Tardes de lunes a viernes |
| Intensidad | Baja |
| Favorito | Yoga |

> La dirección solo sirve para ubicar una zona de unos 350 metros. No se guarda, y DeepSeek nunca la recibe.

**Muestra el ranking.**

> La primera opción es yoga en el Liceo 7: 13 minutos, gratis y con cupos al 21 de diciembre. El sello dice «Estable»: las tres primeras no cambian al variar los pesos ni el día. Noten que la intensidad dice «supuesto», porque la estimé por disciplina.

**Baja a «Cómo llegamos a esto» y abre los filtros.**

> De 331 registros quedan 65, y puedo ver por qué se descartó cada uno.

**Escribe «¿Por qué la primera y no la segunda?» y pide la explicación.**

> El modelo responde con los mismos datos de la tabla: la diferencia es un minuto de viaje. No recalcula ni cambia el orden.

## 5. Demo 2: cuando no hay opciones (6:30 – 7:30)

**Pantalla:** cambia el horario a solo domingo de 22:00 a 23:00, a pie, con 5 minutos de viaje y presupuesto 0.

> Ahora pido algo imposible. Un buen agente también tiene que saber detenerse: aquí no inventa una recomendación, dice que nada cumple y qué convendría relajar.

## 6. Cómo lo evalué (7:30 – 9:00)

**Pantalla:** diapositivas 13, 14 y 15.

> Definí los umbrales antes de ver los resultados. En exactitud, tres de tres casos coinciden con otra implementación hecha en Python.
>
> Comparé r5py con una estimación simple en línea recta. En el caso de transporte público, el top 3 cambia en el 73% de las zonas. Eso muestra cuánto difieren, no cuál acierta frente a viajes reales.
>
> También probé que el modelo hiciera los cálculos. Sin razonar, acertó cero de seis. Razonando, cuatro de seis, tardó más de un minuto y dos respuestas no terminaron. Son pocas pruebas, pero apoyan la decisión de calcular con código.

## 7. Utilidad y qué costó calibrar (9:00 – 10:15)

**Pantalla:** diapositiva 16.

> ¿Para qué sirve? Para llegar rápido a pocas opciones que de verdad puedes tomar, entendiendo por qué. Prefiero que sea útil y transparente antes que aparentar una precisión que no tiene.
>
> Lo más difícil no fue el cálculo, fue la calibración. La primera versión recomendaba «Futsal Femenino» sin haber preguntado. Después DeepSeek dijo que con 17 minutos se recuperaban 42 talleres, cuando era uno. Y más tarde explicó el orden por el horario, que es solo un filtro.
>
> Y ya publicada la página, probé una dirección y me ubicó en otro barrio, a más de un kilómetro. Tuve que crear un índice propio de calles.
>
> Esos errores los encontré usando el agente, no en las métricas. Aún queda uno: en 1 de 10 respuestas finales el modelo se equivocó al hablar de los cupos. No cambia el ranking, y la página advierte que ante la duda vale la tabla.
>
> Construí el código con apoyo de Claude; las decisiones de diseño y los supuestos son míos.

## 8. A futuro y cierre (10:15 – 11:00)

**Pantalla:** diapositiva 17.

> Lo primero sería probarlo con cinco a ocho vecinos, porque sé que calcula bien, pero no si las personas elegirían lo que recomienda. Después, validar la intensidad y las ubicaciones con la Corporación, y actualizar los datos en cada ciclo.
>
> Mi principal aprendizaje es que un agente útil combina métodos que se puedan verificar con un modelo que los haga comprensibles. Muchas gracias.

## Si necesitas ajustar el tiempo

- **Para acortar a 10 minutos:** omite las diapositivas 6 y 8 y resume la 14 en una frase.
- **Para alargar a 12 minutos:** muestra la traza de la diapositiva 12 después de la demo 1.
