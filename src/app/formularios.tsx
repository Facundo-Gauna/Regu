// Formularios de carga: cursada, final, aprobación y corrección manual. Más la hoja de acciones rápidas de una materia.

import { useState } from 'preact/hooks';
import type { Cursada, EstadoForzado, Evaluacion, ParteCursada, TipoEvaluacion } from '../motor/index.ts';
import * as A from '../datos/acciones.ts';
import { cicloAMostrar, fechaDeCierre, periodoSugerido, periodoTerminado } from '../vista/cierres.ts';
import { admitePracticaPromocionada } from '../vista/resultados.ts';
import { armarEstado, AYUDA_ESTADO, cierreDe, OPCIONES_ESTADO, type FormaElegida, type OpcionEstado } from '../vista/eleccion.ts';
import { detalleCorto, presentarMateria } from '../vista/estados.ts';
import { fechaCorta } from '../vista/formato.ts';
import { validarCoherencia, type Incoherencia } from '../vista/coherencia.ts';

import { enlaces } from '../vista/rutas.ts';
import { NOMBRE_PERIODO, periodoFijo } from '../vista/periodo.ts';
import { Aviso, Boton, Campo, Hoja, Icono, Insignia, Segmentado } from './componentes.tsx';
import type { Modelo } from './modelo.ts';
import { actualizar } from './store.ts';

type EventoEntrada = { currentTarget: { value: string } };
const valor = (e: EventoEntrada) => e.currentTarget.value;

function entero(s: string): number | null {
  return /^\d+$/.test(s.trim()) ? Number(s) : null;
}

/** Fechas que no cierran con las correlativas: avisa y deja guardar igual. */
function AvisoCoherencia({ avisos, onGuardarIgual }: { avisos: Incoherencia[]; onGuardarIgual: () => void }) {
  if (!avisos.length) return null;
  return (
    <Aviso tipo="alerta" titulo="Las fechas no cierran con las correlativas">
      <ul class="lista-avisos">
        {avisos.map(a => <li key={a.materiaId + a.texto}><strong>{a.nombre}:</strong> {a.texto}</li>)}
      </ul>
      <p>Revisá el año o la fecha. Si es una equivalencia o un caso especial, podés guardar igual.</p>
      <div><Boton type="button" chico onClick={onGuardarIgual}>Guardar igual</Boton></div>
    </Aviso>
  );
}

// ---------- Los cuatro estados ----------

/** El estado elegido que corresponde a lo que la materia ya tiene. */
export function opcionActual(estado: string | undefined): OpcionEstado {
  return estado === 'aprobada' ? 'aprobada' : estado === 'regular' ? 'regular' : estado === 'recursar' ? 'libre' : 'cursando';
}

/**
 * Cuatro opciones para decir cómo estás con una materia: cursando, regular, libre o aprobada.
 * Pregunta el año, el cuatrimestre solo si el plan no lo fija, y la fecha solo si no se puede deducir.
 */
