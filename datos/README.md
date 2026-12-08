# Datos de la app

Hay dos tipos de datos:

1. **Datos de referencia** (esta carpeta): planes, calendarios, reglas de aprobación de las cátedras y oferta de otras carreras. Vienen con la app, son iguales para todos los usuarios y se actualizan con nuevas versiones.
2. **Datos del usuario**: su estado, notas y elecciones. Viven en el dispositivo (IndexedDB) y se exportan como backup. **Nunca se mezclan** con los de referencia: referencian sus `id`.

```
datos/
├── esquemas/
│   ├── plan.schema.json          JSON Schema del plan
│   └── calendario.schema.json    JSON Schema del calendario
├── planes/
│   └── utn-frvm-isi-2023.json    Plan ISI 2023 (transcripto 23/11/2026)
├── calendarios/
│   └── utn-frvm-2026-27.json     Calendario académico 2026/27
├── reglas/
│   └── utn-frvm-isi-2026.json    Reglas de aprobación de las cátedras de 1.er, 2.º y 3.er año (planificaciones 2026)
└── oferta/
    └── utn-frvm-2026.json        Básicas de ISI que también dicta Electrónica: cuatrimestre y horario (2026)
```

Validar todo: `node herramientas/validar-datos.mjs` (sin dependencias). Sale con código 1 si hay errores. Cada oferta se valida contra el plan de `datos/planes` cuyo `id` es su `planId`.

## 1. Convenciones

- **ids**: minúsculas, números y guiones (`analisis-matematico-1`). Son estables: **nunca se usa el número del PDF** como referencia, porque cambia entre planes. El número se guarda en `numero` solo para mostrarlo.
- **Fechas**: `AAAA-MM-DD`, hora local de Argentina.
- **Dato desconocido**: `null` (ej. `horas: null` = "no especificado"). La app lo muestra así y deja que el usuario lo complete.
- **`verificar`**: lista de dudas de la transcripción. La app las muestra como advertencias y el validador las lista.
- **`regimenOrigen`**: de dónde sale el régimen cuando el plan no lo trae (`plan`, `horario`, `inferido`, `usuario`).
- **`schemaVersion`**: versión del formato. Cuando cambie, se agrega una migración.

## 2. Plan: semántica

### Correlativas

Cada materia, electiva y requisito tiene:

```json
"correlativas": {
  "cursar": { "regularizadas": [...], "aprobadas": [...] },
  "rendir": { "aprobadas": [...] | "todas" }
}
```

| Campo | Columna del PDF | Se cumple si la correlativa está… |
|---|---|---|
| `cursar.regularizadas` | Para cursar → Cursadas | regular **o** aprobada |
| `cursar.aprobadas` | Para cursar → Aprobadas | aprobada |
| `rendir.aprobadas` | P/Rendir → Aprobadas | aprobada |

- `"todas"` en `rendir.aprobadas`: todas las materias obligatorias, los paquetes de electivas y los requisitos del plan, **excepto** el propio ítem y los demás que también digan `"todas"`. En ISI 2023 lo usan Proyecto Final y PPS.
- Las correlativas pueden apuntar a materias obligatorias o a electivas, nunca a paquetes, requisitos ni títulos.
- **Excepciones del reglamento**: no van en el plan; las aplica el motor (§4 de `docs/idea.md`). Son la de 1 ciclo lectivo para rendir, la de aprobación directa y la de últimas materias.

### Electivas

- `paquetesElectivas`: lo que el plan exige por nivel. `horasExigidas: null` = el plan oficial lo indica, pero no está transcripto.
- `electivas`: catálogo de las materias electivas que se pueden tomar, con sus horas, régimen y correlativas. `paquetesSugeridos` es solo una sugerencia: **el usuario elige** a qué paquete imputa cada electiva (ver §4).
- Las correlativas de las electivas del catálogo actual están **adaptadas del plan 2008** y marcadas con `verificar`.

### Requisitos no-materia

PPS, habilitación profesional, pasantías, seminarios. Usan el mismo formato de correlativas: `cursar` = para iniciarlo, `rendir` = para acreditarlo.

### Títulos

