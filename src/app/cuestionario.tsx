// «¿Nos das una mano?»: la invitación dentro de «Contanos» y la pantalla con una ronda de hasta 3 preguntas.
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  NO_SE, armarEnvioDatos, nombreCorto, preguntasPendientes, siguienteRonda, situacionDe, textoDeDatos, type Pregunta, type RespuestaElegida,
} from '../vista/cuestionario.ts';
import { CONTEXTO_MAX, DATOS_MAX_RESPUESTAS, mandarEnvio } from '../vista/feedback.ts';
import { enlaces } from '../vista/rutas.ts';
import { Aviso, Boton, Campo, Segmentado } from './componentes.tsx';
import { guardarRonda, leerRespondidas, leerRonda, marcarRespondidas } from './cuestionario-guardado.ts';
import type { Modelo } from './modelo.ts';
import { AvisoDeFallo, BotonesDeSalida, TextoACopiar, URL_ENVIO, esFallo, useSalidaManual } from './pantallas/envio.tsx';

type Estado = 'editando' | 'enviando' | 'enviado' | 'sin-envio' | 'error' | 'servidor' | 'tope';

function pendientes(m: Modelo): Pregunta[] {
  const estados = new Map(m.items.map(i => [i.id, i.resumen.estado.estado]));
  for (const r of m.datos.requisitos) {
    if (r.estado === 'cumplido') estados.set(r.requisitoId, 'aprobada');
    if (r.estado === 'en-curso') estados.set(r.requisitoId, 'cursando');
  }
  return preguntasPendientes(m.plan, id => situacionDe(estados.get(id)), leerRespondidas());
}

const sinPreguntas = (carrera: string) => `Por ahora no tenemos más preguntas de ${carrera}. ¡Gracias!`;

export function Invitacion({ m }: { m: Modelo }) {
  const carrera = nombreCorto(m.plan.carrera.nombre);
  const n = siguienteRonda(pendientes(m)).length;
  const cuantas = n === 1 ? 'Es 1 pregunta' : `Son ${n} preguntas`;
  return (
    <section class="tarjeta cuestionario__invitacion" aria-labelledby="invitacion-titulo">
      <h2 id="invitacion-titulo" class="cuestionario__subtitulo">¿Nos das una mano?</h2>
      {n === 0 && <p class="seccion__texto">{sinPreguntas(carrera)}</p>}
      {n > 0 && (
        <>
          <p class="seccion__texto">Hay datos de {carrera} que el plan no aclara. {cuantas}, menos de un minuto.</p>
          <a class="boton boton--secundario" href={enlaces.preguntas()}>Dale, a ver</a>
        </>
      )}
    </section>
  );
}

function CampoDePregunta({ p, valor, error, onCambio }: { p: Pregunta; valor: RespuestaElegida; error: boolean; onCambio: (v: RespuestaElegida) => void }) {
  const opciones = [...p.opciones.map(o => o.texto), NO_SE];
  return (
    <div class="tarjeta cuestionario__pregunta">
      <Segmentado nombre={p.id} etiqueta={p.texto} valor={valor.opcion ?? ''} opciones={opciones.map(o => ({ valor: o, etiqueta: o }))}
        onCambio={opcion => onCambio({ ...valor, opcion })} />
      {p.conDetalle && valor.opcion !== NO_SE && (
        <Campo etiqueta="Escribilo acá (corto)" {...(error ? { error: 'Escribilo acá o tocá «No sé».' } : {})}>
          <input type="text" maxLength={CONTEXTO_MAX} value={valor.detalle ?? ''} onInput={e => onCambio({ ...valor, detalle: e.currentTarget.value })} />
        </Campo>
      )}
    </div>
  );
}

function VistaPrevia({ envio }: { envio: ReturnType<typeof armarEnvioDatos>['envio'] }) {
  return (
    <details class="plegable">
      <summary>Ver qué se manda</summary>
      <div class="plegable__cuerpo">
        {envio && (
          <ul class="razones">
            <li>Carrera: {envio.carrera} · plan {envio.plan}</li>
            {envio.respuestas.map(r => <li key={r.id}>{r.pregunta} → {r.respuesta}{r.detalle ? `: ${r.detalle}` : ''}</li>)}
          </ul>
        )}
        {!envio && <p class="nota-ayuda">Todavía no hay nada para mandar.</p>}
        <p class="nota-ayuda">No se mandan tus notas, tu historial ni tu nombre, ni si aprobaste algo. Los «No sé» no viajan.</p>
      </div>
    </details>
  );
}

