import { useEffect, useRef, useState } from 'preact/hooks';
import type { Evaluacion, Falta, ResultadoCursada } from '../../motor/index.ts';
import * as A from '../../datos/acciones.ts';
import { detalleCorto, etiquetaRegimen, presentarMateria } from '../../vista/estados.ts';
import { fechaLista, nombreCuatrimestre } from '../../vista/formato.ts';
import { reglaEnCursada, seguimientoCursada } from '../../vista/seguimiento.ts';
import { relaciones } from '../../vista/mapa.ts';
import { enlaces } from '../../vista/rutas.ts';
import { caminoMateria, GLOSA, type Camino } from '../../vista/camino.ts';
import { veredictoCursar, veredictoRendir, type Veredicto } from '../../vista/veredicto.ts';
import { Aviso, Boton, Hoja, Icono, Insignia, Seccion, SinConfirmar, Vacio } from '../componentes.tsx';
import { FormComoTeFue, FormCorreccion, FormEstado, FormFinal } from '../formularios.tsx';
import { FormEvaluacion, guardarEvaluacion } from '../formulario-evaluacion.tsx';
import type { Modelo } from '../modelo.ts';
import { Compartir } from '../compartido.tsx';
import { EditorNotas, type InicioEditor } from '../editor-notas.tsx';
import { NOMBRE_PERIODO, periodosInvalidos } from '../../vista/periodo.ts';
import { GLOSARIO } from '../../vista/resultados.ts';
import { CargarValor } from '../estructura.tsx';
import { NO_SE_PUDO } from '../../vista/evaluacion.ts';
import { cargada } from '../../vista/opciones.ts';
import { actualizar } from '../store.ts';
import { Celebracion } from '../celebracion.tsx';
import { BotonBorrar } from '../boton-borrar.tsx';
import { reglaDe, SeguimientoCursada } from '../seguimiento-cursada.tsx';
import { FormHorarios, resumenHorario } from '../horarios.tsx';
import { DondeCursar } from '../oferta.tsx';

const RESULTADO_CURSADA: Record<ResultadoCursada, string> = {
  cursando: 'Cursando',
  regular: 'Regular',
  'aprobada-directa': 'Promoción',
  'promocion-practica': 'Práctica promocionada',
  libre: 'Libre',
};

const RESULTADO_FINAL = { aprobado: 'Aprobado', insuficiente: 'Aplazo', ausente: 'Ausente' } as const;

