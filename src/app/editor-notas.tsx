// «Personalizar mis notas»: partes, evaluaciones y cómo se aprueba en una sola hoja. Trabaja sobre un borrador y guarda
// una sola vez. Las cuentas y los cambios son de vista/editor-notas.ts.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Cursada, Id, ReglaCursada, TipoEvaluacion } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';
import * as E from '../vista/editor-notas.ts';
import { enlaceEn, ENLACE_INVALIDO, leerEnlace, partidaDeEnlace, type Compartido } from '../vista/enlace-notas.ts';
import { formatearTotal } from '../vista/estructura.ts';
import { resumenCursada } from '../vista/resumen-cursada.ts';
import { NO_SE_PUDO } from '../vista/evaluacion.ts';
import { marcas, textoEstado, textoSinTotal, textoValor } from '../vista/opciones.ts';
import { formatearNota, reglaEnCursada, type ResultadoNivel } from '../vista/seguimiento.ts';
import { sistemaDeCursada } from '../vista/sistemas.ts';
import { BotonBorrar } from './boton-borrar.tsx';
import { ComoSeAprueba } from './criterio.tsx';
import { Aviso, Boton, Campo, Icono, Segmentado } from './componentes.tsx';
import { TEXTO_NIVEL } from './estructura.tsx';
import { idNuevo, TIPOS } from './formulario-evaluacion.tsx';
import type { Modelo } from './modelo.ts';
import { Selector } from './selector.tsx';
import { actualizar, actualizarConDeshacer } from './store.ts';

export type InicioEditor = 'evaluaciones' | 'criterio' | 'partidas';

/** El cambio grande que se puede deshacer desde el editor, hasta la siguiente edición. */
interface Deshacible { previo: E.BorradorNotas; texto: string; arriba: boolean }

const comoSeLlama = (x: E.ItemBorrador) => x.nombre.trim() || 'la evaluación';

/** Total y estado del borrador, con las mismas cuentas que la materia. */
function Resumen({ armado, regla, materiaId }: { armado: E.Armado; regla: ReglaCursada | undefined; materiaId: Id }) {
  if (!armado.ok) return <p class="tarjeta editor-notas__resumen">Para ver cómo quedaría: {armado.error}.</p>;
  const r = resumenCursada(armado.previa, regla, materiaId);
  const niveles: [string, ResultadoNivel | undefined][] = [['Para promocionar', r.veredicto?.promocion], ['Para regularizar', r.veredicto?.regular]];
  return (
    <div class="tarjeta editor-notas__resumen">
      <strong>{r.total === null ? textoSinTotal(armado.previa.evaluaciones ?? []) : `Con lo cargado: ${r.calculo ? formatearTotal(r.total, r.s.umbrales) : formatearNota(r.total)}`}</strong>
      {r.veredicto ? niveles.map(([titulo, n]) => n && (
        <span key={titulo} class="editor-notas__nivel">{titulo}: <span class={`etiqueta t-${TEXTO_NIVEL[n.estado][0]}`}>{TEXTO_NIVEL[n.estado][1]}</span></span>
      )) : <span class="fila__detalle">Elegí cómo se aprueba para ver si llegás.</span>}
    </div>
  );
}

/** Guardar la forma del borrador para usarla en otras materias. No va en un <form>: ya estamos adentro de uno. */
function GuardarSistema({ previa, nombreMateria }: { previa: Cursada; nombreMateria: string }) {
  const [nombre, setNombre] = useState(`Como ${nombreMateria}`);
  const [guardado, setGuardado] = useState('');
  const [error, setError] = useState('');
  const guardar = () => {
    const s = sistemaDeCursada(previa, nombre.trim() || nombreMateria, idNuevo());
    if (!s) return;
    if (!actualizar(d => A.guardarSistemaNotas(d, s))) return setError(NO_SE_PUDO);
    setError('');
    setGuardado(s.nombre);
  };
  return (
    <div class="formulario sistemas__guardar">
      <h3 class="sistemas__titulo">Guardar como sistema propio</h3>
      <Campo etiqueta="Nombre" ayuda="Queda en «Tus sistemas» para usarlo en otras materias.">
        <input type="text" value={nombre} onInput={e => setNombre(e.currentTarget.value)} maxLength={80} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }} />
      </Campo>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {guardado ? <Aviso tipo="ok">Guardado: «{guardado}».</Aviso> : <Boton onClick={guardar}>Guardar sistema</Boton>}
    </div>
  );
}