```json
{ "id": "...", "tipo": "intermedio", "hastaNivel": 4 }
```

Se obtiene completando **todo lo que tenga `nivel <= hastaNivel`**: materias obligatorias, paquetes de electivas (horas cumplidas) y requisitos. A eso se suman los `requisitosExtra`. `hastaNivel: null` = todo el plan (título final).

## 3. Calendario: semántica

- `ciclosLectivos`: del inicio de clases al último llamado de feb–mar siguiente. Determinan la excepción de 1 ciclo lectivo y el estado de estudiante regular.
- `cuatrimestres`: inicio y fin de cursado. `inscripcion` es opcional. Si falta, la ventana se estima con `reglas.inscripcionCursadoDiasAntes` y `reglas.inscripcionCursadoDiasDespues` (14 y 14), y se muestra como "estimada".
- `periodosExamen`: cada semana de turno, o bloque de mesas móviles, con su inicio de inscripción. `tipo`:
  - `turno`: turno de examen;
  - `mesas-moviles`: mesas de final durante el cursado;
  - `especial`: mesa especial.
  - Las mesas concretas de cada materia (fecha y hora) las carga el usuario, porque solo están en autogestión.
- `feriados`: días no hábiles. Se usan para el cierre de inscripción a 48 h hábiles (`reglas.cierreInscripcionFinalHorasHabiles`). Sábados y domingos tampoco son hábiles.
- `eventos`: informativos (encuestas docentes, días institucionales).

## 4. Datos del usuario (backup)

La fuente de verdad de la forma de los datos es el código: `DatosUsuario` en `src/motor/tipos.ts`, y su lectura y validación en `src/datos/backup.ts`. El mismo formato se usa para lo que se guarda en el dispositivo (IndexedDB) y para el backup exportable:

```json
{
  "app": "regu",
  "schemaVersion": 1,
  "exportado": "2026-11-23T20:00:00.000Z",
  "datos": {
    "perfil": { "planId": "utn-frvm-isi-2023", "calendarioId": "utn-frvm-2026-27", "anioIngreso": 2026 },
    "materias": [
      {
        "materiaId": "bases-datos",
        "cursadas": [{
          "id": "2026-1C", "ciclo": 2026, "cuatrimestre": "1C", "resultado": "regular", "fechaResultado": "2026-07-03",
          "evaluaciones": [
            { "id": "e1", "nombre": "Parcial 1", "tipo": "parcial", "nota": 8, "fecha": "2026-05-12" },
            { "id": "e2", "nombre": "Recuperatorio P2", "tipo": "recuperatorio", "nota": null, "reemplazaA": "e3" }
          ],
          "umbrales": { "promocion": 8, "regular": 6 }
        }],
        "finales": [{ "fecha": "2026-12-11", "resultado": "insuficiente", "nota": 4 }],
        "aprobacion": { "forma": "directa", "nota": 8, "fecha": "2026-07-03", "registradaEnMesa": false },
        "correccion": { "estado": "regular", "motivo": "…", "fecha": "2026-11-20" }
      }
    ],
    "electivasElegidas": [{ "electivaId": "testing-software", "paqueteId": "electivas-nivel-3", "horas": 48 }],
    "requisitos": [{ "requisitoId": "habilitacion-profesional", "estado": "en-curso" }],
    "horasPaquetes": { "electivas-nivel-3": 96 },
    "correccionesPlan": [{ "ref": "comunicacion-datos", "campo": "regimen", "valor": "1C" }],
    "calendario": { "cuatrimestres": [], "periodosExamen": [], "ciclosLectivos": [], "feriados": [] }
  }
}
```