function Enlaces({ m, ids }: { m: Modelo; ids: string[] }) {
  if (!ids.length) return <span class="fila__detalle">Ninguna</span>;
  return (
    <ul class="etiquetas">
      {ids.map(id => {
        const item = m.items.find(i => i.id === id);
        return (
          <li key={id}>
            <a class={`etiqueta${item ? ` t-${item.presentacion.tono}` : ''}`} href={enlaces.materia(id)}>
              {item ? <Icono nombre={item.presentacion.icono} tam={13} /> : null}
              {item?.nombre ?? id}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Las correlativas que faltan, con el color del estado en que están hoy y qué hace falta hacer con cada una. */
function Faltan({ faltan, m, pendientes }: { faltan: Falta[]; m: Modelo; pendientes: boolean }) {
  if (!faltan.length) return null;
  return (
    <div class="faltan">
      <span class="fila__detalle">{pendientes ? 'Pendientes (por ahora no te las piden):' : 'Te faltan:'}</span>
      <ul class="etiquetas">
        {faltan.map(f => {
          const item = m.items.find(i => i.id === f.id);
          return (
            <li key={f.id}>
              <a class={`etiqueta t-${item?.presentacion.tono ?? 'bloqueada'}`} href={item ? enlaces.materia(f.id) : enlaces.plan()}>
                {item && <Icono nombre={item.presentacion.icono} tam={13} />}
                {f.nombre}
                <small>{f.requerido === 'regular' ? 'falta regularizar' : f.requerido === 'aprobada' ? 'falta aprobar' : 'falta cumplir'}</small>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FilaVeredicto({ etiqueta, v, faltan, m }: { etiqueta: string; v: Veredicto; faltan: Falta[]; m: Modelo }) {
  return (
    <div class="veredicto">
      <span class="veredicto__que">{etiqueta}</span>
      <div class="veredicto__cuerpo">
        <strong class="veredicto__titulo">
          <Icono nombre={v.icono} tam={18} /> {v.titulo}
        </strong>
        {v.detalle && <p class="veredicto__detalle">{v.detalle}</p>}
        <Faltan faltan={faltan} m={m} pendientes={v.puede === true} />
      </div>
    </div>
  );
}

type Panel = 'personalizar' | 'poner' | 'cursada' | 'empezar' | 'final' | 'aprobada' | 'correccion' | 'promocion' | 'regularidad' | 'libre' | 'nota' | 'horario' | 'compartir' | null;

/** Los tres pasos del camino: cursada, final y aprobada, con el actual marcado. */
function Pasos({ c }: { c: Camino }) {
  const TEXTO = { hecho: 'hecho', actual: 'paso actual', pendiente: 'pendiente', omitido: 'no hizo falta' } as const;
  return (
    <ol class="camino" aria-label="Camino de la materia">
      {c.pasos.map((p, i) => (
        <li key={p.clave} class={`camino__paso camino__paso--${p.estado}`} aria-current={p.estado === 'actual' ? 'step' : undefined}>
          <span class="camino__marca" aria-hidden="true">{p.estado === 'hecho' ? <Icono nombre="check" tam={16} /> : p.estado === 'omitido' ? '–' : i + 1}</span>
          <span class="camino__etiqueta">{p.etiqueta}<span class="oculto"> ({TEXTO[p.estado]})</span></span>
          {p.nota && <span class="camino__nota">{p.nota}</span>}
        </li>
      ))}
    </ol>
  );
}

/** Qué sigue ahora, con la única acción que corresponde al estado. */
function SiguientePaso({ c, abrir, m, id }: { c: Camino; abrir: (p: Exclude<Panel, null>) => void; m: Modelo; id: string }) {
  return (
    <div class="tarjeta siguiente">
      <strong>{c.titulo}</strong>
      <p class="fila__detalle">{c.texto}</p>
      {c.accion === 'empezar' && <Boton variante="primario" onClick={() => abrir('empezar')}>Empezar a cursarla</Boton>}
      {c.accion === 'resultado' && <FormComoTeFue m={m} materiaId={id} onListo={() => {}} />}
      {c.accion === 'final' && <Boton variante="primario" onClick={() => abrir('final')}>Cargar resultado del final</Boton>}
      {c.accion === 'recursar' && <Boton variante="primario" onClick={() => abrir('empezar')}>Volver a cursarla</Boton>}
    </div>
  );
}

/** Los "Te faltan: …" ya se muestran como etiquetas con enlace: no se repiten en el texto. */
const sinFaltan = (razones: string[]) => razones.filter(t => !t.startsWith('Te faltan'));

type Pestania = 'resumen' | 'notas' | 'correlativas' | 'historial';
const PESTANIAS: { clave: Pestania; etiqueta: string }[] = [
  { clave: 'resumen', etiqueta: 'Estado' },
  { clave: 'notas', etiqueta: 'Notas' },
  { clave: 'correlativas', etiqueta: 'Correlativas' },
  { clave: 'historial', etiqueta: 'Historial' },
];

export function Materia({ m, id }: { m: Modelo; id: string }) {
  const [panel, setPanel] = useState<Panel>(null);
  const estadoInicial = m.items.find(i => i.id === id)?.resumen.estado.estado;
  // Cursándola, lo que más se usa son las notas: se abre ahí
  const [pestania, setPestania] = useState<Pestania>(estadoInicial === 'cursando' ? 'notas' : 'resumen');
  useEffect(() => setPestania(m.items.find(i => i.id === id)?.resumen.estado.estado === 'cursando' ? 'notas' : 'resumen'), [id]);
  const [evaluacionEditada, setEvaluacionEditada] = useState<Evaluacion | undefined>(undefined);
  const [inicioEditor, setInicioEditor] = useState<InicioEditor>('evaluaciones');
  const personalizar = (inicio: InicioEditor) => {
    setInicioEditor(inicio);
    setPanel('personalizar');
  };
  const [errorPoner, setErrorPoner] = useState('');
  const [horarioDe, setHorarioDe] = useState<string | null>(null);
  const recienEmpezada = useRef(false);
  const item = m.items.find(i => i.id === id);
  const vigente = item?.resumen.estado.cursadaVigente;
  // Al empezar una materia se pregunta cómo se aprueba (se puede cerrar y hacerlo después)
  useEffect(() => {
    if (!recienEmpezada.current || item?.resumen.estado.estado !== 'cursando' || !vigente) return;
    recienEmpezada.current = false;
    const regla = reglaDe(id, vigente.ciclo);
    // Si la cátedra cuenta por puntos o por partes, se ofrece su estructura en Notas en lugar de los sistemas genéricos
    if (regla && reglaEnCursada(vigente, regla).modo === 'ofrecer') return;
    if (!seguimientoCursada(vigente, regla).criterio && !vigente.estructura) personalizar('partidas');
  }, [vigente?.id, item?.resumen.estado.estado]);
  if (!item) {
    return (
      <div class="pagina">
        <Vacio icono="alerta" titulo="Esa materia no existe en el plan"><a href={enlaces.materias()}>Volver a Materias</a></Vacio>
      </div>
    );
  }
  const r = item.resumen;
  const datos = m.datos.materias.find(x => x.materiaId === id);
  const rel = relaciones(m.plan, id);
  const p = presentarMateria(r);
  const cerrar = () => {
    setPanel(null);
    setEvaluacionEditada(undefined);
    setHorarioDe(null);
    setErrorPoner('');
  };
  const abrirHorario = (cursadaId: string) => {
    setHorarioDe(cursadaId);
    setPanel('horario');
  };
  const titulos: Record<Exclude<Panel, null>, string> = {
    cursada: 'Cambiar estado', empezar: 'Empezar a cursarla', final: 'Cargar final', aprobada: 'Marcar como aprobada', correccion: 'Corregir el estado',
    promocion: 'Promocioné', regularidad: 'Regularicé', libre: 'Quedé libre',
    nota: evaluacionEditada ? 'Editar nota' : 'Cargar nota',
    personalizar: 'Personalizar mis notas', poner: evaluacionEditada?.nombre ?? 'Cargar nota',
    horario: 'Horario de cursada',
    compartir: 'Compartir cómo se califica',
  };
  const cursadaVigente = r.estado.cursadaVigente;
  const camino = caminoMateria(r, m.hoy);
  // Una cursada de un ciclo que todavía no empezó: el motor la ignora hasta que arranque, así que se muestra como "anotada"
  const anotada = datos?.cursadas.find(c => c.ciclo > m.resumen.ciclo && c.resultado === 'cursando');
  const estadoActual = r.estado.estado;
  const hayAcciones = !!(datos?.aprobacion || datos?.correccion);

  return (
    <div class="pagina">
      <a class="volver" href={enlaces.materias()}><Icono nombre="izq" tam={16} /> Materias</a>
      <header class={`encabezado-materia t-${p.tono}`}>
        <Celebracion estado={estadoActual} />
        {estadoActual === 'aprobada' && <span class="encabezado-materia__sello" aria-hidden="true"><Icono nombre="check" tam={28} /></span>}
        <h1>{item.nombre}</h1>
        <p class="encabezado-materia__meta">
          {item.nivel ? `${item.nivel}.º año · ` : 'Electiva · '}
          {etiquetaRegimen(r.regimen)}
        </p>
        <div class="encabezado-materia__estado">
          <Insignia p={p} />
          {item.sinConfirmar.length > 0 && (
            <SinConfirmar titulo="Datos sin confirmar" materiaId={id}>
              {cerrarAviso => (
                <>
                  <ul class="razones">{item.sinConfirmar.map(t => <li key={t}>{t}</li>)}</ul>
                  <p class="fila__detalle">
                    Si ves algo distinto en autogestión,{' '}
                    <button type="button" class="enlace-boton" onClick={() => { cerrarAviso(); setPanel('correccion'); }}>corregí el estado</button> a mano.
                  </p>
                </>
              )}
            </SinConfirmar>
          )}
        </div>
        <p class="fila__detalle">{r.estado.corregido ? 'Estado corregido a mano.' : detalleCorto(r, m.hoy)}</p>
        <Boton chico onClick={() => setPanel('cursada')}><Icono nombre="editar" tam={16} /> Cambiar estado</Boton>
      </header>

      {periodosInvalidos(m.datos, m.plan).filter(x => x.materiaId === id).map(x => {
        const ocupado = A.correccionBloqueada(datos?.cursadas ?? [], x.cursadaId, x.correcto);
        return (
          <Aviso key={x.cursadaId} tipo="alerta" titulo={`Esta materia es ${NOMBRE_PERIODO[x.correcto] === 'anual' ? 'anual' : `de ${NOMBRE_PERIODO[x.correcto]}`}`}
            accion={ocupado ? undefined : <Boton chico onClick={() => actualizar(d => A.corregirPeriodo(d, id, x.cursadaId, x.correcto))}>Corregir</Boton>}>
            Tenés una cursada {x.cursadaId.slice(0, 4)} cargada como {NOMBRE_PERIODO[x.actual]}.{ocupado ? ' Ya hay otra en el período correcto, también con datos: borrá la que no sirva en «Cursadas».' : ' Al corregirla se conservan las notas.'}
          </Aviso>
        );
      })}

      <nav class="pestanias" aria-label="Secciones de la materia">
        {PESTANIAS.filter(t => t.clave !== 'notas' || cursadaVigente).map(t => (
          <button key={t.clave} type="button" class={`pestanias__item${pestania === t.clave ? ' pestanias__item--activa' : ''}`} aria-pressed={pestania === t.clave} onClick={() => setPestania(t.clave)}>
            {t.etiqueta}
          </button>
        ))}
      </nav>

      {pestania === 'resumen' && (
        <>
          <Seccion titulo="Tu camino">
            <div class="tarjeta camino-tarjeta">
              <Pasos c={camino} />
              <details class="camino__glosa">
                <summary>¿Qué es cursar, rendir y promocionar?</summary>
                <p>{GLOSA}</p>
                <dl class="glosario">
                  {GLOSARIO.map(g => (
                    <div key={g.termino}>
                      <dt>{g.termino}</dt>
                      <dd>{g.texto}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
            {anotada && estadoActual === 'no-cursada' ? (
              <div class="tarjeta siguiente">
                <strong>Anotada para el {nombreCuatrimestre(anotada.cuatrimestre).toLowerCase()} {anotada.ciclo}</strong>
                <p class="fila__detalle">Va a figurar como «cursando» cuando arranque. Podés sacarla desde «Cursadas».</p>
              </div>
            ) : (
              <SiguientePaso c={camino} abrir={setPanel} m={m} id={id} />
            )}
          </Seccion>

          {/* Las condiciones solo aparecen cuando hay algo que decidir: cursarla de nuevo, o rendir el final */}
          {(estadoActual === 'no-cursada' || estadoActual === 'recursar' || estadoActual === 'regular') && (
            <Seccion titulo="Qué podés hacer">
              <div class="tarjeta veredictos">
                {estadoActual !== 'regular' && <FilaVeredicto etiqueta="Cursar" v={veredictoCursar(r)} faltan={r.cursar.faltan} m={m} />}
                {estadoActual === 'regular' && <FilaVeredicto etiqueta="Rendir" v={veredictoRendir(r, m.hoy)} faltan={r.rendir.faltan} m={m} />}
              </div>
            </Seccion>
          )}

          <DondeCursar m={m} id={id} />
        </>
      )}

      {pestania === 'notas' && cursadaVigente && (
        <SeguimientoCursada
          hoy={m.hoy}
          cursada={cursadaVigente}
          regla={reglaDe(id, cursadaVigente.ciclo)}
          materiaId={id}
          abrirNota={() => { setEvaluacionEditada(undefined); setPanel('nota'); }}
          editarNota={e => { setEvaluacionEditada(e); setPanel('nota'); }}
          ponerNota={e => { setEvaluacionEditada(e); setPanel('poner'); }}
          personalizar={personalizar}
        />
      )}

      {pestania === 'notas' && cursadaVigente && (cursadaVigente.evaluaciones?.length || cursadaVigente.estructura) && (
        <Boton onClick={() => setPanel('compartir')}>Compartir cómo se califica</Boton>
      )}

      {pestania === 'notas' && cursadaVigente && (
        <Seccion titulo="Horario" acciones={<Boton chico onClick={() => abrirHorario(cursadaVigente.id)}><Icono nombre="editar" tam={16} /> {cursadaVigente.horarios?.length ? 'Editar' : 'Cargar'}</Boton>}>
          <p class="seccion__texto">{resumenHorario(cursadaVigente) ?? 'Cargá los días y horas para saber si se pisa con otra materia.'}</p>
        </Seccion>
      )}

      {pestania === 'correlativas' && (
        <>
        <div class="tarjeta correlativas">
          <div>
            <h3>Para cursar necesitás</h3>
            <p class="fila__detalle">Regular (alcanza con regularizarla):</p>
            <Enlaces m={m} ids={rel.requiere.regularizadas} />
            <p class="fila__detalle">Aprobada (por promoción o final):</p>
            <Enlaces m={m} ids={rel.requiere.aprobadas} />
          </div>
          <div>
            <h3>Para rendir el final necesitás aprobadas</h3>
            {rel.requiereParaRendir === 'todas' ? <span class="fila__detalle">Todas las materias del plan, las electivas y los requisitos</span> : <Enlaces m={m} ids={rel.requiereParaRendir} />}
          </div>
          <div>
            <h3>Desbloquea</h3>
            <p class="fila__detalle">Para cursar:</p>
            <Enlaces m={m} ids={rel.desbloqueaCursar} />
            <p class="fila__detalle">Para rendir:</p>
            <Enlaces m={m} ids={rel.desbloqueaRendir} />
          </div>
          <a class="enlace-seccion" href={enlaces.plan(id)}>Verlo en el mapa del plan <Icono nombre="der" tam={14} /></a>
        </div>
          <details class="plegable">
            <summary>Cómo se calculó</summary>
            <div class="plegable__cuerpo">
              <h3>Estado</h3>
              <ul class="razones">{r.estado.razones.map(t => <li key={t}>{t}</li>)}</ul>
              <h3>Para cursar</h3>
              <ul class="razones">
                {sinFaltan(r.cursar.razones).map(t => <li key={t}>{t}</li>)}
                {r.cursar.excepcion && <li>{r.cursar.excepcion}</li>}
              </ul>
              <h3>Para rendir</h3>
              <ul class="razones">
                {sinFaltan(r.rendir.razones).map(t => <li key={t}>{t}</li>)}
                {r.rendir.excepcion && <li>{r.rendir.excepcion}</li>}
              </ul>
            </div>
          </details>
        </>
      )}

      {pestania === 'historial' && (
        <>
          <Seccion titulo="Cursadas" acciones={<Boton chico onClick={() => setPanel('cursada')}><Icono nombre="agregar" tam={16} /> Cargar</Boton>}>
            {datos?.cursadas.length ? (
              <ul class="lista lista--simple">
                {datos.cursadas.map(c => (
                  <li key={c.id} class="fila-simple">
                    <div>
                      <strong>{nombreCuatrimestre(c.cuatrimestre)} {c.ciclo}</strong>
                      <span class="fila__detalle">{RESULTADO_CURSADA[c.resultado]}{c.fechaResultado ? ` · cierre ${fechaLista(c.fechaResultado, m.hoy)}` : ''}</span>
                      {resumenHorario(c) && <span class="fila__detalle">{resumenHorario(c)}</span>}
                    </div>
                    {c.resultado === 'cursando' && (
                      <Boton chico variante="texto" aria-label={`Horario de ${nombreCuatrimestre(c.cuatrimestre)} ${c.ciclo}`} onClick={() => abrirHorario(c.id)}>
                        <Icono nombre="calendario" tam={16} /> Horario
                      </Boton>
                    )}
                    <BotonBorrar etiqueta="Borrar cursada" onBorrar={() => actualizar(d => A.quitarCursada(d, id, c.id))} />
                  </li>
                ))}
              </ul>
            ) : (
              <p class="seccion__texto">Todavía no cargaste cursadas.</p>
            )}
          </Seccion>

          <Seccion titulo="Finales" acciones={<Boton chico onClick={() => setPanel('final')}><Icono nombre="agregar" tam={16} /> Cargar</Boton>}>
            {datos?.finales.length ? (
              <ul class="lista lista--simple">
                {datos.finales.map((f, i) => (
                  <li key={`${f.fecha}-${i}`} class="fila-simple">
                    <div>
                      <strong>{fechaLista(f.fecha, m.hoy)} · {RESULTADO_FINAL[f.resultado]}{f.nota != null ? ` · ${f.nota}` : ''}</strong>
                      <span class="fila__detalle">{f.resultado === 'ausente' ? 'No cuenta como aplazo' : f.soloTeorico ? 'Solo la parte teórica' : f.resultado === 'insuficiente' ? 'Cuenta como aplazo' : ''}</span>
                    </div>
                    <BotonBorrar etiqueta="Borrar final" onBorrar={() => actualizar(d => A.quitarFinal(d, id, i))} />
                  </li>
                ))}
              </ul>
            ) : (
              <p class="seccion__texto">Todavía no cargaste finales.</p>
            )}
          </Seccion>

          <details class="plegable" open={hayAcciones}>
            <summary>Aprobación y corrección a mano</summary>
            <div class="plegable__cuerpo">
              <Seccion titulo="Aprobación" acciones={<Boton chico onClick={() => setPanel('aprobada')}><Icono nombre="check" tam={16} /> Marcar aprobada</Boton>}>
                {datos?.aprobacion ? (
                  <div class="fila-simple">
                    <div>
                      <strong>
                        {datos.aprobacion.forma === 'directa' ? 'Promoción' : datos.aprobacion.forma === 'final' ? 'Final' : 'Equivalencia'}
                        {datos.aprobacion.nota != null ? ` · ${datos.aprobacion.nota}` : ''}
                      </strong>
                      <span class="fila__detalle">
                        {fechaLista(datos.aprobacion.fecha, m.hoy)}
                        {datos.aprobacion.forma === 'directa' ? (datos.aprobacion.registradaEnMesa ? ' · en el acta' : ' · falta pasarla al acta') : ''}
                      </span>
                    </div>
                    <BotonBorrar etiqueta="Quitar aprobación" onBorrar={() => actualizar(d => A.fijarAprobacion(d, id, null))} />
                  </div>
                ) : (
                  <p class="seccion__texto">{r.estado.estado === 'aprobada' ? 'Está aprobada por el final o la cursada cargados.' : 'Sin aprobación cargada.'}</p>
                )}
                {datos?.aprobacion?.forma === 'directa' && datos.aprobacion.registradaEnMesa === false && (
                  <Boton chico onClick={() => actualizar(d => A.fijarAprobacion(d, id, { ...datos.aprobacion!, registradaEnMesa: true }))}>Ya está en el acta</Boton>
                )}
              </Seccion>

              <Seccion titulo="Corrección manual" acciones={<Boton chico onClick={() => setPanel('correccion')}><Icono nombre="editar" tam={16} /> {datos?.correccion ? 'Editar' : 'Corregir'}</Boton>}>
                {datos?.correccion ? (
                  <div class="fila-simple">
                    <div>
                      <strong>Forzado a «{datos.correccion.estado}»</strong>
                      <span class="fila__detalle">{datos.correccion.motivo} · {fechaLista(datos.correccion.fecha, m.hoy)}</span>
                    </div>
                    <BotonBorrar etiqueta="Quitar corrección" onBorrar={() => actualizar(d => A.fijarCorreccion(d, id, null))} />
                  </div>
                ) : (
                  <p class="seccion__texto">Si la cátedra decide algo distinto, podés forzar el estado.</p>
                )}
              </Seccion>

              {datos && (
                <div class="zona-peligro">
                  <BotonBorrar etiqueta="Borrar todos los datos de esta materia" onBorrar={() => actualizar(d => A.borrarMateria(d, id))} />
                  <span class="fila__detalle">Borra cursadas, finales, aprobación y corrección de esta materia.</span>
                </div>
              )}
            </div>
          </details>
        </>
      )}

      <Hoja abierta={panel !== null} titulo={panel ? titulos[panel] : ''} onCerrar={cerrar}>
        {panel === 'cursada' && <FormEstado m={m} materiaId={id} onListo={o => { recienEmpezada.current = o === 'cursando'; cerrar(); }} />}
        {panel === 'empezar' && <FormEstado m={m} materiaId={id} inicial="cursando" onListo={o => { recienEmpezada.current = o === 'cursando'; cerrar(); }} />}
        {panel === 'nota' && cursadaVigente && (
          <FormEvaluacion m={m} materiaId={id} cursadaId={cursadaVigente.id} existentes={cursadaVigente.evaluaciones ?? []} inicial={evaluacionEditada} {...(cursadaVigente.estructura ? { partes: cursadaVigente.estructura.partes } : {})} onListo={cerrar} />
        )}
        {panel === 'poner' && cursadaVigente && evaluacionEditada && (
          <>
            {errorPoner && <Aviso tipo="error">{errorPoner}</Aviso>}
            <CargarValor e={evaluacionEditada} onElegir={nueva => {
              if (guardarEvaluacion(id, cursadaVigente.id, nueva, cargada(evaluacionEditada) ? evaluacionEditada : undefined)) cerrar();
              else setErrorPoner(NO_SE_PUDO);
            }} />
          </>
        )}
        {panel === 'personalizar' && cursadaVigente && (
          // Si la cursada cambia por otro lado, se vuelve a armar y el borrador viejo se tira
          <EditorNotas key={JSON.stringify(cursadaVigente)} m={m} materiaId={id} cursada={cursadaVigente} regla={reglaDe(id, cursadaVigente.ciclo)} inicio={inicioEditor} onListo={cerrar} />
        )}
        {panel === 'compartir' && cursadaVigente && (
          <Compartir materiaId={id} nombre={item.nombre} cursada={cursadaVigente} regla={reglaDe(id, cursadaVigente.ciclo)} />
        )}
        {panel === 'final' && <FormFinal m={m} materiaId={id} onListo={cerrar} />}
        {panel === 'aprobada' && <FormEstado m={m} materiaId={id} inicial="aprobada" onListo={cerrar} />}
        {panel === 'correccion' && <FormCorreccion m={m} materiaId={id} onListo={cerrar} />}
        {panel === 'horario' && horarioDe && datos?.cursadas.find(c => c.id === horarioDe) && (
          <FormHorarios key={horarioDe} materiaId={id} cursada={datos.cursadas.find(c => c.id === horarioDe)!} onListo={cerrar} />
        )}
      </Hoja>
    </div>
  );
}
