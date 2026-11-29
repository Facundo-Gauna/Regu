import { useState } from 'preact/hooks';
import { armarMes, mesInicial, moverMes, type Dia } from '../../vista/mes.ts';
import type { ItemLista } from '../../vista/materias.ts';
import { fechaCorta, plural, rango, relativo } from '../../vista/formato.ts';
import { enlaces } from '../../vista/rutas.ts';
import { Aviso, Boton, FilaMateria, Icono, Seccion, SinConfirmar, Vacio } from '../componentes.tsx';
import { HojaMateria } from '../formularios.tsx';
import type { Modelo } from '../modelo.ts';

const RESULTADO = { aprobado: 'Aprobado', insuficiente: 'Aplazo', ausente: 'Ausente' } as const;

export function Finales({ m }: { m: Modelo }) {
  const [cargando, setCargando] = useState<string | null>(null);
  const regulares = m.items.filter(i => i.resumen.estado.estado === 'regular');
  const puede = regulares.filter(i => i.resumen.rendir.puede);
  const noPuede = regulares.filter(i => !i.resumen.rendir.puede);
  const pendientes = m.items.filter(i => i.resumen.estado.pendienteRegistrarMesa);
  const nombre = (id: string) => m.items.find(i => i.id === id)?.nombre ?? id;
  const periodos = m.cal.cal.periodosExamen.filter(p => p.hasta >= m.hoy).slice(0, 3);
  const abiertas = new Set(m.resumen.calendario.inscripcionesFinalAbiertas.map(p => p.id));

  const turno = (p: (typeof periodos)[number]) => (
    <li key={p.id} class={`tarjeta${abiertas.has(p.id) ? ' tarjeta--destacada' : ''}`}>
      <strong>{p.tipo === 'mesas-moviles' ? 'Mesas móviles' : 'Turno de finales'} · {rango(p.desde, p.hasta)}</strong>
      <span class="fila__detalle">
        {abiertas.has(p.id)
          ? 'Inscripción abierta: hasta 48 h hábiles antes de cada examen'
          : p.inscripcionDesde
            ? `Inscripción desde el ${fechaCorta(p.inscripcionDesde)} (${relativo(p.inscripcionDesde, m.hoy)})`
            : 'Inscripción sin fecha'}
      </span>
      {p.tipo === 'mesas-moviles' && <span class="fila__detalle">Mesas de final que se toman durante el cursado</span>}
    </li>
  );

  const historial = m.datos.materias
    .flatMap(x => x.finales.map(f => ({ ...f, materiaId: x.materiaId })))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <div class="pagina">
      <h1 class="pagina__titulo">Finales</h1>

      <Seccion titulo="Fechas de examen" acciones={<a class="enlace-seccion" href={enlaces.calendario()}>Calendario <Icono nombre="der" tam={14} /></a>}>
        <CalendarioFinales m={m} puede={puede} />
        {periodos.length ? (
          <details class="plegable">
            <summary>Ver los turnos como lista</summary>
            <div class="plegable__cuerpo"><ul class="lista">{periodos.map(turno)}</ul></div>
          </details>
        ) : (
          <p class="seccion__texto">No hay turnos próximos en el calendario. Podés cargarlos desde Calendario.</p>
        )}
      </Seccion>

      <Seccion titulo={`Podés rendir (${puede.length})`}>
        {puede.length === 0 ? (
          <Vacio icono="finales" titulo="Todavía no tenés finales para rendir">
            {regulares.length ? 'Mirá abajo qué te falta en cada una.' : 'Cuando regularices una materia aparece acá.'}
          </Vacio>
        ) : (
          <ul class="lista">
            {puede.map(i => {
              const r = i.resumen.rendir;
              const e = i.resumen.estado;
              return (
                <li key={i.id} class="tarjeta t-regular tarjeta--materia">
                  <div class="fila__principal">
                    <a class="fila__nombre" href={enlaces.materia(i.id)}>{i.nombre}</a>
                    <span class="fila__detalle">{plural(e.aplazos, 'aplazo', 'aplazos')} de 4{e.promocionPractica ? ' · final solo teórico' : ''}</span>
                    {r.excepcion && (
                      <span class="fila__detalle destacado">
                        Sin correlativas hasta el {r.sinCorrelativasHasta ? fechaCorta(r.sinCorrelativasHasta) : '—'}{r.sinCorrelativasHastaEstimado ? ' (estimado)' : ''}
                      </span>
                    )}
                    {i.sinConfirmar.length > 0 && (
                      <SinConfirmar titulo={i.nombre}>
                        <ul class="razones">{i.sinConfirmar.map(t => <li key={t}>{t}</li>)}</ul>
                      </SinConfirmar>
                    )}
                  </div>
                  <Boton chico onClick={() => setCargando(i.id)}>Cargar resultado</Boton>
                </li>
              );
            })}
          </ul>
        )}
      </Seccion>

      {noPuede.length > 0 && (
        <Seccion titulo={`Regulares que todavía no podés rendir (${noPuede.length})`}>
          <ul class="lista">
            {noPuede.map(i => (
              <li key={i.id}>
                <FilaMateria item={i} />
                <p class="fila__detalle fila__aparte">{i.resumen.rendir.razones.at(-1)}</p>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {pendientes.length > 0 && (
        <Seccion titulo="Promociones para pasar al acta">
          <Aviso tipo="info">Inscribite a una mesa de estas materias para que la nota quede en el acta.</Aviso>
          <ul class="lista">{pendientes.map(i => <li key={i.id}><FilaMateria item={i} /></li>)}</ul>
        </Seccion>
      )}

      <Seccion titulo="Historial">
        {historial.length ? (
          <ul class="lista lista--simple">
            {historial.map((f, i) => (
              <li key={`${f.materiaId}-${f.fecha}-${i}`} class="fila-simple">
                <div>
                  <a href={enlaces.materia(f.materiaId)}><strong>{nombre(f.materiaId)}</strong></a>
                  <span class="fila__detalle">{fechaCorta(f.fecha)} · {RESULTADO[f.resultado]}{f.nota != null ? ` · ${f.nota}` : ''}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p class="seccion__texto">Todavía no cargaste finales.</p>
        )}
      </Seccion>

      <HojaMateria m={m} materiaId={cargando} accion="final" onCerrar={() => setCargando(null)} />
    </div>
  );
}

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const NOMBRE_MARCA = { examen: 'Turno de finales', 'mesas-moviles': 'Mesas móviles', inscripcion: 'Inscripción', feriado: 'Feriado' } as const;

/** Los turnos en un mes, como el calendario de la facultad. Tocar un día muestra qué pasa y qué podés rendir. */
function CalendarioFinales({ m, puede }: { m: Modelo; puede: ItemLista[] }) {
  const [clave, setClave] = useState(() => mesInicial(m.cal, m.hoy));
  const [elegido, setElegido] = useState<Dia | null>(null);
  const mes = armarMes(m.cal, clave, m.hoy);
  const mover = (n: number) => { setClave(moverMes(clave, n)); setElegido(null); };
  const etiqueta = (d: Dia) => [`${d.numero}`, ...d.marcas.map(x => NOMBRE_MARCA[x]), d.hoy ? 'hoy' : ''].filter(Boolean).join(', ');

  return (
    <div class="tarjeta mes">
      <div class="mes__cab">
        <button type="button" class="boton boton--icono" aria-label="Mes anterior" onClick={() => mover(-1)}><Icono nombre="izq" /></button>
        <strong class="mes__titulo">{mes.titulo}</strong>
        <button type="button" class="boton boton--icono" aria-label="Mes siguiente" onClick={() => mover(1)}><Icono nombre="der" /></button>
      </div>
      <div class="mes__grilla" role="grid" aria-label={mes.titulo}>
        {DIAS_SEMANA.map((d, i) => <span key={i} class="mes__semana" aria-hidden="true">{d}</span>)}
        {mes.semanas.flat().map(d => (
          <button
            key={d.fecha}
            type="button"
            class={['mes__dia', d.delMes ? '' : 'mes__dia--fuera', d.hoy ? 'mes__dia--hoy' : '', ...d.marcas.map(x => `mes__dia--${x}`), elegido?.fecha === d.fecha ? 'mes__dia--elegido' : ''].filter(Boolean).join(' ')}
            aria-label={etiqueta(d)}
            aria-pressed={elegido?.fecha === d.fecha}
            onClick={() => setElegido(elegido?.fecha === d.fecha ? null : d)}
          >
            {d.numero}
          </button>
        ))}
      </div>
      <div class="mes__leyenda" aria-hidden="true">
        <span><i class="mes__punto mes__dia--examen" /> Examen</span>
        <span><i class="mes__punto mes__dia--inscripcion" /> Inscripción</span>
        <span><i class="mes__punto mes__dia--mesas-moviles" /> Mesas móviles</span>
        <span><i class="mes__punto mes__dia--feriado" /> Feriado</span>
      </div>
      {elegido && (
        <div class="mes__detalle" aria-live="polite">
          <strong>{fechaCorta(elegido.fecha)}</strong>
          {elegido.feriado && <span class="fila__detalle">Feriado: {elegido.feriado}</span>}
          {elegido.eventos.map(e => (
            <span key={e.clave} class="fila__detalle">{e.titulo}: {rango(e.desde, e.hasta)}{e.detalle ? ` · ${e.detalle}` : ''}</span>
          ))}
          {elegido.marcas.some(x => x === 'examen' || x === 'mesas-moviles') && (
            <span class="fila__detalle">{puede.length ? `Podés rendir: ${puede.map(i => i.nombre).join(', ')}.` : 'Todavía no tenés materias para rendir.'} Las mesas de cada materia se ven en autogestión.</span>
          )}
          {!elegido.eventos.length && !elegido.feriado && <span class="fila__detalle">Sin exámenes ni inscripciones.</span>}
        </div>
      )}
    </div>
  );
}