- `materias`, `electivasElegidas` y `requisitos` son obligatorios en el motor; al importar, los que falten se completan con `[]`.
- `horasPaquetes`: horas exigidas por paquete cargadas por el usuario cuando el plan no las trae.
- `correccionesPlan`: arreglos del usuario sobre datos de referencia (ej. un régimen mal transcripto). Se aplican encima del plan sin modificarlo.
- `calendario`: fechas que el usuario cargó y que todavía no están en el calendario de referencia (ej. el cursado del año siguiente). Un ítem con el mismo `id` reemplaza al de referencia; el resto se agrega.
- `evaluaciones` (por cursada): `nota` es de 1 a 10 o `null` (todavía sin nota); `tipo` es `parcial`, `tp`, `recuperatorio` u `otra`; `reemplazaA` apunta a la evaluación cuya nota reemplaza un recuperatorio. `umbrales` son las referencias del usuario; si faltan se usa la regla general 8 / 6 marcada como sin confirmar. Al volver a guardar una cursada se conservan sus notas.
- `enEspera` (por cursada, opcional): fecha en que la persona contestó «Todavía no sé» a «¿Cómo te fue?». Solo vale en una cursada `cursando`; no cambia el estado, solo evita volver a preguntar arriba de todo en Inicio.
- `sistemasNotas` (opcional): sistemas de notas propios para reutilizar en otras materias. Cada uno tiene `id`, `nombre`, `evaluaciones` (`nombre`, `tipo`, y opcionalmente `parte` como índice en `partes` y `peso`), `partes` opcionales (`nombre`, `peso`) y `criterio` (como el de una cursada). No guarda notas. Al importar, un sistema que no se entiende se descarta sin hacer fallar la importación. Si hay alguno, el backup se escribe con `schemaVersion: 2`.
- **Cuatro estados en la interfaz** (cursando, regular, libre, aprobada por promoción, final o equivalencia): se traducen a cursadas, finales y aprobación con `fijarEstado` (`src/datos/acciones.ts`). El formato guardado no cambió, así que los datos anteriores se leen igual.
- Las **mesas de examen por materia** todavía no tienen lugar en el modelo (CAL-4).
- Las preferencias de la app (tema, fecha simulada, último backup) **no** forman parte del backup.

**Importación** (`leerBackup`): rechaza archivos que no son de Regu, versiones de esquema desconocidas o más nuevas, y datos inválidos (fechas, notas fuera de rango, enums), con la ruta de cada error. Los ids que no están en el plan **no se borran**: se conservan y se avisan, porque un plan puede haberse actualizado.

**Decisiones del modelo:**
- **El estado de una materia no se guarda: se calcula** a partir de las cursadas, finales, aprobación, corrección manual y la fecha. Lo único que se guarda son los hechos. Así no hay estados inconsistentes.
- **Aplazos** = cantidad de `finales` con `insuficiente` posteriores al cierre de la última cursada regular. Por eso toda cursada con resultado lleva `fechaResultado`: sin ella se contarían mal los aplazos. Recursar los reinicia.
- **Correcciones** sobre los datos de referencia se guardan aparte para que una actualización del plan no las pise.

## 4 bis. Reglas de cátedra

`datos/reglas/*.json` (tipo `reglas`) trae una regla por materia y ciclo, transcripta de la planificación de la cátedra. Forma: `ReglaCursada` en `src/motor/tipos.ts`, validada por `validarReglas`.

- `tipo: "notas"`: se calcula con las notas. `promocion` y `regular` combinan `cadaInstanciaMin` (mínimo en cada nota), `promedioMin` y `estricto` (la planificación dice «mayor a»). `instancias` es cuántas notas la componen (`null` si no se sabe).
- `tipo: "puntos"`: se suman puntos sobre `puntosTotal` (ej. 100). `promocion` y `regular` llevan solo `puntosMin`; el nivel que la planificación no fija numéricamente se omite. Cada evaluación del alumno vale `peso` puntos y su `nota` (1 a 10) es la proporción obtenida: 16 de 20 puntos = `peso: 20`, `nota: 8`. Sin `peso` en todas las notas no se calcula.
- `tipo: "partes"`: partes ponderadas (por ejemplo, resultados de aprendizaje). `partes` es una lista de `{ id, nombre, peso, min, componentes? }`: `peso` es relativo a las demás partes, `min` la nota para darla por aprobada y `componentes` (`{ nombre, peso }`, suman 100) lo que la compone según la planificación. `promocion` y `regular` llevan `promedioMin` (promedio ponderado de las partes), `estricto` y `partesAprobadasMin` (si falta, todas). Las notas del alumno cuentan para una parte cuando su `parte` es el `id` de la parte, con su `peso` dentro de ella; si la parte tiene varios componentes y falta algún porcentaje, no se calcula.
- `tipo: "texto"`: no se puede expresar sin interpretar (redacción contradictoria, ponderaciones que no se sabe cuándo aplican). Se muestra tal cual y no se calcula.
- Lo calculado nunca promete un resultado: dice qué pasa con lo cargado «según la planificación», y una regla de puntos o partes siempre lleva dudas en `verificar` hasta que la cátedra la confirme.
- `tambien`: lo que las notas no deciden (asistencia, laboratorios). La app lo muestra como «depende de vos».
- `fuente` (archivo, sección, cita literal) y `verificar` (dudas): una regla con dudas se muestra «A confirmar».
- Las referencias de color de una cursada salen, en este orden, de lo que fijó el usuario, de la regla de la cátedra o de la regla general 8 / 6 sin confirmar.
- En las reglas de notas y de puntos, las notas no se vinculan a una instancia concreta: cuentan todas las notas vigentes (un recuperatorio con nota reemplaza a la que indica y ocupa su lugar).

