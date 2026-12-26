import { useMemo } from 'preact/hooks';
import { fechaLocal } from '../../datos/hoy.ts';
import { estadoEnCurso, fraseCarrera, modeloInicio, type MateriaEnCurso } from '../../vista/inicio.ts';
import { seguimientoCursada, type NivelNota } from '../../vista/seguimiento.ts';
import { originalDe, textoNoCuenta, textoValor, tonoValor } from '../../vista/opciones.ts';
import { resumenCursada } from '../../vista/resumen-cursada.ts';
import { diasEntre, fechaLarga, fechaLista, rangoLista, relativo } from '../../vista/formato.ts';
import { enlaces } from '../../vista/rutas.ts';
import { Anillo, Aviso, Boton, FilaMateria, Icono, Seccion } from '../componentes.tsx';
import { AccesosRapidos } from './Cargar.tsx';
import { FormComoTeFue } from '../formularios.tsx';
import type { Modelo } from '../modelo.ts';
import { reglaDe } from '../seguimiento-cursada.tsx';
import { guardarPrefs, useStore } from '../store.ts';
import { useInstalacion } from '../instalacion.ts';
import { MensajeDelDia } from '../mensajes.tsx';
import { AvisoSuperposicion } from '../horarios.tsx';
import { LoQueViene, PreguntasNota } from '../evaluaciones.tsx';

const DIAS_RECORDATORIO_BACKUP = 14;

