# Versión 0.4: Drive para todos, cargar desde Drive al empezar y varios planes (ISI 2008 y Electrónica 2023)

Sigue a la 0.3 (`feat/version-0.3`, sin pushear). Rama nueva `feat/version-0.4` desde la 0.3; un commit por tarea, y las de riesgo alto van en un commit solo.
Orden: privacidad → cargar desde Drive al empezar → mapa de lo que hoy supone un solo plan → base para varios planes → ISI 2008 y Electrónica (en paralelo) → oferta desde cualquier carrera → docs y versión.
**Estado: plan escrito, sin empezar.**

## Specs

- S1 (Drive para cualquiera): «El drive funciona perfectamente con mi email, me recomiendas cambiarlo a que cualquiera lo pueda conectar con drive??». Decisión: sí. El permiso `drive.file` no es sensible, así que la app de Google se puede pasar a producción sin la auditoría de seguridad; hace falta una página pública de privacidad. Publicar la app en la consola de Google lo hace el usuario.
- S2 (cargar desde Drive al empezar): «si es asi me gustaria agregarlo en la pantalla principal, como cargar desde drive tambien».
- S3 (más planes): «Ademas de que me gustaria agregar mas planes de ingenieria al sistema, ya que maneja bien lo que conoce, los horarios se definen siempre al momento o cosas asi que el sistema no puede predecir. Por eso me gustaria mejorar lo mas posible la ahora como esta con el plan de ING de sis de informacion.» Elegidos: «Soporte para varios planes + ISI 2008» y «Varios planes + Electrónica».
- S4 (alcance): «Ten en cuenta que quiero que hagas el plan a seguir para implementar todo lo que pide como alcance».

## Tasks

- [ ] T1 S1 página pública `/privacidad` con el texto de privacidad del README (qué sale del dispositivo, Drive opcional, permiso `drive.file`, «Contanos»), enlazada desde Ajustes y la bienvenida; Vercel la sirve sin instalar la app. Después, **lo hace el usuario:** en la consola de Google, completar la pantalla de consentimiento (página de inicio, privacidad, dominio `regu-utn-frvm.vercel.app`) y pasarla a «En producción». La verificación de marca (logo) es opcional (inline)
- [ ] T2 S2 «Cargar desde Drive» en `Bienvenida.tsx`, al lado de `ImportarBackup`: conecta solo al tocar, lista todas las copias de Regu (`listarCopias` sin clave) con plan, ingreso y fecha, carga la elegida con la misma validación y confirmación que un archivo y crea el perfil desde el backup. Sin copias: mensaje claro. Mismos tiempos máximos y tope de 10 MB. Risk: item 2 (inicio de sesión con Google): commit solo, verificación independiente y revisión nativa (inline)
- [ ] T3 S3 mapa de todo lo que hoy supone un solo plan: `src/app/referencia.ts` (importa ISI 2023 fijo), `crearPerfil`, backup y `claveDrive`, reglas, oferta (números de materia de ISI), avisos del service worker (`src/sw.ts`), `validar-datos`, tests y e2e (explore)
- [ ] T4 S3 base para varios planes: un registro de planes con sus reglas y su oferta por id; el perfil usa el plan que tiene guardado; la bienvenida deja elegir carrera y plan (ISI 2023 por defecto). Los backups y perfiles viejos cargan igual (test de migración). Un plan con datos inválidos no rompe los demás. Risk: item 3 (formato del perfil y del backup que ya usan las personas): commit solo, verificación independiente y revisión nativa (inline o worker según T3)
- [ ] T5 S3 plan ISI 2008 desde `planes/texto/plan_sistemas_2008.txt` y el PDF: materias, niveles, régimen y correlativas para cursar y para rendir, y electivas 39–48 con sus correlativas. Reglas de cátedra: se reutilizan las de las materias de 2023 que son la misma materia, siempre «a confirmar». Tests por materia como en la 0.2 (worker, en paralelo con T6)
- [ ] T6 S3 plan Electrónica 2023 desde `planes/texto/plan_electronica_2023.txt`: 6 niveles, electivas numeradas con correlativas, PPS de 200 horas reloj (si el esquema no lo soporta, extenderlo con su validador) y el número 43 repetido marcado `verificar`. Reglas de cátedra: las básicas comunes con ISI reutilizan las de ISI; para las demás, bajar las planificaciones de Electrónica, y si falta alguna, sin regla y «a confirmar». Tests por materia (worker, en paralelo con T5)
- [ ] T7 S3 oferta desde cualquier carrera: «Dónde se puede cursar» y las sugerencias de Planificar e Inicio funcionan para quien está en Electrónica (cursar básicas con Sistemas u otras) y en ISI 2008. Siempre valen las correlativas del plan propio; horarios aproximados o «sin conocer» (inline)
- [ ] T8 S3 S4 docs (README, PRODUCT, ESTADO, `datos/README.md`), versión 0.4.0, `npm run check` y `npm run e2e`, y prueba en el celular de Drive con otra cuenta de Google y de la bienvenida con cada plan (inline)

## Cómo se ataca

- **Tests.** Cada regla nueva lleva primero su test RED. T2: la lógica pura (elegir copia, sin copias, copia inválida) con tests y la conexión a mano. T4: migración de backups viejos y que el plan por defecto siga siendo ISI 2023. T5 y T6: validador del plan y una prueba por materia (correlativas para cursar y para rendir). T7: nunca se sugiere una comisión que la persona no puede cursar por correlativas de su plan.
- **Workers:** T5 y T6 son independientes y largos (transcripción de datos): van juntos en segundo plano después de T4.
- **Commits:** de unas 400 líneas como máximo; T2 y T4 van en un commit solo cada una.

## Decisiones abiertas

1. **Electrónica, número 43 repetido:** se marca `verificar` y se elige una de las dos numeraciones; confirmar con autogestión de alguien de Electrónica.
2. **Equivalencias ISI 2008 → 2023 (cambio de plan):** fuera de alcance salvo que se pida.
3. **Horarios de Electrónica:** la grilla propia no está en el repo; hasta conseguirla, sus horarios quedan «sin conocer», menos los de las básicas que ya están en la oferta.

## Log

- L1 (pedido original): «El drive funciona perfectamente con mi email, me recomiendas cambiarlo a que cualquiera lo pueda conectar con drive??, si es asi me gustaria agregarlo en la pantalla principal, como cargar desde drive tambien. Ademas de que me gustaria agregar mas planes de ingenieria al sistema, ya que maneja bien lo que conoce, los horarios se definen siempre al momento o cosas asi que el sistema no puede predecir. Por eso me gustaria mejorar lo mas posible la ahora como esta con el plan de ING de sis de informacion. Que plan recomiendas.»
- L2 (recomendación): Drive a producción (permiso no sensible, falta página de privacidad); planes en este orden: base para varios planes → ISI 2008 (mismos horarios y casi las mismas reglas) → Electrónica (la ingeniería más parecida a ISI; su oferta de básicas ya está). Civil e Industrial después, porque sus correlativas en una sola columna son ambiguas al rendir.
- L3 (respuesta): eligió las cuatro opciones («Cargar desde Drive» en la bienvenida, página /privacidad, varios planes + ISI 2008, varios planes + Electrónica) y escribió: «Ten en cuenta que quiero que hagas el plan a seguir para implementar todo lo que pide como alcance».
