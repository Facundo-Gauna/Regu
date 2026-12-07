# Versión 0.2.1: compartir el backup y botones en el celular

Arreglos sobre la 0.2, en una rama `fix/version-0.2.1` que sale de `main` después del merge de la 0.2. Un commit por tarea.
Orden: reproducir en el celular → arreglar → pendientes visibles de la 0.2 → probar en el celular de nuevo.
**Estado: hecha, falta PR (no hay `gh`) (rama `fix/version-0.2.1`, salida de `feat/version-0.2` porque el PR de la 0.2 sigue sin mergear).**

## Specs

- S1 (compartir con Drive): «esta fallando mucho el sistemas por lo menos en mi celular para compartir con drive, no me carga el drive ni hace nada»
- S2 (botones): «ademas los botones estos se ven mal o en el celular por lo menos»
- S3 (pendientes visibles de la 0.2): respuesta del usuario «Solo los visibles». Son tres:
  - las fechas que siguen en formato viejo (`veredicto.ts`, `estados.ts`, `coherencia.ts`, `mensajes.ts`, `calendario.ts`, `Calendario.tsx`, `mes.tsx`, `Materia.tsx`, `Planificar.tsx`);
  - el aviso «los porcentajes suman X %, no 100» en las reglas por puntos mientras falta cargar notas;
  - las palabras cortadas sin guion en «Ver completo» del mapa al 150 %.

## Tasks

- [x] T1 S1 S2 reproducir en el Moto g56 por USB:
  - capturas de Ajustes → Backup en tema claro y oscuro;
  - `adb logcat` mientras se toca «Guardar en Drive o compartir» y se elige Drive;
  - anotar en Log qué pasa en realidad (inline)
- [x] T2 S1 arreglar el compartir según lo que muestre T1. Hipótesis a confirmar:
  - el tipo `application/json`, que Drive en Android puede no aceptar desde el menú de compartir;
  - el `catch` vacío de `compartir()` en `src/app/pantallas/Ajustes.tsx`, que trata cualquier error como «cancelado», así que si falla no se ve nada.

  El arreglo esperado es mostrar un aviso cuando falla y ofrecer «Descargar» como alternativa (inline)
- [x] T3 S2 botones de la sección Backup (`.botonera`) en el celular, según las capturas de T1 (inline)
- [x] T4 S3 fechas restantes al formato de listas (`fechaLista`) (inline)
- [x] T5 S3 el aviso de porcentajes en las reglas por puntos no aparece mientras faltan notas (inline)
- [x] T6 S3 «Ver completo» al 150 %: sin palabras cortadas a la mitad (inline)
- [x] T7 verificar en el celular por USB: compartir con Drive, botones, capturas a 150 %; `npm run check` y `npm run e2e` (inline)

## Cómo se ataca

- **Tests.**
  - T2: la decisión «qué mostrar según cómo terminó compartir» va a una función pura en `src/vista/`. Su test va primero (RED): cancelado, error, no soportado, y terminado.
  - T4 y T5: tests de vista con RED.
  - T3 y T6 son CSS: se verifican con capturas en el celular, de antes y después.
- **Riesgo:** ninguno alto. Los cambios son de interfaz y no tocan los datos guardados.

## Log

- L1: «Algo que esta fallando que quiero agregar al plan de cambios para el 0.2.1 o 0.3 como creas mejor segun los cambios, es que esta fallando mucho el sistemas por lo menos en mi celular para compartir con drive, no me carga el drive ni hace nada, ademas los botones estos se ven mal o en el celular por lo menos. Y ademas de esto quiero que planeemos las proximas mejoras»
- L2: respuestas:
  - Drive: «Arreglar + guardar directo en tu Drive»;
  - 0.3: «Importar pegando de autogestión, Horarios y superposición, Reglas de 3.er año, Base para otras carreras»;
  - pendientes: «Solo los visibles».

  Decisión del orquestador: el arreglo del compartir va en la 0.2.1. «Guardar directo en tu Drive» va en la 0.3 porque es una función nueva con login de Google, ver `odd/tasks/version-0.3.md`.
- L3 (T1, Moto g56, Chrome 158): causa del compartir confirmada con `adb logcat`: `cr_share: Cannot share potentially dangerous "application/json" file ...`. Chrome en Android rechaza `.json` y `application/json` (también `text/plain` con nombre `.json`); `text/plain` con `.txt` abre la hoja con Drive. El `catch` vacío escondía el error. Botones: «Guardar en Drive o compartir» 264 px y «Descargar backup» 207 px, en dos filas de distinto ancho; «Elegir archivo de backup» ocupa todo el ancho.
- L4 (T2): se comparte una copia `.txt` (`src/vista/compartir.ts`, test `test/compartir-backup.test.ts`), la falla se avisa y la importación acepta `.txt`. Verificado en el celular: la hoja abre con Drive y el nombre termina en `.txt`.
- L5 (T3): la botonera de Backup va apilada en celular (`botonera--apilada`): los 3 botones miden 411 px. Captura de antes y después tomadas en el Moto g56.
- L6 (T4): listas, tarjetas, veredictos, mensajes y avisos pasan a «12 dic» (`fechaLista`, `rangoLista`); `veredictoRendir`, `detalleCorto` y `caminoMateria` reciben `hoy`. Se quedan en `12/12/2026` los formularios, el backup y la franja de fecha simulada. Tests actualizados a la nueva forma (320 verdes).
- L7 (T5): en una parte de «Puntos» cada peso es un porcentaje del total, así que mientras faltan evaluaciones por cargar ya no avisa «suman X %, no 100»; pasarse de 100 sí avisa y las partes comunes siguen pidiendo 100 justos. Test nuevo en `test/estructura.test.ts` (RED y GREEN; 321 verdes).
- L8 (T6, Moto g56): en «Ver completo» con texto al 150 % había unas 50 palabras partidas (columnas de 120 px fijos con `hyphens: auto`). Ahora la columna mide `max(120px, 9em)` y solo parte una palabra si no entra sola: 0 palabras partidas al 100, 150 y 200 %. Medido con un script por USB y capturas.
- L9 (T7): `npm run check` con 321 tests y `npm run e2e` 50 de 50 (tres pruebas de e2e esperaban fechas en formato viejo y se actualizaron). Celular por USB: compartir abre la hoja con Drive, botones de 411 px, «Ver completo» con 0 palabras partidas al 100, 150 y 200 %. Versión 0.2.1.
