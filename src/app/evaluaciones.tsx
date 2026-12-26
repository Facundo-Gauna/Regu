// Parciales y entregas con fecha: en Inicio, «¿Ya tenés la nota?» y «Lo que viene»; en Calendario, la hoja para agregar
// uno o abrir el que ya está.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { itemsDeAgenda, type EvaluacionFechada } from '../vista/evaluaciones-agenda.ts';
import { fechaDicha, fechaLista, relativo } from '../vista/formato.ts';
import { enCurso } from '../vista/materias.ts';
import { enlaces } from '../vista/rutas.ts';
import { Aviso, Boton, Campo, Icono, Vacio } from './componentes.tsx';
import { FormEvaluacion } from './formulario-evaluacion.tsx';
import { descargarItems, NOTA_ICS_EVALUACIONES } from './ics-descarga.ts';
import type { Modelo } from './modelo.ts';
import { Selector } from './selector.tsx';
import { callarNota } from './store.ts';

/** Cuántas se ven en Inicio antes de «Ver todas». */
const EN_INICIO = 3;

export function PreguntasNota({ m, preguntas }: { m: Modelo; preguntas: EvaluacionFechada[] }) {
  const [callada, setCallada] = useState<EvaluacionFechada | null>(null);
  const aviso = useRef<HTMLParagraphElement>(null);
  // La pregunta contestada desaparece: el foco va a lo que la reemplaza
  useLayoutEffect(() => { if (callada) aviso.current?.focus(); }, [callada?.clave]);
  return (
    <>
      {callada && <p class="seccion__texto" role="status" tabIndex={-1} ref={aviso}>Te volvemos a preguntar por «{callada.evaluacion.nombre}» de {callada.materia} en unos días.</p>}
      {preguntas.length > 0 && (
        <ul class="evaluaciones" aria-label="Notas que faltan">
          {preguntas.map(x => {
            const e = x.evaluacion;
            return (
              <li key={x.clave} class="evaluaciones__pregunta">
                <span class="fila__detalle">{x.materia}</span>
                <strong>{e.nombre} fue el {fechaDicha(x.fecha, m.hoy)}. ¿Ya tenés {e.conceptual ? 'el resultado' : 'la nota'}?</strong>
                <div class="botonera">
                  <a class="boton boton--primario boton--chico" href={enlaces.cargar(x.materiaId, undefined, e.id)} aria-label={`Cargar ${e.nombre} de ${x.materia}`}>Cargar</a>
                  <Boton chico aria-label={`Todavía no: ${e.nombre} de ${x.materia}`} onClick={() => { setCallada(x); callarNota(x.clave, m.hoy); }}>Todavía no</Boton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function LoQueViene({ m, proximas }: { m: Modelo; proximas: EvaluacionFechada[] }) {
  const [bajado, setBajado] = useState('');
  if (!proximas.length) return null;
  const bajar = (lista: EvaluacionFechada[]) => setBajado(descargarItems(itemsDeAgenda(lista, m.items, m.hoy)));
  return (
    <div class="lo-que-viene">
      <h3 class="evaluaciones__titulo">Lo que viene</h3>
      <ul class="evaluaciones" aria-label="Lo que viene">
        {proximas.slice(0, EN_INICIO).map(x => (
          <li key={x.clave} class="evaluaciones__proxima">
            <div>
              <strong>{x.evaluacion.nombre}</strong>
              <span class="fila__detalle">{x.materia}</span>
              <span>{relativo(x.fecha, m.hoy)} · {fechaLista(x.fecha, m.hoy)}</span>
            </div>
            {/* Con una sola, el botón va abajo con su texto */}
            {proximas.length > 1 && <button type="button" class="boton boton--icono" aria-label={`Agregar a mi calendario: ${x.evaluacion.nombre} de ${x.materia}`} onClick={() => bajar([x])}><Icono nombre="calendario" /></button>}
          </li>
        ))}
      </ul>
      <div class="botonera">
        <Boton chico onClick={() => bajar(proximas)}><Icono nombre="calendario" tam={16} /> {proximas.length > 1 ? 'Agregar todas a mi calendario' : 'Agregar a mi calendario'}</Boton>
        {proximas.length > EN_INICIO && <a class="enlace-seccion" href={enlaces.calendario()}>Ver todas <Icono nombre="der" tam={14} /></a>}
      </div>
      {bajado && <Aviso tipo="ok">Se bajó {bajado}. Abrilo con tu app de calendario. {NOTA_ICS_EVALUACIONES}</Aviso>}
    </div>
  );
}

/** En Calendario: agregar un parcial o entrega eligiendo la materia en curso, o abrir uno que ya está. */
export function HojaEvaluacion({ m, materiaId, evaluacionId, onListo }: { m: Modelo; materiaId?: string; evaluacionId?: string; onListo: () => void }) {
  const materias = enCurso(m.items);
  const [elegida, setElegida] = useState(materiaId ?? (materias.length === 1 ? materias[0]!.item.id : ''));
  if (!materias.length) {
    return (
      <Vacio icono="materias" titulo="No tenés materias en curso">
        <a href={enlaces.materias()}>Marcá una como «cursando»</a> y vas a poder agregarle parciales y entregas.
      </Vacio>
    );
  }
  const actual = materias.find(x => x.item.id === elegida);
  const existentes = actual?.cursada.evaluaciones ?? [];
  const inicial = existentes.find(e => e.id === evaluacionId);
  return (
    <>
      {!evaluacionId && (
        <Campo etiqueta="Materia">
          <Selector valor={elegida} onCambio={setElegida} opciones={[...(elegida ? [] : [{ valor: '', etiqueta: 'Elegí una materia' }]), ...materias.map(x => ({ valor: x.item.id, etiqueta: x.item.nombre }))]} />
        </Campo>
      )}
      {inicial && <p class="fila__detalle">{actual!.item.nombre}</p>}
      {actual && (
        <FormEvaluacion key={actual.item.id} m={m} materiaId={actual.item.id} cursadaId={actual.cursada.id} existentes={existentes} inicial={inicial} pideFecha={!inicial} {...(actual.cursada.estructura ? { partes: actual.cursada.estructura.partes } : {})} onListo={onListo} />
      )}
    </>
  );
}