/** En el iPhone el enlace abre Safari, que tiene sus propios datos: acá se pega y se usa en la app. */
function PegarEnlace({ onLeido }: { /** Devuelve por qué no se puede usar acá, o null. */ onLeido: (x: Compartido) => string | null }) {
  const [pegado, setPegado] = useState('');
  const [error, setError] = useState('');
  const ver = () => {
    const s = enlaceEn(pegado);
    const leido = s ? leerEnlace(s) : null;
    if (!leido?.ok) return setError(leido?.error ?? ENLACE_INVALIDO);
    const motivo = onLeido(leido.compartido);
    if (motivo) setError(motivo.replace(/\.$/, ''));
  };
  return (
    <div class="formulario sistemas__guardar">
      <h3 class="sistemas__titulo">Usar un enlace que te pasaron</h3>
      <Campo etiqueta="Pegá el enlace">
        <input type="text" value={pegado} autocomplete="off" onInput={e => { setPegado(e.currentTarget.value); setError(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ver(); } }} />
      </Campo>
      {error && <Aviso tipo="error">{error}.</Aviso>}
      <Boton onClick={ver}>Ver cómo queda</Boton>
    </div>
  );
}

function Partidas({ grupos, onElegir, onPegado, onVolver }: { grupos: E.GrupoPartida[]; onElegir: (p: E.Partida) => void; onPegado: (x: Compartido) => string | null; onVolver: () => void }) {
  return (
    <div class="formulario">
      <Boton variante="texto" data-foco="volver" onClick={onVolver}><Icono nombre="editar" tam={16} /> Armarlo a mano</Boton>
      <p class="nota-ayuda">Elegí uno para ver cómo queda: no se guarda hasta que toques «Guardar». Las notas que ya cargaste no se pierden.</p>
      {grupos.map(g => (
        <section key={g.titulo} aria-label={g.titulo}>
          <h3 class="sistemas__titulo">{g.titulo}</h3>
          <ul class="sistemas">
            {g.opciones.map(p => (
              <li key={p.clave} class="sistema">
                <button type="button" class="sistema__usar" onClick={() => onElegir(p)}>
                  <strong>{p.nombre}</strong>
                  <span class="fila__detalle">{p.detalle}</span>
                  {p.sinConfirmar && <span class="sin-confirmar"><Icono nombre="alerta" tam={13} /> Sin confirmar</span>}
                </button>
                {p.propio && <BotonBorrar etiqueta={`Borrar ${p.nombre}`} onBorrar={() => actualizar(d => A.quitarSistemaNotas(d, p.propio!))} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <PegarEnlace onLeido={onPegado} />
    </div>
  );
}

/** En una lista, lo que ya había y el sistema no nombra cuenta como una nota más. */
function sigueContando(b: E.BorradorNotas, p: E.Partida): string {
  if (!E.esLista(b) || (p.tipo !== 'sistema' && p.tipo !== 'forma')) return '';
  const nuevas = (p.tipo === 'sistema' ? p.sistema : p.forma).evaluaciones.length;
  const demas = b.items.slice(nuevas).filter(i => !E.esReemplazo(b, i));
  return demas.length ? ` Lo que ya tenías sigue y cuenta: ${demas.map(i => `«${i.nombre}»`).join(', ')}. Si no va, borralo.` : '';
}

/** Qué dice el aviso al usar lo que llegó por un enlace, con lo que ya había y el enlace no nombra. */
function textoLlegada(b: E.BorradorNotas, x: Compartido, deOtra: string): string {
  const demas = b.items.slice(x.evaluaciones.length).filter(i => !E.esReemplazo(b, i));
  const nombres = (items: E.ItemBorrador[]) => items.map(i => `«${i.nombre}»`).join(', ');
  const resto = nombres(demas);
  const frenan = nombres(demas.filter(i => !i.e.opcional && (i.e.conceptual || i.minimo !== undefined)));
  const porPuntos = x.partes.some(p => p.catedra === 'puntos');
  return [
    `Así quedaría con lo que te pasaron${deOtra ? ` (es de ${deOtra})` : ''}. Lo armó otra persona: confirmalo con tu cátedra. Falta guardar.`,
    resto && (E.esLista(b) ? `Lo que ya tenías sigue y cuenta en el promedio, así que puede darte distinto que a quien te lo pasó: ${resto}. Si no va, borralo.` : `Lo que ya tenías y no está en el enlace queda «sin parte»${porPuntos ? ': hasta que lo pongas en la parte con sus puntos o lo borres, falta para el resultado' : ' y no suma'}: ${resto}.`),
    !E.esLista(b) && frenan && `Lo que frenaba sigue frenando: ${frenan}.`,
  ].filter(Boolean).join(' ');
}

export function EditorNotas({ m, materiaId, cursada, regla, inicio, llegada, onListo }: { m: Modelo; materiaId: string; cursada: Cursada; regla?: ReglaCursada | undefined; inicio: InicioEditor; /** Lo que llegó por un enlace: se abre ya aplicado, sin guardar. */ llegada?: E.Partida; onListo: () => void }) {
  const clave = `${materiaId}/${cursada.id}`;
  const [recuperable] = useState(() => E.recuperarBorrador(clave, cursada));
  const nombreDe = (id: Id) => m.items.find(i => i.id === id)?.nombre ?? id;
  const avisoDe = (nuevo: E.BorradorNotas, p: E.Partida) => (p.tipo === 'enlace'
    ? textoLlegada(nuevo, p.enlace, p.enlace.materiaId === materiaId ? '' : p.enlace.nombre)
    : `Así quedaría con «${p.nombre}». Falta guardar.${sigueContando(nuevo, p)}`);
  const [deEnlace] = useState(() => (llegada ? E.recibirEnlace(cursada, llegada, recuperable, idNuevo) : null));
  const [b, setB] = useState(() => deEnlace?.nuevo ?? recuperable ?? E.borradorDe(cursada));
  const [recuperado, setRecuperado] = useState(!deEnlace && recuperable !== null);
  const [vista, setVista] = useState<'editor' | 'partidas'>(inicio === 'partidas' ? 'partidas' : 'editor');
  const [abierta, setAbierta] = useState<Id | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const [deshacible, setDeshacible] = useState<Deshacible | null>(() => (deEnlace ? { previo: deEnlace.previo, texto: `${avisoDe(deEnlace.nuevo, llegada!)}${deEnlace.habiaCambios ? ' Tenías cambios sin guardar acá: con «Deshacer» volvés a ellos.' : ''}`, arriba: true } : null));
  const [error, setError] = useState('');
  /** Cambiar cómo se califica borraría algo cargado: se espera el sí. */
  const [confirmar, setConfirmar] = useState<{ id: Id; texto: string } | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const tituloCriterio = useRef<HTMLHeadingElement>(null);
  // A dónde va el foco después del próximo dibujo: el primero que exista y se pueda usar
  const foco = useRef<string[] | null>(null);
  const enfocar = (...marcas: string[]) => { foco.current = marcas; };

  useLayoutEffect(() => {
    const marcas = foco.current;
    if (!marcas) return;
    foco.current = null;
    for (const marca of marcas) {
      const marcado = raiz.current?.querySelector<HTMLElement>(`[data-foco="${CSS.escape(marca)}"]`);
      // En un grupo de opciones, el foco va a la elegida
      const el = marcado?.matches('fieldset, div[data-grupo]') ? marcado.querySelector<HTMLInputElement>('input:checked') : (marcado as HTMLButtonElement | null | undefined);
      if (el && !el.disabled) return el.focus();
    }
  });

  // Lo que llegó por un enlace: el foco va al aviso cuando la hoja ya está a la vista
  useEffect(() => {
    if (!deEnlace) return;
    const t = setTimeout(() => raiz.current?.querySelector<HTMLElement>('[data-foco="aviso"]')?.focus(), 0);
    return () => clearTimeout(t);
  }, []);

  // La hoja se abre después de dibujar esto: el salto a «Cómo se aprueba» espera a que esté a la vista
  useEffect(() => {
    if (inicio !== 'criterio') return;
    const t = setTimeout(() => {
      tituloCriterio.current?.focus();
      tituloCriterio.current?.scrollIntoView({ block: 'start' });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const poner = (nuevo: E.BorradorNotas) => {
    setB(nuevo);
    setError('');
    E.recordarBorrador(clave, cursada, nuevo);
  };
  /** Una edición común: deja sin efecto el «Deshacer» anterior. */
  const cambiar = (nuevo: E.BorradorNotas, texto = '') => {
    poner(nuevo);
    setDeshacible(null);
    setConfirmar(null);
    setAnuncio(texto);
  };
  /** Un cambio grande, que queda a mano para deshacer. */
  const cambiarMucho = (nuevo: E.BorradorNotas, texto: string, arriba = false) => {
    poner(nuevo);
    setDeshacible({ previo: b, texto, arriba });
    setAnuncio(arriba ? '' : texto);
  };
  const deshacer = () => {
    cambiar(deshacible!.previo, 'Deshecho.');
    enfocar('evaluaciones');
  };
  const irA = (v: 'editor' | 'partidas') => {
    setVista(v);
    setAnuncio('');
    const hoja = raiz.current?.closest('.hoja__contenido');
    if (hoja) hoja.scrollTop = 0;
  };

  const usar = (p: E.Partida) => {
    const nuevo = E.aplicarPartida(b, cursada, p, idNuevo);
    cambiarMucho(nuevo, avisoDe(nuevo, p), true);
    irA('editor');
    enfocar('aviso');
  };

  const pegado = (x: Compartido) => {
    const partida = partidaDeEnlace(x, x.materiaId === materiaId ? regla : undefined, materiaId);
    const motivo = E.motivoEnlace(b, cursada, partida);
    if (!motivo) usar(partida);
    return motivo;
  };

  const armado = E.armar(b, cursada, regla, idNuevo, materiaId);
  const guardar = (ev: Event) => {
    ev.preventDefault();
    if (!armado.ok) return setError(armado.error);
    if (!E.mismosDatos(armado.previa, cursada) && !actualizarConDeshacer('Guardaste tus notas', d => A.guardarNotas(d, materiaId, cursada.id, armado.guardado))) return setError(NO_SE_PUDO);
    E.olvidarBorrador(clave);
    onListo();
  };

  const lista = E.esLista(b);
  const decideLaRegla = !!regla && reglaEnCursada(armado.ok ? armado.previa : cursada, regla).modo === 'calcula';
  const desfase = E.instanciasDesfasadas(b, cursada, regla, materiaId);

  const calificar = (x: E.ItemBorrador, conceptual: boolean, confirmado = false) => {
    const r = E.ponerConceptual(b, x.e.id, conceptual, { confirmado });
    if (r.aviso) return setConfirmar({ id: x.e.id, texto: r.aviso });
    cambiar(r.borrador);
    if (confirmado) enfocar(`califica-${x.e.id}`);
  };
  const usarTotal = (correcto: number) => {
    cambiar(E.conCriterio(b, { ...E.camposCriterio(b, cursada, regla, materiaId), instancias: String(correcto) }), `Ahora son ${correcto} notas en total. Falta guardar.`);
    enfocar('evaluaciones');
  };

  const agregar = (parte: Id) => {
    const id = idNuevo();
    cambiar(E.agregarItem(b, parte, () => id));
    enfocar(`nombre-${id}`);
  };
  const mover = (x: E.ItemBorrador, paso: -1 | 1) => {
    const [propio, contrario] = paso === -1 ? ['subir', 'bajar'] : ['bajar', 'subir'];
    cambiar(E.mover(b, x.e.id, paso), `${comoSeLlama(x)} ${paso === -1 ? 'subió' : 'bajó'} un lugar.`);
    enfocar(`${propio}-${x.e.id}`, `${contrario}-${x.e.id}`);
  };
  const duplicar = (x: E.ItemBorrador) => {
    const id = idNuevo();
    cambiar(E.duplicar(b, x.e.id, () => id), `Duplicaste ${comoSeLlama(x)}.`);
    setAbierta(null);
    enfocar(`nombre-${id}`);
  };
  const sacar = (x: E.ItemBorrador) => {
    const vecinos = E.itemsDe(b, x.parte);
    const i = vecinos.indexOf(x);
    const { borrador, aviso } = E.sacar(b, x.e.id);
    if (borrador === b) return setAnuncio(aviso ?? '');
    cambiar(borrador, aviso ?? `Sacaste ${comoSeLlama(x)}.`);
    enfocar(...[vecinos[i + 1], vecinos[i - 1]].flatMap(v => (v ? [`nombre-${v.e.id}`] : [])), `agregar-${x.parte}`);
  };
  const quitarParte = (p: E.ParteBorrador) => {
    const { borrador, conNota } = E.quitarParte(b, p.id);
    const sueltas = conNota ? ` ${conNota === 1 ? 'Una nota quedó' : `${conNota} notas quedaron`} «sin parte».` : '';
    cambiarMucho(borrador, `Quitaste «${p.nombre}».${sueltas}`);
    enfocar('agregar-parte');
  };

  /** Cómo cuenta una evaluación: con nota o no, siempre o no, y con qué mínimo. */
  const reglasDe = (x: E.ItemBorrador) => {
    const id = x.e.id;
    const conceptual = !!x.e.conceptual;
    const frena = !x.e.opcional && (conceptual || x.minimo !== undefined);
    return (
      <>
        <div data-grupo data-foco={`califica-${id}`}>
          <Segmentado nombre={`califica-${id}`} etiqueta="Cómo se califica" valor={conceptual ? 'conceptual' : 'nota'} onCambio={v => calificar(x, v === 'conceptual')}
            opciones={[{ valor: 'nota', etiqueta: 'Con nota' }, { valor: 'conceptual', etiqueta: 'Aprobado o desaprobado' }]} />
        </div>
        {confirmar?.id === id && (
          <Aviso tipo="alerta">
            {confirmar.texto}
            <div class="botonera">
              <Boton chico variante="primario" onClick={() => calificar(x, !conceptual, true)}>Borrar y cambiar</Boton>
              <Boton chico onClick={() => { setConfirmar(null); enfocar(`califica-${id}`); }}>Cancelar</Boton>
            </div>
          </Aviso>
        )}
        <Segmentado nombre={`siempre-${id}`} etiqueta="¿Cuenta siempre?" valor={x.e.opcional ? 'opcional' : 'obligatoria'} onCambio={v => cambiar(E.ponerOpcional(b, id, v === 'opcional'))}
          opciones={[{ valor: 'obligatoria', etiqueta: 'Obligatoria' }, { valor: 'opcional', etiqueta: 'Opcional' }]} />
        {!conceptual && !x.e.opcional && (
          <Campo etiqueta="Nota mínima propia (opcional)">
            <input type="text" inputMode="decimal" value={x.minimo ?? ''} onInput={e => cambiar(E.ponerMinimo(b, id, e.currentTarget.value))} />
          </Campo>
        )}
        {frena && (
          <Segmentado nombre={`frena-${id}`} etiqueta={conceptual ? 'Si queda desaprobada' : 'Si no llega'} valor={x.e.frena === 'promocion' ? 'promocion' : 'todo'} onCambio={v => cambiar(E.ponerFrena(b, id, v === 'promocion' ? 'promocion' : undefined))}
            opciones={[{ valor: 'todo', etiqueta: 'No promociono ni regularizo' }, { valor: 'promocion', etiqueta: 'Solo no promociono' }]} />
        )}
      </>
    );
  };

  const fila = (x: E.ItemBorrador, i: number, total: number) => {
    const id = x.e.id;
    const n = comoSeLlama(x);
    const abierto = abierta === id;
    const recu = E.recuperatorioDe(b, id);
    // Con «cuentan las mejores» no hay porcentajes; las de aprobado o desaprobado no los llevan nunca
    const conPeso = !x.e.conceptual && !b.partes.find(p => p.id === x.parte)?.mejores;
    const cargado = x.e.conceptual ? (x.e.resultado ? `Resultado cargado: ${textoValor(x.e)}` : '') : x.e.nota === null ? '' : `Nota cargada: ${formatearNota(x.e.nota)}`;
    const detalle = [cargado, recu ? `con «${recu.nombre}»` : '', ...marcas(x.e, x.minimo)].filter(Boolean).join(' · ');
    return (
      <div key={id} class={`editor__item${conPeso ? '' : ' editor__item--sin-peso'}`}>
        <input type="text" data-foco={`nombre-${id}`} aria-label="Nombre de la evaluación" placeholder="Nombre" value={x.nombre} onInput={e => cambiar(E.editarItem(b, id, { nombre: e.currentTarget.value }))} />
        {conPeso && <input type="text" inputMode="decimal" aria-label={`Porcentaje de ${n}`} placeholder="%" value={x.peso} onInput={e => cambiar(E.editarItem(b, id, { peso: e.currentTarget.value }))} />}
        <button type="button" class="boton boton--icono" data-foco={`mas-${id}`} aria-label={`Más opciones de ${n}`} aria-expanded={abierto} onClick={() => { setAbierta(abierto ? null : id); setConfirmar(null); }}>
          <Icono nombre="mas" />
        </button>
        {detalle && <span class="fila__detalle editor__detalle">{detalle}</span>}
        {abierto && (
          <div class="editor__opciones">
            <div class="botonera">
              <Boton chico data-foco={`subir-${id}`} disabled={i === 0} aria-label={`Subir ${n}`} onClick={() => mover(x, -1)}>Subir</Boton>
              <Boton chico data-foco={`bajar-${id}`} disabled={i === total - 1} aria-label={`Bajar ${n}`} onClick={() => mover(x, 1)}>Bajar</Boton>
              <Boton chico aria-label={`Duplicar ${n}`} onClick={() => duplicar(x)}>Duplicar</Boton>
              <Boton chico aria-label={`Sacar ${n}`} onClick={() => sacar(x)}>Sacar</Boton>
            </div>
            <Campo etiqueta="Tipo">
              <Selector valor={x.e.tipo} onCambio={tipo => cambiar(E.editarItem(b, id, { tipo: tipo as TipoEvaluacion }))} opciones={TIPOS.filter(t => t.valor !== 'recuperatorio' || x.e.tipo === 'recuperatorio')} />
            </Campo>
            {b.partes.length > 1 && (
              <Campo etiqueta="Parte">
                <Selector valor={x.parte} onCambio={parte => { cambiar(E.cambiarDeParte(b, id, parte), `${n} cambió de parte.`); enfocar(`mas-${id}`); }} opciones={b.partes.map(p => ({ valor: p.id, etiqueta: p.nombre || 'Parte' }))} />
              </Campo>
            )}
            <Campo etiqueta="Fecha">
              <input type="date" value={x.e.fecha ?? ''} onInput={e => cambiar(E.editarItem(b, id, { fecha: e.currentTarget.value }))} />
            </Campo>
            {reglasDe(x)}
          </div>
        )}
      </div>
    );
  };

  const evaluacionesDe = (p: E.ParteBorrador) => {
    const items = E.itemsDe(b, p.id);
    const suma = E.sumaDeParte(b, p.id);
    const cuentan = E.cuentanDe(b, p.id, decideLaRegla);
    return (
      <>
        {items.map((x, i) => fila(x, i, items.length))}
        {cuentan && (
          <Campo etiqueta="Cuentan">
            <Selector valor={cuentan.valor} onCambio={v => cambiar(E.ponerMejores(b, p.id, v))} opciones={cuentan.opciones} />
          </Campo>
        )}
        {suma && !p.mejores && <p class="editor__suma">{suma}</p>}
        <div class="botonera">
          <Boton chico data-foco={`agregar-${p.id}`} aria-label={lista ? 'Agregar evaluación' : `Agregar evaluación a ${p.nombre}`} onClick={() => agregar(p.id)}><Icono nombre="agregar" tam={16} /> Evaluación</Boton>
          {items.length > 0 && !p.mejores && <Boton chico aria-label={lista ? undefined : `Repartir en partes iguales en ${p.nombre}`} onClick={() => cambiar(E.repartir(b, p.id), 'Porcentajes repartidos.')}>Repartir en partes iguales</Boton>}
          {!lista && b.partes.length > 1 && <Boton chico variante="texto" aria-label={`Quitar parte ${p.nombre}`} onClick={() => quitarParte(p)}>Quitar parte</Boton>}
        </div>
      </>
    );
  };

  const sueltas = E.sueltas(b);

  return (
    <div class="editor-notas" ref={raiz}>
      {vista === 'partidas' ? (
        <Partidas grupos={E.puntosDePartida(m.datos, materiaId, regla, nombreDe)} onElegir={usar} onPegado={pegado} onVolver={() => { irA('editor'); enfocar('partidas'); }} />
      ) : (
        <form class="formulario" onSubmit={guardar} noValidate>
          {recuperado && (
            <Aviso tipo="info" accion={<Boton chico onClick={() => { E.olvidarBorrador(clave); setB(E.borradorDe(cursada)); setRecuperado(false); setDeshacible(null); setAnuncio(''); setError(''); enfocar('evaluaciones'); }}>Descartar</Boton>}>
              Recuperamos lo que no habías guardado.
            </Aviso>
          )}
          {deshacible?.arriba && (
            <div class="aviso aviso--info editor-notas__partida" tabIndex={-1} data-foco="aviso">
              <div class="aviso__texto">{deshacible.texto}</div>
              <div class="aviso__accion botonera">
                {armado.ok && <Boton chico variante="primario" type="submit">Guardar</Boton>}
                <Boton chico onClick={deshacer}>Deshacer</Boton>
              </div>
            </div>
          )}
          <Resumen armado={armado} regla={regla} materiaId={materiaId} />
          <Boton data-foco="partidas" onClick={() => { irA('partidas'); enfocar('volver'); }}><Icono nombre="plan" tam={16} /> Empezar de otra forma</Boton>

          <section class="formulario">
            <h3 class="editor-notas__titulo" tabIndex={-1} data-foco="evaluaciones">Evaluaciones</h3>
            {lista ? <div class="editor__lista">{evaluacionesDe(b.partes[0]!)}</div> : b.partes.map(p => (
              <fieldset key={p.id} class="editor__parte">
                <legend class="oculto">Parte {p.nombre}</legend>
                <div class="editor__fila">
                  <Campo etiqueta="Parte"><input type="text" value={p.nombre} onInput={e => cambiar(E.editarParte(b, p.id, { nombre: e.currentTarget.value }))} /></Campo>
                  {b.partes.length > 1 && <Campo etiqueta="Peso"><input type="text" inputMode="decimal" value={p.peso} onInput={e => cambiar(E.editarParte(b, p.id, { peso: e.currentTarget.value }))} /></Campo>}
                </div>
                {evaluacionesDe(p)}
              </fieldset>
            ))}
            {sueltas.length > 0 && (
              <div class="editor__parte parte--suelta">
                <h4>Sin parte: no cuentan</h4>
                {sueltas.map(x => (
                  <div key={x.e.id} class="editor__suelta">
                    <span><strong>{x.nombre}</strong> <span class="fila__detalle">{[textoEstado(x.e), ...marcas(x.e, x.minimo)].join(' · ')}</span></span>
                    <Selector etiqueta={`Asignar ${x.nombre} a una parte`} valor="" onCambio={v => v && cambiar(E.cambiarDeParte(b, x.e.id, v), `${comoSeLlama(x)} cambió de parte.`)} opciones={[{ valor: '', etiqueta: 'Asignar a…' }, ...b.partes.map(p => ({ valor: p.id, etiqueta: p.nombre || 'Parte' }))]} />
                  </div>
                ))}
              </div>
            )}
            {desfase && (
              <Aviso tipo="alerta">
                Dijiste {desfase.dicho} notas en total, pero solo {desfase.correcto} {desfase.correcto === 1 ? 'es obligatoria y con número' : 'son obligatorias y con número'}.
                <div class="botonera"><Boton chico onClick={() => usarTotal(desfase.correcto)}>Poner {desfase.correcto}</Boton></div>
              </Aviso>
            )}
            <div class="botonera">
              <Boton chico data-foco="agregar-parte" onClick={() => cambiar(E.agregarParte(b, idNuevo))}><Icono nombre="agregar" tam={16} /> Agregar parte</Boton>
              {!lista && <Boton chico variante="texto" onClick={() => { cambiarMucho(E.aListaSimple(b), 'Volviste a la lista simple. Tus notas quedan.'); enfocar('agregar-parte'); }}>Volver a la lista simple</Boton>}
            </div>
          </section>

          <ComoSeAprueba b={b} cursada={cursada} regla={regla} materiaId={materiaId} titulo={tituloCriterio} onCambio={nuevo => cambiar(nuevo)}
            onPorDefecto={nuevo => { cambiar(nuevo, 'Volviste a lo que traía por defecto. Falta guardar.'); tituloCriterio.current?.focus(); }} />

          {armado.ok && armado.previa.criterio && <GuardarSistema previa={armado.previa} nombreMateria={nombreDe(materiaId)} />}
          {error && <Aviso tipo="error">{error}</Aviso>}
          <Boton type="submit" variante="primario">Guardar</Boton>
        </form>
      )}
      {/* Siempre montado, para que los lectores de pantalla anuncien lo que cambia */}
      <div class={`editor-notas__anuncio${anuncio ? '' : ' editor-notas__anuncio--vacio'}`}>
        <p role="status">{anuncio}</p>
        {deshacible && !deshacible.arriba && vista === 'editor' && <Boton chico onClick={deshacer}>Deshacer</Boton>}
      </div>
    </div>
  );
}
