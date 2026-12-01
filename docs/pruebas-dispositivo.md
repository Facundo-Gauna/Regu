# Pruebas en celular real

Lista para probar Regu en dispositivos de verdad (Android e iOS, Chrome y Safari). Las pruebas automáticas solo corren en Firefox de escritorio. Probala vos y con 2 o 3 compañeros; cada falla se anota abajo con el modelo, el navegador y qué pasó.

Abrí https://regu-utn-frvm.vercel.app/ (o la dirección que uses). Para no tocar tus datos, empezá con `?ejemplo=1`.

## Resultado de la tanda en Android (Moto g56 5G, Chrome, por USB, versión 0.2.0)

Verificado: instalable sin errores; service worker activo y con la app precargada; abre sin conexión (modo avión simulado) y conserva el perfil; pellizco del mapa con topes de 40 % y 160 %; «Ver completo» (62 %); Planificar sin guardar nada; `.ics` descargado y válido (CRLF, 11 eventos); sin desborde horizontal con zoom de página al 150 % y 200 % en Plan, Ajustes, Materias y Finales; Contanos envía y crea el issue.

**No probado:** avisos con la app cerrada (Chrome no mostró el pedido de permiso para `localhost` y el permiso quedó en «default»); la escala de fuente del sistema (Chrome Android no agranda texto en px, solo se simuló como zoom de página); dos pestañas en el celular; iOS (sin dispositivo).

## Instalación y uso sin conexión

- [ ] Se puede instalar como app (Android: «Instalar»; iOS: «Agregar a inicio»).
- [ ] La app instalada abre con el ícono correcto y sin la barra del navegador.
- [ ] Con el modo avión, abre y muestra tus datos.
- [ ] Al publicar una versión nueva aparece «Actualizar» y no cambia nada hasta que lo aceptás.

## Mapa del plan

- [ ] Pellizcar con dos dedos acerca y aleja, con tope en 40 % y 160 %.
- [ ] «Ver completo» deja el plan entero en pantalla y se puede leer.
- [ ] Las correlativas dicen si piden regular o aprobada.

## Avisos con la app cerrada (solo Chrome, Brave o Edge con la app instalada)

- [ ] Ajustes → Avisos → «Avisarme» pide permiso y queda activado.
- [ ] Al otro día llega la notificación y, al tocarla, abre la pantalla que dice.
- [ ] En Firefox y en iOS el interruptor aparece deshabilitado y lo explica.

## Cargar y planificar

- [ ] El atajo del ícono de la app abre «Cargar nota».
- [ ] Planificar (Más → Planificar): marcar un resultado muestra qué se habilita y al salir no queda guardado.
- [ ] Calendario → «Agregar a mi calendario» baja el archivo `.ics` y Google Calendar lo importa. Mirá los eventos de varios días (el último día se incluye), los títulos con «(estimado)» y los acentos.
- [ ] Con el texto del sistema agrandado al 150 % no se cortan palabras en el mapa ni en Ajustes.

## Dos pestañas

- [ ] Con la app instalada y una pestaña del navegador abiertas a la vez, un cambio hecho en una se ve en la otra sin recargar.

## Datos

- [ ] Ajustes → Backup: exportar, borrar todo e importar devuelve lo mismo.
- [ ] En iOS, volver a abrir la app después de unos días sigue mostrando tus datos (Safari puede borrarlos si no se usa; el backup es el resguardo).

## Anotá lo que falle

| Dispositivo y navegador | Qué probaste | Qué pasó |
|---|---|---|
| | | |
