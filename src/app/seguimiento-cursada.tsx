import type { Cursada, Evaluacion, Fecha } from '../motor/index.ts';
import type { ReglaCursada } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';
import { fechaLista } from '../vista/formato.ts';
import { formatearNota, reglaEnCursada, seguimientoCursada, veredictoCriterio, type EstadoCondicion, type NivelNota, type ReglaEnCursada, type ResultadoNivel } from '../vista/seguimiento.ts';
import { Boton, Icono, Seccion, SinConfirmar } from './componentes.tsx';
import { BotonBorrar } from './boton-borrar.tsx';
import { reglaDePlan } from '../datos/planes.ts';
import { registro } from './registro-planes.ts';
import { obtenerEstado } from './store.ts';
import { Medidor } from './medidor.tsx';
import { Referencias } from './referencias.tsx';
import { VistaEstructura } from './estructura.tsx';
import { calcular } from '../vista/estructura.ts';
import { actualizar } from './store.ts';
import { idNuevo } from './formulario-evaluacion.tsx';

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
export function SeguimientoCursada({ hoy, cursada, regla, materiaId, abrirNota, editarNota, ponerNota, abrirUmbrales, abrirEstructura, abrirSistema }: { hoy: Fecha; cursada: Cursada; regla?: ReglaCursada; materiaId: string; abrirNota: () => void; editarNota: (e: Evaluacion) => void; ponerNota: (e: Evaluacion) => void; abrirUmbrales: () => void; abrirEstructura: () => void; abrirSistema: () => void }) {
  const s = seguimientoCursada(cursada, regla);
  const hay = s.filas.length > 0;
  const { promocion, regular } = s.umbrales;
  const rc = regla ? reglaEnCursada(cursada, regla) : null;
  const calculo = cursada.estructura ? calcular(cursada, s.umbrales, cursada.criterio) : null;
  // Con la estructura de la cátedra, el veredicto de arriba es el de la regla: no se muestran dos distintos
  const conRegla = calculo && rc?.modo === 'calcula' && rc.promocion && rc.regular ? { ...calculo, promocion: rc.promocion, regular: rc.regular } : calculo;
  const nivelTexto: Record<NivelNota, string> = { promocion: `${formatearNota(promocion)} o más`, regular: `${formatearNota(regular)} o más`, debajo: `menos de ${formatearNota(regular)}`, pendiente: 'sin nota' };

  // Visible en la fila (antes era un `title`, que no se ve en el celular)
  const nombreNivel: Record<NivelNota, string> = { promocion: 'nivel de promoción', regular: 'nivel de regularidad', debajo: 'debajo de la regularidad', pendiente: '' };

  return (
    <Seccion titulo="Cómo viene la cursada" acciones={<Boton chico onClick={abrirNota}><Icono nombre="agregar" tam={16} /> Cargar nota</Boton>}>
      {!cursada.estructura && !s.criterio && rc?.modo !== 'ofrecer' && (
        <div class="tarjeta definir">
          <strong>¿Cómo se califica esta materia?</strong>
          <Boton variante="primario" onClick={abrirSistema}>Elegir un sistema de notas</Boton>
        </div>
      )}
      {conRegla ? (
        <VistaEstructura
          calculo={conRegla}
          umbrales={s.umbrales}
          onNota={ponerNota}
          onEditar={editarNota}
          onAsignar={(e, parte) => actualizar(d => A.guardarEvaluacion(d, materiaId, cursada.id, { ...e, parte }))}
        />
      ) : !hay ? (
        <p class="seccion__texto">Cargá tus parciales y trabajos prácticos y acá ves cómo vas.</p>
      ) : (
        <>
          <ul class="notas">
            {s.filas.map(f => {
              const e = f.evaluacion;
              return (
                <li key={e.id} class={`nota t-${TONO_NIVEL[f.nivel]}${f.vigente ? '' : ' nota--reemplazada'}`}>
                  <div class="nota__texto">
                    <strong>{e.nombre}</strong>
                    <span class="fila__detalle">
                      {TEXTO_TIPO[e.tipo]}{e.fecha ? ` · ${fechaLista(e.fecha, hoy)}` : ''}
                      {f.reemplazadaPor ? ` · reemplazada por «${f.reemplazadaPor.nombre}»` : ''}
                      {!f.reemplazadaPor && e.tipo === 'recuperatorio' && e.reemplazaA ? ' · reemplaza otra nota' : ''}
                      {f.vigente && f.nivel !== 'pendiente' ? ` · ${nombreNivel[f.nivel]} (${nivelTexto[f.nivel]})` : ''}
                    </span>
                  </div>
                  <span class="nota__valor">
                    {e.nota !== null ? formatearNota(e.nota) : '–'}
                    <span class="oculto"> ({f.vigente ? nivelTexto[f.nivel] : 'reemplazada'})</span>
                  </span>
                  <Boton chico variante="texto" aria-label={`Editar ${e.nombre}`} onClick={() => editarNota(e)}><Icono nombre="editar" tam={16} /></Boton>
                  <BotonBorrar etiqueta={`Borrar ${e.nombre}`} onBorrar={() => actualizar(d => A.quitarEvaluacion(d, materiaId, cursada.id, e.id))} />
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
              <strong>Todavía no hay notas cargadas</strong>
            )}
            {s.conNota > 0 && (
              <span class="marcador__detalle">
                {s.enPromocion} de {s.conNota} en {formatearNota(promocion)} o más
                {s.debajo.length > 0 ? ` · por debajo de ${formatearNota(regular)}: ${s.debajo.map(e => `${e.nombre} (${formatearNota(e.nota!)})`).join(', ')}` : ''}
              </span>
            )}
            {s.pendientes.length > 0 && <span class="marcador__detalle">Sin nota todavía: {s.pendientes.map(e => e.nombre).join(', ')}</span>}
          </div>
        </>
      )}
      {!cursada.estructura && cursada.criterio && (
        <div class="tarjeta regla veredicto-propio">
          <Condicion titulo="Para promocionar" r={veredictoCriterio(s, cursada.criterio).promocion} />
          <Condicion titulo="Para regularizar" r={veredictoCriterio(s, cursada.criterio).regular} />
        </div>
      )}
      <div class="botonera">
        <Boton class="boton--organizar" onClick={abrirEstructura}>
          <Icono nombre={cursada.estructura ? 'editar' : 'plan'} tam={16} /> {cursada.estructura ? 'Editar estructura' : 'Organizar mis notas por partes'}
        </Boton>
        <Boton variante="texto" onClick={abrirSistema}>Sistemas de notas</Boton>
      </div>
      {regla && rc && <ReglaCatedra regla={regla} cursada={cursada} rc={rc} onUsar={() => actualizar(d => A.usarEstructuraDeRegla(d, materiaId, cursada.id, regla, idNuevo))} />}
      <Referencias cursada={cursada} s={s} materiaId={materiaId} onAjustar={abrirUmbrales} />
    </Seccion>
  );
}