export function Cuestionario({ m }: { m: Modelo }) {
  const [ronda, setRonda] = useState(() => siguienteRonda(pendientes(m)));
  const [elegidas, setElegidas] = useState(leerRonda);
  const [estado, setEstado] = useState<Estado>('editando');
  const [falta, setFalta] = useState<string>();
  const [vacio, setVacio] = useState(false);
  const [trampa, setTrampa] = useState('');
  const enviando = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primera = useRef(true);
  const armado = armarEnvioDatos(m.plan, ronda, elegidas, trampa);
  const salida = useSalidaManual(() => (armado.envio ? textoDeDatos(armado.envio) : ''));
  const listo = estado === 'enviado' || estado === 'sin-envio';

  // Al agradecer o al pasar a otra ronda, el foco va al título (no al entrar a la pantalla)
  useEffect(() => {
    if (!primera.current) titulo.current?.focus();
    primera.current = false;
  }, [ronda, listo]);

  const cambiar = (id: string, valor: RespuestaElegida) => {
    const nuevas = { ...elegidas, [id]: valor };
    setElegidas(nuevas);
    guardarRonda(nuevas);
    setFalta(undefined);
    setVacio(false);
    salida.olvidar();
  };

  const terminar = (final: 'enviado' | 'sin-envio') => {
    marcarRespondidas(armado.contestadas);
    guardarRonda({});
    setEstado(final);
  };

  const enviar = async (e: Event) => {
    e.preventDefault();
    if (enviando.current) return;
    if (armado.falta) return setFalta(armado.falta);
    if (!armado.contestadas.length) return setVacio(true);
    if (!armado.envio) return terminar('sin-envio');
    enviando.current = true;
    setEstado('enviando');
    salida.olvidar();
    const v = await mandarEnvio(URL_ENVIO, armado.envio);
    enviando.current = false;
    if (v === 'enviado') terminar(v);
    else setEstado(v === 'red' ? 'error' : v);
  };

  const otras = () => {
    setRonda(siguienteRonda(pendientes(m)));
    setElegidas({});
    setEstado('editando');
  };

  const carrera = nombreCorto(m.plan.carrera.nombre);
  const cabecera = <h1 class="pagina__titulo" ref={titulo} tabIndex={-1}>¿Nos das una mano?</h1>;

  if (listo) {
    const quedan = Math.min(pendientes(m).length, DATOS_MAX_RESPUESTAS);
    return (
      <div class="pagina cuestionario">
        {cabecera}
        <Aviso tipo="ok" titulo={estado === 'enviado' ? '¡Gracias! Nos ayuda un montón.' : '¡Gracias igual! No mandamos nada.'} />
        {quedan === 0 && <p class="seccion__texto">{sinPreguntas(carrera)}</p>}
        <div class="botonera">
          {quedan > 0 && <Boton variante="primario" onClick={otras}>{quedan === 1 ? 'Dale, otra más' : `Dale, otras ${quedan}`}</Boton>}
          <a class="boton boton--secundario" href={enlaces.contanos()}>Cerrar</a>
        </div>
      </div>
    );
  }

  if (!ronda.length) {
    return (
      <div class="pagina cuestionario">
        {cabecera}
        <p class="seccion__texto">{sinPreguntas(carrera)}</p>
        <div class="botonera"><a class="boton boton--secundario" href={enlaces.contanos()}>Volver a Contanos</a></div>
      </div>
    );
  }

  return (
    <div class="pagina cuestionario">
      {cabecera}
      <p class="seccion__texto">Lo que sepas de {carrera}. Si no te acordás, «No sé» está perfecto.</p>
      <form class="formulario" onSubmit={enviar} noValidate>
        {ronda.map(p => <CampoDePregunta key={p.id} p={p} valor={elegidas[p.id] ?? {}} error={falta === p.id} onCambio={v => cambiar(p.id, v)} />)}
        <p class="nota-ayuda">Con tus respuestas se mandan los nombres de las materias de las preguntas, tu carrera y el plan.</p>
        <VistaPrevia envio={armado.envio} />
        <div class="trampa" aria-hidden="true">
          <input type="text" name="sitio_web" tabIndex={-1} autocomplete="off" value={trampa} onInput={e => setTrampa(e.currentTarget.value)} />
        </div>
        {vacio && <Aviso tipo="error" titulo="Tocá alguna respuesta (puede ser «No sé»)." />}
        <AvisoDeFallo estado={estado} />
        <div class="botonera">
          <Boton type="submit" variante="primario" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Enviar respuestas'}</Boton>
          {esFallo(estado) && <BotonesDeSalida salida={salida} />}
        </div>
        <TextoACopiar salida={salida} />
      </form>
    </div>
  );
}
