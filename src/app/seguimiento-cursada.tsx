import type { Cursada, Evaluacion, Fecha } from '../motor/index.ts';
import type { ReglaCursada } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';
import { fechaLista } from '../vista/formato.ts';
import { formatearNota, type EstadoCondicion, type NivelNota, type ReglaEnCursada, type ResultadoNivel } from '../vista/seguimiento.ts';
import { notasNecesarias, resumenCursada, textoNecesarias } from '../vista/resumen-cursada.ts';
import { porcentajeDeParte } from '../vista/estructura.ts';
import { marcas, reemplazaA, textoNoCuenta, textoSinTotal, textoValor, tonoValor } from '../vista/opciones.ts';
import type { InicioEditor } from './editor-notas.tsx';
import { Boton, Icono, Seccion, SinConfirmar } from './componentes.tsx';
import { BotonBorrar } from './boton-borrar.tsx';
import { reglaDePlan } from '../datos/planes.ts';
import { registro } from './registro-planes.ts';
import { obtenerEstado } from './store.ts';
import { Medidor } from './medidor.tsx';
import { Referencias } from './referencias.tsx';
import { VistaEstructura } from './estructura.tsx';
import { actualizarConDeshacer } from './store.ts';
import { guardarEvaluacion, idNuevo } from './formulario-evaluacion.tsx';

const TONO_NIVEL: Record<NivelNota, string> = { promocion: 'aprobada', regular: 'regular', debajo: 'recursar', pendiente: 'bloqueada' };
/** La regla de la cátedra para esa materia y ciclo, si la tenemos transcripta. */
export const reglaDe = (materiaId: string, ciclo: number): ReglaCursada | undefined => {
  return reglaDePlan(registro, obtenerEstado().datos?.perfil.planId, materiaId, ciclo);
};

const TEXTO_TIPO = { parcial: 'Parcial', tp: 'Trabajo práctico', recuperatorio: 'Recuperatorio', otra: 'Otra' } as const;

const TONO_CONDICION: Record<EstadoCondicion, string> = { cumple: 'aprobada', 'no-cumple': 'recursar', pendiente: 'cursando' };
const TEXTO_CONDICION: Record<EstadoCondicion, string> = { cumple: 'Por tus notas, cumplís', 'no-cumple': 'Por tus notas, no alcanza', pendiente: 'Todavía no se puede saber' };