## 4 ter. Oferta de otras carreras

`datos/oferta/*.json` (tipo `oferta`) dice qué materias del plan propio (ISI) se dictan también en otra carrera, en qué cuatrimestre y con qué horario, para poder cursarlas con esa carrera. Solo las básicas comunes, no el plan completo de la otra carrera. Forma: `ArchivoOferta` en `src/datos/oferta.ts`, validada por `validarOferta`. Es de solo lectura: no cambia el perfil ni el backup.

```json
{
  "schemaVersion": 1, "tipo": "oferta", "id": "utn-frvm-oferta-2026", "planId": "utn-frvm-isi-2023", "versionDatos": 1,
  "ciclo": 2026, "fuente": ["…"], "nota": "…",
  "carreras": [{ "id": "electronica", "nombre": "Ingeniería Electrónica", "planAnio": 2023 }],
  "ofertas": [{
    "materiaId": "fisica-1", "carrera": "electronica", "nombreEnCarrera": "Física I",
    "cuatrimestre": "2C", "origen": "plan",
    "horarios": [{ "dia": "mar", "inicio": "18:15", "fin": "21:35" }],
    "verificar": ["…"]
  }]
}
```

- `materiaId`: id de la materia en el plan propio; tiene que existir. `carrera`: una de las `carreras` del archivo. Una sola oferta por materia y carrera.
- `nombreEnCarrera`: el nombre tal como figura en el plan de la otra carrera.
- `cuatrimestre` (`1C`, `2C` o `anual`): cuándo la dicta la otra carrera. El cuatrimestre de ISI no se guarda acá: sale del régimen del plan ISI. `origen`: de dónde sale (`plan` de la otra carrera o `grilla` de horarios).
- `horarios`: franjas semanales como las de una cursada (`dia` de `lun` a `sab`, `inicio` y `fin` en `HH:MM`, el fin después del inicio). Son aproximadas: pueden cambiar. `null` = sin conocer; nunca se inventa un horario. Solo se cargan cuando la grilla da el día y la hora con seguridad; no hay grilla del 1C.
- Los datos no son oficiales: cada oferta lleva sus dudas en `verificar` y se muestra «a confirmar».
- Siempre valen las correlativas del plan propio (ISI), aunque se curse con otra carrera.
- Carreras cargadas: Electrónica, Mecánica, Química y Civil (planes 2023). Solo entran las básicas con el mismo nombre que en ISI y con régimen en el plan de la otra carrera; si falta el régimen (Mecánica 4.º y 5.º nivel, Civil desde el 2.º nivel) o el nombre es otro, queda afuera. Una anual o un 1C nunca llevan horario: la única grilla es la del 2C.

## 5. Agregar o actualizar un plan

1. Copiar un plan existente y cambiar `id`, `carrera`, `anioPlan`.
2. Transcribir materias por nivel; usar ids descriptivos.
3. Lo que no esté en el PDF va en `null` + `verificar`.
4. Correr `node herramientas/validar-datos.mjs` hasta tener 0 errores.
5. Subir `versionDatos` en cada cambio.
