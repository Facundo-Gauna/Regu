# Cambios 0.1 — pedidos de usuarios

Mejoras pedidas en `cambios/cambios_0.1.md`. Rama `feat/cambios-0.1`, un commit por bloque.
Orden acordado: errores → estados → mapa → inicio → materia → finales → sistemas de notas → ayuda.

## Specs

- S1 (mapa zoom): "Posibilidad de ver el mapa completo en el celu, ya que ahora solamente se puede deslizar y verlo por parte. Me gustaria una forma de verlo completo capaz quitando zoom o nose, toma la mejor forma mientras que aun sea usable con ese zoom, y haz un tope de este, no dejes hacer un zoom infinto ni al reves."
- S2 (simplicidad y ayuda a pedido): "La gente suele entrar y sentirse abrumada [...] Una idea que me dijeron es hacer que cada boton o funcionalidad no la explique directemente sino que con un boton de ayuda en este o alguna forma de ver la ayuda solamente si el usuario la pide no que el sistema muestre todo." + "hay muchas pestañas o cosas asi que no estan explicadas [...] no hay una ayuda muy buena al usuario tampoco." + "Piden tambien un mejor tutorial".
- S3 (mapa regular/aprobada): "en el mapa no se indica si una materia tiene que estar regular o rendida con final o promocionada que es lo mismo estas ultimas dos. El mapa ahora no indica eso, deberia de hacerlo."
- S4 (finales en calendario): "la parte de turnos de finales, que hay muchas fechas, quedaria mas grafico y entendible mostrarlo en un calendario con las fechas marcadas, como el calendario de la utn."
- S5 (info de materia): "la parte de cada materia en info donde hay tanta informacion y parece hasta desorganizado [...] NO digo que quites informacion pero [...] deberia de estar mejor organizado y divido."
- S6 (inicio): "al abrir la app se muestre como vas con las materias actualmente es decir con la cursada, con las notas cargadas. Debajo las materias que tenes para rendir para finales con las mesas disponibles para hacerlo. y luego abajo ya como vas en general en la carrera o que eso este en otra pestaña"
- S7 (4 estados): "si esta aprobada pregunta promocion o final, [...] si presiona regular se asume que debe final y que la curso [...] puedes preguntar la fecha eso si pero que la fecha sea acorde [...] materia anual [...] Y si la persona esta libre es porque la curso y le fue mal. Y una ultima opcion que es cursando." Usuario (L2): "cambia a 4 estados y que maneje el fin de la cursada preguntando como te fue, dejando la opcion de que todavia esta en duda".
- S8 (sistemas de notas): "deberia de ser mas simple el tema de cargar notas [...] hacer muchas formas genericas asi las peronas no escriben sus propias reglas siempre [...] la forma de crear sistemas de notas sea mas facil y re utilizarlos en otras materias"
- S9 (errores): "a veces los textos se sobre ponen con cuadros o se ven pegados" + "cuando pones empezar a cursar y después en el mapita ponés que la probaste [...] te queda preguntando si la promocionaste o no cuando ya está promocionada" + "cuando pones que la promoción hace como una nota a veces te siguen marcando que no cargaste la nota".

## Tasks

- [x] T1 S9 errores (inline) — 0628df4, b1f303e (textos que se pisaban), 43ed351
- [x] T2 S7 cuatro estados + «¿cómo te fue?» con «todavía no sé» (inline) — d842f92
- [x] T3 S1 S3 mapa (inline) — 75ca96f, 43ed351
- [x] T4 S6 inicio (inline) — 010c1e7
- [x] T5 S5 materia por pestañas (inline) — fce4251
- [x] T6 S4 finales en calendario (inline) — 2a0793f
- [x] T7 S8 sistemas de notas reutilizables (inline) — 00fc1ec
- [x] T8 S2 ayuda a pedido, tutorial y recorte de textos (inline) — b1f303e

## Log

- L1: pedido original: «Quiero que analices el directorio cambios [...] Antes de implementar nada dime de manera concisa que harias.»
- L2: «1. me sirve el orden. 2. cambia a 4 estados y que maneje el fin de la cursada preguntando como te fue, dejando la opcion de que todavia esta en duda. 3. implementa de forma directa ahora. NO utilices subagentes aqui.»
- L3: los 4 estados son de la interfaz: el modelo guardado (`ResultadoCursada`) no cambia, así que no hay migración de datos. Se agrega solo `Cursada.enEspera` (opcional).
- L4: verificado con `npm run check` (190 tests) y `npm run e2e` (45 de 45 en Firefox 160). Capturas a 320–390 px de Plan, Inicio, Materia, Finales y Sistemas. Sin celular real.
- L5: decisiones: «Práctica promocionada» quedó como casilla dentro de Regular (solo en las materias que la tienen); «Para cursar en…» sigue en Inicio, debajo de los finales; la promoción sin pasar al acta muestra la nota y avisa aparte.