function Condicion({ titulo, r }: { titulo: string; r: ResultadoNivel }) {
  return (
    <div class="condicion">
      <strong>{titulo}</strong>
      <span class={`etiqueta t-${TONO_CONDICION[r.estado]}`}>{TEXTO_CONDICION[r.estado]}</span>
      <ul class="razones">{r.detalles.map(t => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

/**
 * La regla de la cátedra para esta cursada, transcripta de su planificación, y qué te falta según tus notas.
 * Habla solo de notas: la asistencia y lo demás se listan aparte porque la app no lo sabe. No promete resultados.
 * Por puntos o por partes, el veredicto se ve arriba, en la estructura de la cátedra; sin ella, se ofrece usarla.
 */
function ReglaCatedra({ regla, cursada, rc, onUsar }: { regla: ReglaCursada; cursada: Cursada; rc: ReglaEnCursada; onUsar: () => void }) {
  const aConfirmar = regla.verificar.length > 0;
  return (
    <div class="tarjeta regla">
      <div class="regla__cab">
        <strong>Regla de tu cátedra · planificación {regla.ciclo}</strong>
        {aConfirmar && (
          <SinConfirmar titulo="Dudas sobre esta regla" materiaId={regla.materiaId} dato="notas">
            <p class="seccion__texto">La transcribimos de la planificación, pero nadie de la cátedra la confirmó:</p>
            <ul class="razones">{regla.verificar.map(t => <li key={t}>{t}</li>)}</ul>
          </SinConfirmar>
        )}
      </div>
      <p class="seccion__texto">{regla.resumen}</p>
      {rc.modo === 'calcula' && !cursada.estructura && (
        <>
          {rc.promocion && <Condicion titulo="Para promocionar" r={rc.promocion} />}
          {rc.regular && <Condicion titulo="Para regularizar" r={rc.regular} />}
        </>
      )}
      {rc.puntos && <p class="fila__detalle">{rc.puntos}</p>}
      {rc.modo === 'ofrecer' && (
        <div class="botonera">
          <Boton variante="primario" onClick={onUsar}>Usar la estructura de la cátedra</Boton>
          {cursada.estructura && <span class="fila__detalle">Reemplaza tus partes; las notas quedan.</span>}
        </div>
      )}
      {rc.modo === 'texto' && <p class="fila__detalle">Esta regla no se puede calcular con tus notas; va como la escribió la cátedra.</p>}
      {rc.dependeDeVos.length > 0 && (
        <div>
          <strong class="fila__detalle">Esto depende de vos</strong>
          <ul class="razones">{rc.dependeDeVos.map(t => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <details class="plegable">
        <summary>Recuperatorios y fuente</summary>
        <div class="plegable__cuerpo">
          <h3>Recuperatorios</h3>
          <p class="seccion__texto">{regla.recuperatorios}</p>
          <h3>Fuente</h3>
          <p class="fila__detalle">{regla.fuente.archivo} · {regla.fuente.seccion}</p>
          <blockquote class="cita">{regla.fuente.cita}</blockquote>
        </div>
      </details>
    </div>
  );
}

/**
 * Cómo viene la cursada: las notas que fue cargando, con el promedio y la mínima. Es un resumen de lo cargado:
 * no afirma que vaya a promocionar ni a regularizar, porque eso lo define la planificación de cada cátedra.
 */
export function SeguimientoCursada({ hoy, cursada, regla, materiaId, abrirNota, editarNota, ponerNota, personalizar }: { hoy: Fecha; cursada: Cursada; regla?: ReglaCursada; materiaId: string; abrirNota: () => void; editarNota: (e: Evaluacion) => void; ponerNota: (e: Evaluacion) => void; personalizar: (inicio: InicioEditor) => void }) {
  const { s, rc, calculo, veredicto, conteo } = resumenCursada(cursada, regla, materiaId);
  const necesarias = notasNecesarias(cursada, regla, materiaId);
  const hay = s.filas.length > 0;
  const { promocion, regular } = s.umbrales;
  /** En una parte que usa porcentajes, asignar pasa por el formulario: sin el suyo no se guarda. */
  const asignar = (e: Evaluacion, parte: string) => {
    const suelta: Evaluacion = { ...e, parte };
    delete suelta.peso;
    if (porcentajeDeParte(cursada.evaluaciones ?? [], parte, e.id).pide) editarNota(suelta);
    else guardarEvaluacion(materiaId, cursada.id, suelta, e);
  };
  const nivelTexto: Record<NivelNota, string> = { promocion: `${formatearNota(promocion)} o más`, regular: `${formatearNota(regular)} o más`, debajo: `menos de ${formatearNota(regular)}`, pendiente: 'sin nota' };

  // Visible en la fila (antes era un `title`, que no se ve en el celular)
  const nombreNivel: Record<NivelNota, string> = { promocion: 'nivel de promoción', regular: 'nivel de regularidad', debajo: 'debajo de la regularidad', pendiente: '' };

  return (
    <Seccion titulo="Cómo viene la cursada" acciones={<Boton chico onClick={abrirNota}><Icono nombre="agregar" tam={16} /> Cargar nota</Boton>}>
      {!cursada.estructura && !s.criterio && rc?.modo !== 'ofrecer' && (
        <div class="tarjeta definir">
          <strong>¿Cómo se califica esta materia?</strong>
          <Boton variante="primario" onClick={() => personalizar('partidas')}>Elegir un sistema de notas</Boton>
        </div>
      )}
      {calculo ? (
        <VistaEstructura
          calculo={calculo}
          necesarias={necesarias}
          umbrales={s.umbrales}
          onNota={ponerNota}
          onEditar={editarNota}
          onAsignar={asignar}
        />
      ) : !hay ? (
        <p class="seccion__texto">Cargá tus parciales y trabajos prácticos y acá ves cómo vas.</p>
      ) : (
        <>
          <ul class="notas">
            {s.filas.map(f => {
              const e = f.evaluacion;
              // El mínimo y el «opcional» de un recuperatorio son los de la que reemplaza
              const otra = reemplazaA(e, cursada.evaluaciones ?? []);
              const original = (otra && s.filas.find(x => x.evaluacion.id === otra)?.evaluacion) || e;
              const aparte = [...marcas(e), textoNoCuenta(conteo.get(e.id), e)].filter(Boolean).join(' · ');
              return (
                <li key={e.id} class={`nota t-${tonoValor(original, e) ?? TONO_NIVEL[f.nivel]}${f.vigente ? '' : ' nota--reemplazada'}`}>
                  <div class="nota__texto">
                    <strong>{e.nombre}</strong>
                    <span class="fila__detalle">
                      {TEXTO_TIPO[e.tipo]}{e.fecha ? ` · ${fechaLista(e.fecha, hoy)}` : ''}
                      {f.reemplazadaPor ? ` · reemplazada por «${f.reemplazadaPor.nombre}»` : ''}
                      {!f.reemplazadaPor && e.tipo === 'recuperatorio' && e.reemplazaA ? ' · reemplaza otra nota' : ''}
                      {f.vigente && f.nivel !== 'pendiente' ? ` · ${nombreNivel[f.nivel]} (${nivelTexto[f.nivel]})` : ''}
                    </span>
                    {aparte && <span class="fila__detalle">{aparte}</span>}
                    {necesarias.has(e.id) && <span class="fila__detalle">{textoNecesarias(necesarias.get(e.id))}</span>}
                  </div>
                  <span class={`nota__valor${e.conceptual ? ' nota__valor--texto' : ''}`}>
                    {textoValor(e)}
                    {/* Un resultado ya se lee solo; el nivel de una nota, no */}
                    {(!f.vigente || !e.resultado) && <span class="oculto"> ({!f.vigente ? 'reemplazada' : e.conceptual ? 'sin cargar' : nivelTexto[f.nivel]})</span>}
                  </span>
                  <Boton chico variante="texto" aria-label={`Editar ${e.nombre}`} onClick={() => editarNota(e)}><Icono nombre="editar" tam={16} /></Boton>
                  <BotonBorrar etiqueta={`Borrar ${e.nombre}`} onBorrar={() => actualizarConDeshacer(`Borraste «${e.nombre}»`, d => A.quitarEvaluacion(d, materiaId, cursada.id, e.id))} />
                </li>
              );
            })}
          </ul>
          <div class="marcador">
            {s.promedio !== null ? (
              <>
                <strong class="marcador__titulo">
                  Promedio <span class="marcador__nota">{formatearNota(s.promedio)}</span> <small>mínima {formatearNota(s.minima!.nota)} ({s.minima!.nombre})</small>
                </strong>
                <Medidor valor={s.promedio} marcas={[regular, promocion]} tono={TONO_NIVEL[s.promedio >= promocion ? 'promocion' : s.promedio >= regular ? 'regular' : 'debajo']} />
              </>
            ) : (
              <strong>{textoSinTotal(cursada.evaluaciones ?? [])}</strong>
            )}
            {s.conNota > 0 && (
              <span class="marcador__detalle">
                {s.enPromocion} de {s.conNota} en {formatearNota(promocion)} o más
                {s.debajo.length > 0 ? ` · por debajo de ${formatearNota(regular)}: ${s.debajo.map(e => `${e.nombre} (${formatearNota(e.nota!)})`).join(', ')}` : ''}
              </span>
            )}
            {s.pendientes.length > 0 && <span class="marcador__detalle">{s.pendientes.some(e => e.conceptual) ? 'Sin cargar todavía' : 'Sin nota todavía'}: {s.pendientes.map(e => e.nombre).join(', ')}</span>}
          </div>
        </>
      )}
      {/* Sin criterio propio también se ve lo que ya no alcanza; con la regla de la cátedra, va en su tarjeta */}
      {!cursada.estructura && veredicto && (cursada.criterio || rc?.modo !== 'calcula') && (
        <div class="tarjeta regla veredicto-propio">
          {veredicto.promocion && <Condicion titulo="Para promocionar" r={veredicto.promocion} />}
          {veredicto.regular && <Condicion titulo="Para regularizar" r={veredicto.regular} />}
        </div>
      )}
      <Boton class="boton--organizar" onClick={() => personalizar('evaluaciones')}>
        <Icono nombre="editar" tam={16} /> Personalizar mis notas
      </Boton>
      {regla && rc && <ReglaCatedra regla={regla} cursada={cursada} rc={rc} onUsar={() => actualizarConDeshacer('Usaste la estructura de la cátedra', d => A.usarEstructuraDeRegla(d, materiaId, cursada.id, regla, idNuevo))} />}
      <Referencias cursada={cursada} s={s} materiaId={materiaId} onAjustar={() => personalizar('criterio')} />
    </Seccion>
  );
}