export function FormEstado({ m, materiaId, inicial, onListo }: { m: Modelo; materiaId: string; inicial?: OpcionEstado; onListo: (o: OpcionEstado) => void }) {
  const item = m.items.find(i => i.id === materiaId);
  const datos = m.datos.materias.find(x => x.materiaId === materiaId);
  const abierta = datos?.cursadas.findLast(c => c.resultado === 'cursando');
  const delPlan = [...m.plan.materias, ...m.plan.electivas].find(x => x.id === materiaId);
  const fijo = periodoFijo(delPlan);
  const sugerido = periodoSugerido(m.cal, item?.resumen.regimen ?? null, m.hoy, m.resumen.ciclo);
  const [opcion, setOpcion] = useState<OpcionEstado>(inicial ?? opcionActual(item?.resumen.estado.estado));
  const [forma, setForma] = useState<FormaElegida>(item?.resumen.estado.forma ?? 'directa');
  const [ciclo, setCiclo] = useState(String(abierta?.ciclo ?? m.resumen.ciclo));
  const [cicloEditado, setCicloEditado] = useState(false);
  const [elegido, setElegido] = useState<Cursada['cuatrimestre']>(fijo ?? item?.resumen.regimen ?? '1C');
  const [fecha, setFecha] = useState('');
  const [cambiarFecha, setCambiarFecha] = useState(false);
  const [nota, setNota] = useState('');
  const [faltaActa, setFaltaActa] = useState(false);
  const [practica, setPractica] = useState(item?.resumen.estado.promocionPractica ?? false);
  const [error, setError] = useState('');
  const [avisos, setAvisos] = useState<Incoherencia[]>([]);

  // Cursando arranca en el período que corresponde; lo demás, en la cursada abierta si hay una
  const usaAbierta = !!abierta && opcion !== 'cursando';
  const cicloTexto = cicloAMostrar({ opcion, hayAbierta: !!abierta, editado: cicloEditado, tipeado: ciclo, sugerido: sugerido.ciclo });
  const cuatri = usaAbierta ? abierta!.cuatrimestre : (fijo ?? elegido);
  const cicloNum = usaAbierta ? abierta!.ciclo : entero(cicloTexto);
  const esFinal = opcion === 'aprobada' && forma === 'final';
  const esEquivalencia = opcion === 'aprobada' && forma === 'equivalencia';
  const pidePeriodo = !usaAbierta && !esFinal && !esEquivalencia;
  const deducido = cicloNum !== null && opcion !== 'cursando' && !esFinal && !esEquivalencia ? cierreDe(m.cal, cicloNum, cuatri, m.hoy) : null;

  const guardar = (e?: Event, igual = false) => {
    e?.preventDefault();
    const r = armarEstado(m.cal, m.hoy, {
      opcion, forma, ciclo: cicloNum, cuatrimestre: cuatri, nota, faltaActa, practica, hayAbierta: usaAbierta,
      ...(esFinal || esEquivalencia ? { fecha: fecha || m.hoy } : cambiarFecha || !deducido ? { fecha } : {}),
    });
    if ('error' in r) return setError(r.error);
    const av = validarCoherencia(m.plan, m.calendario, A.fijarEstado(m.datos, materiaId, r.estado), materiaId);
    if (av.length && !igual) return setAvisos(av);
    actualizar(d => A.fijarEstado(d, materiaId, r.estado));
    onListo(opcion);
  };

  return (
    <form class="formulario" onSubmit={guardar}>
      <Segmentado nombre="estado" etiqueta="¿Cómo estás con esta materia?" valor={opcion} onCambio={v => { setOpcion(v); setError(''); setAvisos([]); }} opciones={OPCIONES_ESTADO} />
      <details class="ayuda-chica">
        <summary>¿Qué significa?</summary>
        <p>{AYUDA_ESTADO[opcion]}</p>
      </details>
      {opcion === 'aprobada' && (
        <Segmentado nombre="forma" etiqueta="¿Cómo la aprobaste?" valor={forma} onCambio={setForma}
          opciones={[{ valor: 'directa', etiqueta: 'Promoción' }, { valor: 'final', etiqueta: 'Final' }, { valor: 'equivalencia', etiqueta: 'Equivalencia' }]} />
      )}
      {usaAbierta && <p class="nota-ayuda">Cursada {NOMBRE_PERIODO[abierta!.cuatrimestre]} {abierta!.ciclo}</p>}
      {pidePeriodo && (
        <div class="campos-fila">
          <Campo etiqueta={opcion === 'cursando' ? 'Año' : '¿Qué año la cursaste?'}>
            <input type="number" inputMode="numeric" value={cicloTexto} onInput={e => { setCiclo(valor(e)); setCicloEditado(true); }} min={1990} max={2200} required />
          </Campo>
          {fijo ? (
            <div class="campo">
              <span class="campo__etiqueta">Se cursa</span>
              <p class="periodo-fijo">{NOMBRE_PERIODO[fijo]}</p>
            </div>
          ) : (
            <Segmentado nombre="cuatri" etiqueta="Período" valor={elegido} onCambio={setElegido}
              opciones={[{ valor: '1C', etiqueta: '1.er cuat.' }, { valor: '2C', etiqueta: '2.º cuat.' }, { valor: 'anual', etiqueta: 'Anual' }]} />
          )}
        </div>
      )}
      {opcion === 'cursando' && !usaAbierta && cicloNum !== null && cicloNum > m.resumen.ciclo && (
        <Aviso tipo="info">Se anota para el {NOMBRE_PERIODO[cuatri] === 'anual' ? 'cursado anual' : NOMBRE_PERIODO[cuatri]} {cicloNum}. Va a figurar como «cursando» cuando empiece.</Aviso>
      )}
      {opcion === 'cursando' && !usaAbierta && cicloNum !== null && periodoTerminado(m.cal, cicloNum, cuatri, m.hoy) && (
        <Aviso tipo="info">Ese período ya terminó. Si ya sabés cómo te fue, elegí Regular, Libre o Aprobada.</Aviso>
      )}
      {opcion === 'regular' && admitePracticaPromocionada(materiaId) && (
        <label class="casilla">
          <input type="checkbox" checked={practica} onChange={e => setPractica(e.currentTarget.checked)} />
          <span>Con la práctica promocionada (el final es solo teórico)</span>
        </label>
      )}
      {(esFinal || esEquivalencia) && (
        <Campo etiqueta={esFinal ? 'Fecha del final' : 'Fecha'}>
          <input type="date" value={fecha || m.hoy} onInput={e => setFecha(valor(e))} max={m.hoy} required />
        </Campo>
      )}
      {opcion !== 'cursando' && !esFinal && !esEquivalencia && (
        deducido && !cambiarFecha ? (
          <p class="nota-ayuda">
            Cierre: {fechaCorta(deducido.fecha)}{deducido.estimada ? ' (estimado)' : ''}{' '}
            <button type="button" class="enlace-boton" onClick={() => { setFecha(deducido.fecha); setCambiarFecha(true); }}>Cambiar</button>
          </p>
        ) : (
          <Campo etiqueta="Fecha de cierre de la cursada">
            <input type="date" value={fecha} onInput={e => setFecha(valor(e))} required />
          </Campo>
        )
      )}
      {opcion === 'aprobada' && (
        <Campo etiqueta={esFinal ? 'Nota' : 'Nota (si la sabés)'}>
          <input type="number" inputMode="numeric" min={6} max={10} value={nota} onInput={e => setNota(valor(e))} required={esFinal} />
        </Campo>
      )}
      {opcion === 'aprobada' && forma === 'directa' && (
        <label class="casilla">
          <input type="checkbox" checked={faltaActa} onChange={e => setFaltaActa(e.currentTarget.checked)} />
          <span>Todavía tengo que pasarla al acta en una mesa</span>
        </label>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <AvisoCoherencia avisos={avisos} onGuardarIgual={() => guardar(undefined, true)} />
      <Boton type="submit" variante="primario">Guardar</Boton>
    </form>
  );
}

// ---------- Fin de la cursada ----------

/** ¿Cómo te fue? Promocioné, regularicé, quedé libre o todavía no sé. La fecha es hoy, con tope en el fin del período. */
export function FormComoTeFue({ m, materiaId, onListo }: { m: Modelo; materiaId: string; onListo: () => void }) {
  const actual = m.datos.materias.find(x => x.materiaId === materiaId)?.cursadas.findLast(c => c.resultado === 'cursando');
  const [promo, setPromo] = useState(false);
  const [nota, setNota] = useState('');
  const [faltaActa, setFaltaActa] = useState(false);
  const [error, setError] = useState('');
  if (!actual) return null;
  const fecha = fechaDeCierre(m.cal, actual.ciclo, actual.cuatrimestre, m.hoy);
  const declarar = (resultado: 'regular' | 'libre') => { actualizar(d => A.declararResultado(d, materiaId, { resultado, fecha })); onListo(); };
  const confirmarPromo = (e: Event) => {
    e.preventDefault();
    const n = nota.trim() === '' ? null : entero(nota);
    if (nota.trim() !== '' && (n === null || n < 6 || n > 10)) return setError('La nota de una promoción va de 6 a 10');
    actualizar(d => A.declararResultado(d, materiaId, { resultado: 'aprobada-directa', fecha, nota: n, registradaEnMesa: !faltaActa }));
    onListo();
  };

  if (promo) {
    return (
      <form class="formulario" onSubmit={confirmarPromo}>
        <Campo etiqueta="Nota (si la sabés)">
          <input type="number" inputMode="numeric" min={6} max={10} value={nota} onInput={e => setNota(valor(e))} autoFocus />
        </Campo>
        <label class="casilla">
          <input type="checkbox" checked={faltaActa} onChange={e => setFaltaActa(e.currentTarget.checked)} />
          <span>Todavía tengo que pasarla al acta en una mesa</span>
        </label>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div class="botonera">
          <Boton type="submit" variante="primario">Confirmar promoción</Boton>
          <Boton variante="texto" onClick={() => setPromo(false)}>Volver</Boton>
        </div>
      </form>
    );
  }
  return (
    <div class="como-te-fue">
      <Boton onClick={() => setPromo(true)}><Icono nombre="check" tam={18} /> Promocioné</Boton>
      <Boton onClick={() => declarar('regular')}>Regularicé</Boton>
      <Boton onClick={() => declarar('libre')}>Quedé libre</Boton>
      {!actual.enEspera && <Boton variante="texto" onClick={() => { actualizar(d => A.marcarEnEspera(d, materiaId, actual.id, m.hoy)); onListo(); }}>Todavía no sé</Boton>}
    </div>
  );
}

// ---------- Notas de la cursada ----------

const TIPOS: { valor: TipoEvaluacion; etiqueta: string }[] = [
  { valor: 'parcial', etiqueta: 'Parcial' },
  { valor: 'tp', etiqueta: 'Trabajo práctico' },
  { valor: 'recuperatorio', etiqueta: 'Recuperatorio' },
  { valor: 'otra', etiqueta: 'Otra' },
];

export function idNuevo(): string {
  return globalThis.crypto?.randomUUID?.() ?? `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Carga o edita una evaluación de la cursada. La nota puede quedar vacía hasta que te la den. */
export function FormEvaluacion({ m, materiaId, cursadaId, existentes, inicial, partes, onListo }: { m: Modelo; materiaId: string; cursadaId: string; existentes: Evaluacion[]; inicial?: Evaluacion; partes?: ParteCursada[]; onListo: () => void }) {
  const [parte, setParte] = useState(inicial?.parte ?? partes?.[0]?.id ?? '');
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoEvaluacion>(inicial?.tipo ?? 'parcial');
  const [nota, setNota] = useState(inicial?.nota != null ? String(inicial.nota) : '');
  const [fecha, setFecha] = useState<string>(inicial?.fecha ?? '');
  const [reemplaza, setReemplaza] = useState(inicial?.reemplazaA ?? '');
  const [error, setError] = useState('');
  const [borrando, setBorrando] = useState(false);
  const candidatas = existentes.filter(e => e.id !== inicial?.id && e.tipo !== 'recuperatorio');

  const guardar = (e: Event) => {
    e.preventDefault();
    if (!nombre.trim()) return setError('Poné un nombre para reconocerla (por ejemplo, «Parcial 1»)');
    let n: number | null = null;
    if (nota.trim() !== '') {
      n = Number(nota.replace(',', '.'));
      if (!Number.isFinite(n) || n < 1 || n > 10) return setError('La nota va de 1 a 10. Si todavía no te la dieron, dejala vacía.');
    }
    const ev: Evaluacion = {
      id: inicial?.id ?? idNuevo(),
      nombre: nombre.trim(),
      tipo,
      nota: n,
      ...(fecha ? { fecha } : {}),
      ...(tipo === 'recuperatorio' && reemplaza ? { reemplazaA: reemplaza } : {}),
      // Con estructura, un recuperatorio que reemplaza usa el lugar de la otra
      ...(partes && parte && !(tipo === 'recuperatorio' && reemplaza) ? { parte } : !partes && inicial?.parte ? { parte: inicial.parte } : {}),
      ...(inicial?.peso !== undefined && parte === inicial.parte ? { peso: inicial.peso } : {}),
    };
    actualizar(d => A.guardarEvaluacion(d, materiaId, cursadaId, ev));
    onListo();
  };

  return (
    <form class="formulario" onSubmit={guardar}>
      <Campo etiqueta="Nombre">
        <input type="text" value={nombre} onInput={e => setNombre(valor(e))} placeholder="Ej.: Parcial 1" list="nombres-evaluacion" required />
        <datalist id="nombres-evaluacion">
          {['Parcial 1', 'Parcial 2', 'TP 1', 'TP 2', 'Recuperatorio'].map(n => <option key={n} value={n} />)}
        </datalist>
      </Campo>
      <Segmentado nombre="tipo-evaluacion" etiqueta="Tipo" valor={tipo} onCambio={setTipo} opciones={TIPOS} />
      {partes && !(tipo === 'recuperatorio' && reemplaza) && (
        <Campo etiqueta="Parte">
          <select value={parte} onChange={e => setParte(e.currentTarget.value)}>
            <option value="">Sin parte (no cuenta)</option>
            {partes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </Campo>
      )}
      <Campo etiqueta="Nota" ayuda="De 1 a 10. Dejala vacía si todavía no te la dieron.">
        <input type="number" inputMode="decimal" min={1} max={10} step="any" value={nota} onInput={e => setNota(valor(e))} />
      </Campo>
      <Campo etiqueta="Fecha (opcional)">
        <input type="date" value={fecha} onInput={e => setFecha(valor(e))} max={m.hoy} />
      </Campo>
      {tipo === 'recuperatorio' && (
        <Campo etiqueta="¿Qué evaluación reemplaza?" ayuda="Reemplaza a la nota elegida. Si tu cátedra calcula distinto, cargala como «Otra».">
          <select value={reemplaza} onChange={e => setReemplaza(e.currentTarget.value)}>
            <option value="">Ninguna: cuenta como una más</option>
            {candidatas.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.nota != null ? ` (${c.nota})` : ''}</option>)}
          </select>
        </Campo>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" variante="primario">{inicial ? 'Guardar cambios' : 'Cargar nota'}</Boton>
      {inicial && partes && (
        <Boton variante="texto" onClick={() => {
          if (!borrando) return setBorrando(true);
          actualizar(d => A.quitarEvaluacion(d, materiaId, cursadaId, inicial.id));
          onListo();
        }}>
          {borrando ? 'Tocá otra vez para borrar' : 'Borrar esta evaluación'}
        </Boton>
      )}
    </form>
  );
}

/** Las notas de referencia para ver cómo viene la cursada. Cada cátedra tiene las suyas: se ajustan según su planificación. */
// ---------- Final ----------

type ResultadoFinal = 'aprobado' | 'insuficiente' | 'ausente';

export function FormFinal({ m, materiaId, onListo }: { m: Modelo; materiaId: string; onListo: () => void }) {
  const info = m.resumen.materias.find(x => x.id === materiaId);
  const [fecha, setFecha] = useState<string>(m.hoy);
  const [resultado, setResultado] = useState<ResultadoFinal>('aprobado');
  const [nota, setNota] = useState('');
  const [soloTeorico, setSoloTeorico] = useState(false);
  const [error, setError] = useState('');
  const [avisos, setAvisos] = useState<Incoherencia[]>([]);

  const guardar = (e?: Event, igual = false) => {
    e?.preventDefault();
    if (!fecha) return setError('Indicá la fecha del examen');
    let notaNum: number | undefined;
    if (resultado !== 'ausente') {
      const n = entero(nota);
      if (n === null) return setError('Indicá la nota');
      if (resultado === 'aprobado' && (n < 6 || n > 10)) return setError('Un final aprobado va de 6 a 10');
      if (resultado === 'insuficiente' && (n < 1 || n > 5)) return setError('Un aplazo va de 1 a 5');
      notaNum = n;
    }
    const intento = { fecha, resultado, ...(notaNum !== undefined ? { nota: notaNum } : {}), ...(soloTeorico ? { soloTeorico: true } : {}) };
    const av = resultado === 'aprobado' ? validarCoherencia(m.plan, m.calendario, A.agregarFinal(m.datos, materiaId, intento), materiaId) : [];
    if (av.length && !igual) return setAvisos(av);
    actualizar(d => A.agregarFinal(d, materiaId, intento));
    onListo();
  };

  return (
    <form class="formulario" onSubmit={guardar}>
      <Campo etiqueta="Fecha del examen">
        <input type="date" value={fecha} onInput={e => setFecha(valor(e))} required />
      </Campo>
      <Segmentado
        nombre="final"
        etiqueta="Resultado"
        valor={resultado}
        onCambio={setResultado}
        opciones={[{ valor: 'aprobado', etiqueta: 'Aprobé' }, { valor: 'insuficiente', etiqueta: 'Me aplazaron' }, { valor: 'ausente', etiqueta: 'No me presenté' }]}
      />
      {resultado !== 'ausente' && (
        <Campo etiqueta="Nota" ayuda={resultado === 'aprobado' ? 'De 6 a 10' : 'De 1 a 5'}>
          <input type="number" inputMode="numeric" min={1} max={10} value={nota} onInput={e => setNota(valor(e))} required />
        </Campo>
      )}
      {resultado === 'ausente' && <p class="nota-ayuda">Un ausente no cuenta como aplazo (Ord. 1549 8.2.6).</p>}
      {info?.estado.promocionPractica && (
        <label class="casilla">
          <input type="checkbox" checked={soloTeorico} onChange={e => setSoloTeorico(e.currentTarget.checked)} />
          <span>Rendí solo la parte teórica</span>
        </label>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <AvisoCoherencia avisos={avisos} onGuardarIgual={() => guardar(undefined, true)} />
      <Boton type="submit" variante="primario">Guardar final</Boton>
    </form>
  );
}

// ---------- Corrección manual ----------

const ESTADOS: { valor: EstadoForzado; etiqueta: string }[] = [
  { valor: 'no-cursada', etiqueta: 'No cursada' },
  { valor: 'cursando', etiqueta: 'Cursando' },
  { valor: 'regular', etiqueta: 'Regular' },
  { valor: 'aprobada', etiqueta: 'Aprobada' },
  { valor: 'recursar', etiqueta: 'Recursar' },
];

export function FormCorreccion({ m, materiaId, onListo }: { m: Modelo; materiaId: string; onListo: () => void }) {
  const actual = m.datos.materias.find(x => x.materiaId === materiaId)?.correccion;
  const [estado, setEstado] = useState<EstadoForzado>(actual?.estado ?? 'regular');
  const [motivo, setMotivo] = useState(actual?.motivo ?? '');
  const [error, setError] = useState('');

  const guardar = (e: Event) => {
    e.preventDefault();
    if (!motivo.trim()) return setError('Escribí el motivo: ayuda a recordar por qué lo cambiaste');
    actualizar(d => A.fijarCorreccion(d, materiaId, { estado, motivo: motivo.trim(), fecha: m.hoy }));
    onListo();
  };

  return (
    <form class="formulario" onSubmit={guardar}>
      <Aviso tipo="info">Forzá el estado si la cátedra o autogestión dicen otra cosa. Tiene prioridad sobre el cálculo.</Aviso>
      <Segmentado nombre="estado-forzado" etiqueta="Estado" valor={estado} onCambio={setEstado} opciones={ESTADOS} />
      <Campo etiqueta="Motivo">
        <input type="text" value={motivo} onInput={e => setMotivo(valor(e))} placeholder="Ej.: la cátedra me dio la regularidad" required />
      </Campo>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" variante="primario">Guardar corrección</Boton>
    </form>
  );
}

// ---------- Hoja rápida de una materia (desde el mapa, Inicio o Finales) ----------

export function HojaMateria({ m, materiaId, accion, onCerrar }: { m: Modelo; materiaId: string | null; accion?: 'final' | 'como-te-fue'; onCerrar: () => void }) {
  const [final, setFinal] = useState(false);
  const item = materiaId ? m.items.find(i => i.id === materiaId) : undefined;
  const cerrar = () => {
    setFinal(false);
    onCerrar();
  };
  const verFinal = final || accion === 'final';

  return (
    <Hoja abierta={!!item} titulo={item?.nombre ?? ''} onCerrar={cerrar}>
      {item && (
        <>
          <div class="hoja__estado">
            <Insignia p={presentarMateria(item.resumen)} />
            <span class="fila__detalle">{detalleCorto(item.resumen)}</span>
          </div>
          {verFinal ? (
            <FormFinal m={m} materiaId={item.id} onListo={cerrar} />
          ) : accion === 'como-te-fue' ? (
            <FormComoTeFue m={m} materiaId={item.id} onListo={cerrar} />
          ) : (
            <>
              <FormEstado key={item.id} m={m} materiaId={item.id} onListo={cerrar} />
              {item.resumen.estado.estado === 'regular' && <Boton variante="texto" onClick={() => setFinal(true)}><Icono nombre="finales" tam={16} /> Rendí el final</Boton>}
            </>
          )}
          <a class="boton boton--texto" href={enlaces.materia(item.id)} onClick={cerrar}>Ver todo de la materia <Icono nombre="der" tam={16} /></a>
        </>
      )}
    </Hoja>
  );
}