export function Inicio({ m }: { m: Modelo }) {
  const s = useStore();
  const v = useMemo(() => modeloInicio(m.resumen, m.datos, m.plan, m.cal, m.hoy, s.prefs.notasCalladas), [m, s.prefs.notasCalladas]);
  const instalacion = useInstalacion();

  // El recordatorio usa la fecha real, no la simulada: un backup viejo es viejo aunque se simule otro día.
  const diasSinBackup = s.prefs.ultimoBackup ? diasEntre(fechaLocal(new Date(s.prefs.ultimoBackup)), s.hoyReal) : null;
  const recordarBackup = s.modo === 'normal' && !v.vacio && (diasSinBackup === null || diasSinBackup >= (s.prefs.recordatorioBackupDias ?? DIAS_RECORDATORIO_BACKUP));

  const proxima = v.proxima && v.proxima.tipo !== 'cargar-notas' ? v.proxima : null;

  return (
    <div class="pagina">
      <p class="inicio__fecha">{fechaLarga(m.hoy)}</p>

      <MensajeDelDia m={m} yaEnPantalla={proxima?.tipo === 'finales-abierta' ? ['insc-final'] : proxima?.tipo === 'cursado-abierta' ? ['insc-cursado'] : undefined} />

      {v.vacio && (
        <Aviso tipo="info" titulo="Empecemos por lo que ya hiciste" accion={<a class="boton boton--primario boton--chico" href={enlaces.plan()}>Ir al plan</a>}>
          Tocá cada materia en el plan y marcá cómo estás.
        </Aviso>
      )}

      {proxima && (
        <section class="proxima" aria-label="Lo próximo">
          <h1 class="proxima__titulo">{proxima.frase.antes}<em>{proxima.frase.cifra}</em>{proxima.frase.despues}</h1>
          <p class="proxima__texto">{proxima.texto}</p>
          <a class="boton boton--primario" href={proxima.destino === 'finales' ? enlaces.finales() : proxima.destino === 'cargar' ? enlaces.cargar() : proxima.destino === 'progreso' ? enlaces.progreso() : enlaces.materias(proxima.destino)}>{proxima.boton}</a>
        </section>
      )}

      <Seccion titulo="Tu cursada" acciones={v.enCurso.length > 0 ? <a class="enlace-seccion" href={enlaces.cargar()}>Cargar nota <Icono nombre="der" tam={14} /></a> : undefined}>
        <PreguntasNota m={m} preguntas={v.preguntas} />
        <LoQueViene m={m} proximas={v.proximas} />
        {v.enCurso.length > 0 ? (
          <ul class="lista lista--simple cursada-lista">{v.enCurso.map(c => <TarjetaCursada key={c.id} m={m} c={c} />)}</ul>
        ) : (
          !v.vacio && <p class="seccion__texto">No estás cursando nada. Marcá una materia como «Cursando» desde el <a href={enlaces.plan()}>plan</a>.</p>
        )}
      </Seccion>

      <AvisoSuperposicion lista={v.superposiciones} />

      <AccesosRapidos m={m} ocultarVacio />

      <Seccion titulo="Para rendir" acciones={<a class="enlace-seccion" href={enlaces.finales()}>Finales <Icono nombre="der" tam={14} /></a>}>
        {v.turnos.length > 0 ? (
          <ul class="turnos-mini">
            {v.turnos.map(t => (
              <li key={t.periodo.id} class={t.abierta ? 'turnos-mini__abierto' : undefined}>
                <strong>{t.periodo.tipo === 'mesas-moviles' ? 'Mesas móviles' : 'Turno'} {rangoLista(t.periodo.desde, t.periodo.hasta, m.hoy)}</strong>
                <span class="fila__detalle">
                  {t.abierta ? `Inscripción abierta hasta el ${fechaLista(t.cierre!, m.hoy)}` : t.periodo.inscripcionDesde ? `Inscripción ${relativo(t.periodo.inscripcionDesde, m.hoy)}` : 'Inscripción sin fecha'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p class="seccion__texto">No hay turnos cargados en el calendario.</p>
        )}
        {v.rendir.length > 0 ? (
          <>
            <ul class="lista">{v.rendir.slice(0, 4).map(i => <li key={i.id}><FilaMateria item={i} /></li>)}</ul>
            {v.rendir.length > 4 && <a class="enlace-seccion" href={enlaces.finales()}>y {v.rendir.length - 4} más</a>}
          </>
        ) : (
          !v.vacio && <p class="seccion__texto">Todavía no tenés materias para rendir.</p>
        )}
        {v.pendientesMesa.length > 0 && (
          <Aviso tipo="info" titulo="Promociones para pasar al acta">
            Inscribite a una mesa: {v.pendientesMesa.map(i => i.nombre).join(', ')}.
          </Aviso>
        )}
      </Seccion>

      {v.proximo && v.paraCursar.length > 0 && (
        <Seccion titulo={`Para cursar en el ${v.proximo.cuatrimestre} ${v.proximo.ciclo}`} acciones={<a class="enlace-seccion" href={enlaces.materias('habilitadas')}>{v.paraCursar.length} habilitadas <Icono nombre="der" tam={14} /></a>}>
          <p class="seccion__texto">
            {v.proximo.ventana
              ? `Inscripción${v.proximo.ventana.estimada ? ' (estimada)' : ''}: ${rangoLista(v.proximo.ventana.desde, v.proximo.ventana.hasta, m.hoy)}.`
              : 'Todavía no hay fechas de inscripción.'}
          </p>
        </Seccion>
      )}

      {v.riesgos.length > 0 && (
        <Seccion titulo="Atención">
          <ul class="lista">
            {v.riesgos.map(r => (
              <li key={`${r.id}-${r.texto}`}>
                <a class={`fila ${r.gravedad === 'urgente' ? 't-recursar' : 't-cursando'}`} href={enlaces.materia(r.id)}>
                  <span class="fila__principal">
                    <span class="fila__nombre">{r.nombre}</span>
                    <span class="fila__detalle">{r.texto}</span>
                  </span>
                  <Icono nombre="alerta" />
                </a>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {!v.regular.regular && (
        <div class="tarjeta tarjeta--alerta">
          <strong>Sos estudiante no regular</strong>
          <span class="fila__detalle">{v.regular.razon} Aprobadas en el ciclo {v.ciclo}: {v.regular.aprobadasCicloActual} de {v.regular.meta}.</span>
        </div>
      )}

      {instalacion?.movil && s.modo === 'normal' && !v.vacio && !s.prefs.instalacionDescartada && (
        <Aviso
          tipo="info"
          titulo="Usá Regu como app"
          accion={<div class="botonera">
            {instalacion.guia.tipo === 'boton' && <Boton chico variante="primario" onClick={instalacion.instalar}>Instalar</Boton>}
            <Boton chico variante="texto" onClick={() => guardarPrefs({ instalacionDescartada: true })}>No, gracias</Boton>
          </div>}
        >
          Queda en tu pantalla de inicio y funciona sin conexión. {instalacion.guia.tipo === 'pasos' && instalacion.guia.pasos}
        </Aviso>
      )}

      {recordarBackup && (
        <Aviso tipo="alerta" titulo="Hacé un backup" accion={<a class="boton boton--chico" href={enlaces.ajustes()}>Ajustes</a>}>
          {diasSinBackup === null ? 'Todavía no exportaste tus datos.' : `Hace ${diasSinBackup} días que no exportás tus datos.`}
        </Aviso>
      )}

      <a class="tarjeta carrera-mini" href={enlaces.progreso()}>
        <Anillo valor={v.cantidades.aprobadas} max={v.cantidades.total} etiqueta={`${v.cantidades.aprobadas} de ${v.cantidades.total} materias aprobadas`} />
        <span class="carrera-mini__texto">
          <strong class="carrera-mini__titulo">{fraseCarrera(v.cantidades.aprobadas, v.cantidades.total)}</strong>
          <span class="fila__detalle">{v.cantidades.aprobadas} de {v.cantidades.total} aprobadas · {v.cantidades.regulares} regulares</span>
          <span class="enlace-seccion">Progreso <Icono nombre="der" tam={14} /></span>
        </span>
      </a>
    </div>
  );
}

const TONO_NIVEL: Record<NivelNota, string> = { promocion: 'aprobada', regular: 'regular', debajo: 'recursar', pendiente: 'bloqueada' };

/** Una materia en curso: sus notas a la vista y, si terminó, «¿cómo te fue?». */
function TarjetaCursada({ m, c }: { m: Modelo; c: MateriaEnCurso }) {
  const regla = reglaDe(c.id, c.cursada.ciclo);
  const s = seguimientoCursada(c.cursada, regla, c.id);
  const cerrar = c.porCerrar && !c.porCerrar.enEspera;
  const estado = estadoEnCurso(c, regla);
  const { conteo } = resumenCursada(c.cursada, regla, c.id);
  const evaluaciones = c.cursada.evaluaciones ?? [];
  return (
    <li class="cursada-inicio">
      <div class="cursada-inicio__cab">
        <a class="fila__nombre" href={enlaces.materia(c.id)}>{c.nombre}</a>
        {!cerrar && <a class="boton boton--chico" href={enlaces.cargar(c.id)} aria-label={`Cargar nota de ${c.nombre}`}><Icono nombre="agregar" tam={16} /> Nota</a>}
      </div>
      <div class="cursada-inicio__cuerpo">
        {s.filas.length > 0 && (
          <ul class="notas-mini" aria-label="Notas">
            {s.filas.filter(f => f.vigente).slice(0, 8).map(f => {
              const e = f.evaluacion;
              const original = originalDe(e, evaluaciones);
              const noCuenta = textoNoCuenta(conteo.get(e.id), e);
              return (
                <li key={e.id} class={`t-${tonoValor(original, e) ?? (noCuenta ? 'bloqueada' : TONO_NIVEL[f.nivel])}`}>
                  <span>{e.nombre}{noCuenta && <small>no cuenta</small>}</span>
                  <strong class={e.conceptual ? 'notas-mini__texto' : undefined}>{textoValor(e)}</strong>
                </li>
              );
            })}
          </ul>
        )}
        {/* Si terminó, la pregunta de abajo ya lo dice: la insignia sobraría */}
        {!c.porCerrar && <span class={`insignia insignia--chica t-${estado.tono}`}><Icono nombre={estado.icono} tam={14} /><span>{estado.etiqueta}</span></span>}
      </div>
      {c.resumen && <span class="fila__detalle">{c.resumen}</span>}
      {cerrar && (
        <div class="cursada-inicio__cierre">
          <strong>Terminó la cursada. ¿Cómo te fue?</strong>
          <FormComoTeFue m={m} materiaId={c.id} onListo={() => {}} />
        </div>
      )}
      {c.porCerrar?.enEspera && (
        <details class="ayuda-chica">
          <summary>Esperando el resultado · ya sé cómo me fue</summary>
          <FormComoTeFue m={m} materiaId={c.id} onListo={() => {}} />
        </details>
      )}
    </li>
  );
}
