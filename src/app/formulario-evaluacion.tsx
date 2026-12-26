// Formulario para cargar o editar una nota de la cursada, y el generador de ids de las evaluaciones.

import { useState } from 'preact/hooks';
import type { Evaluacion, ParteCursada, TipoEvaluacion } from '../motor/index.ts';
import * as A from '../datos/acciones.ts';
import { cambioEvaluacion, esConceptual, NO_SE_PUDO, opcionesFormulario, reemplazables } from '../vista/evaluacion.ts';
import { cargada, textoValor } from '../vista/opciones.ts';
import { mismosDatos } from '../vista/editor-notas.ts';
import { leerPorcentaje, porcentajeDeParte } from '../vista/estructura.ts';
import { formatearNota } from '../vista/seguimiento.ts';
import { Aviso, Boton, Campo, Segmentado } from './componentes.tsx';
import { Selector } from './selector.tsx';
import type { Modelo } from './modelo.ts';
import { actualizar, actualizarConDeshacer } from './store.ts';

type EventoEntrada = { currentTarget: { value: string } };
const valor = (e: EventoEntrada) => e.currentTarget.value;

const NOMBRES_SUGERIDOS = ['Parcial 1', 'Parcial 2', 'TP 1', 'TP 2', 'Recuperatorio'];

export const TIPOS: { valor: TipoEvaluacion; etiqueta: string }[] = [
  { valor: 'parcial', etiqueta: 'Parcial' },
  { valor: 'tp', etiqueta: 'Trabajo práctico' },
  { valor: 'recuperatorio', etiqueta: 'Recuperatorio' },
  { valor: 'otra', etiqueta: 'Otra' },
];

/** randomUUID solo existe en contextos seguros (https); getRandomValues está también en http. */
export function idNuevo(): string {
  const uuid = globalThis.crypto.randomUUID?.();
  if (uuid) return uuid;
  const azar = Array.from(globalThis.crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  return `ev-${Date.now().toString(36)}-${azar}`;
}

/** Guarda una evaluación. Cambiar lo que ya estaba deja el «Deshacer» a mano. false si no se pudo guardar. */
export function guardarEvaluacion(materiaId: string, cursadaId: string, ev: Evaluacion, anterior: Evaluacion | undefined): boolean {
  if (anterior && mismosDatos(anterior, ev)) return true;
  const cambio = cambioEvaluacion(materiaId, cursadaId, ev);
  return anterior ? actualizarConDeshacer(`Cambiaste «${ev.nombre}»`, cambio) : actualizar(cambio);
}

export const escribirPorcentaje = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

/** El porcentaje de una nota en una parte que los usa, con cuánto suman las demás. */
export function CampoPorcentaje({ valor, otras, onCambio }: { valor: string; otras: number; onCambio: (v: string) => void }) {
  return (
    <Campo etiqueta="Porcentaje" ayuda={`Las demás de esta parte suman ${formatearNota(otras)} %.`}>
      <input type="text" inputMode="decimal" value={valor} onInput={e => onCambio(e.currentTarget.value)} />
    </Campo>
  );
}

export const FALTA_PORCENTAJE = 'Poné cuánto vale: un porcentaje de 1 a 100';

/** Carga o edita una evaluación de la cursada. La nota puede quedar vacía hasta que te la den. */
export function FormEvaluacion({ m, materiaId, cursadaId, existentes, inicial, partes, pideFecha = false, onListo }: { m: Modelo; materiaId: string; cursadaId: string; existentes: Evaluacion[]; inicial?: Evaluacion; partes?: ParteCursada[]; /** Desde el calendario: sin fecha no se vería. */ pideFecha?: boolean; onListo: () => void }) {
  const [parte, setParte] = useState(inicial?.parte ?? partes?.[0]?.id ?? '');
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoEvaluacion>(inicial?.tipo ?? 'parcial');
  const [nota, setNota] = useState(inicial?.nota != null ? String(inicial.nota) : '');
  const [fecha, setFecha] = useState<string>(inicial?.fecha ?? '');
  const [reemplaza, setReemplaza] = useState(inicial?.reemplazaA ?? '');
  const [resultado, setResultado] = useState<NonNullable<Evaluacion['resultado']> | ''>(inicial?.resultado ?? '');
  const [error, setError] = useState('');
  const [borrando, setBorrando] = useState(false);
  const [peso, setPeso] = useState(escribirPorcentaje(inicial?.peso));
  // Con estructura, un recuperatorio que reemplaza usa el lugar de la otra: no tiene parte ni porcentaje propios
  const reemplazando = tipo === 'recuperatorio' && !!reemplaza;
  const conceptual = esConceptual(tipo, reemplaza, existentes, inicial);
  const porcentaje = partes && !reemplazando && !conceptual ? porcentajeDeParte(existentes, parte, inicial?.id) : { pide: false, otras: 0 };
  const elegirParte = (p: string) => {
    setParte(p);
    // El porcentaje de una parte no vale en otra; al volver a la suya reaparece
    setPeso(p === inicial?.parte ? escribirPorcentaje(inicial.peso) : '');
  };
  const candidatas = reemplazables(existentes, inicial);

  const guardar = (e: Event) => {
    e.preventDefault();
    if (!nombre.trim()) return setError('Poné un nombre para reconocerla (por ejemplo, «Parcial 1»)');
    let n: number | null = null;
    if (!conceptual && nota.trim() !== '') {
      n = Number(nota.replace(',', '.'));
      if (!Number.isFinite(n) || n < 1 || n > 10) return setError('La nota va de 1 a 10. Si todavía no te la dieron, dejala vacía.');
    }
    const valorPeso = porcentaje.pide ? leerPorcentaje(peso) : null;
    if (porcentaje.pide && valorPeso === null) return setError(FALTA_PORCENTAJE);
    const ev: Evaluacion = {
      id: inicial?.id ?? idNuevo(),
      nombre: nombre.trim(),
      tipo,
      nota: n,
      ...opcionesFormulario(inicial, conceptual, resultado),
      ...(fecha ? { fecha } : {}),
      ...(tipo === 'recuperatorio' && reemplaza ? { reemplazaA: reemplaza } : {}),
      ...(partes && parte && !reemplazando ? { parte } : !partes && inicial?.parte ? { parte: inicial.parte } : {}),
      ...(valorPeso !== null ? { peso: valorPeso } : !partes && inicial?.peso !== undefined ? { peso: inicial.peso } : {}),
    };
    if (!guardarEvaluacion(materiaId, cursadaId, ev, existentes.find(x => x.id === ev.id))) return setError(NO_SE_PUDO);
    onListo();
  };

  // Nombres sugeridos: los que siguen a lo que ya escribió (y ninguno si ya está completo)
  const escrito = nombre.trim().toLowerCase();
  const sugerencias = NOMBRES_SUGERIDOS.filter(n => n.toLowerCase().startsWith(escrito) && n.toLowerCase() !== escrito);

  return (
    <form class="formulario" onSubmit={guardar}>
      <Campo etiqueta="Nombre">
        <input type="text" value={nombre} onInput={e => setNombre(valor(e))} placeholder="Ej.: Parcial 1" required />
      </Campo>
      {sugerencias.length > 0 && (
        <div class="sugerencias" role="group" aria-label="Nombres sugeridos">
          {sugerencias.map(n => <button key={n} type="button" class="sugerencias__chip" onClick={() => setNombre(n)}>{n}</button>)}
        </div>
      )}
      <Segmentado nombre="tipo-evaluacion" etiqueta="Tipo" valor={tipo} onCambio={setTipo} opciones={TIPOS} />
      {partes && !reemplazando && (
        <Campo etiqueta="Parte">
          <Selector valor={parte} onCambio={elegirParte} opciones={[{ valor: '', etiqueta: 'Sin parte (no cuenta)' }, ...partes.map(p => ({ valor: p.id, etiqueta: p.nombre }))]} />
        </Campo>
      )}
      {porcentaje.pide && <CampoPorcentaje valor={peso} otras={porcentaje.otras} onCambio={setPeso} />}
      {conceptual ? (
        <Segmentado nombre="resultado-evaluacion" etiqueta="Resultado" valor={resultado} onCambio={setResultado} opciones={[{ valor: 'aprobado', etiqueta: 'Aprobado' }, { valor: 'desaprobado', etiqueta: 'Desaprobado' }, { valor: '', etiqueta: 'Sin resultado' }]} />
      ) : (
        <Campo etiqueta="Nota" ayuda="De 1 a 10. Dejala vacía si todavía no te la dieron.">
          <input type="number" inputMode="decimal" min={1} max={10} step="any" value={nota} onInput={e => setNota(valor(e))} />
        </Campo>
      )}
      <Campo etiqueta="Fecha" ayuda={pideFecha ? undefined : 'Puede ser más adelante. Si no la sabés, dejala vacía.'}>
        <input type="date" value={fecha} onInput={e => setFecha(valor(e))} required={pideFecha} />
      </Campo>
      {tipo === 'recuperatorio' && (
        <Campo etiqueta="¿Qué evaluación reemplaza?" ayuda="Reemplaza a la nota elegida. Si tu cátedra calcula distinto, cargala como «Otra».">
          <Selector valor={reemplaza} onCambio={setReemplaza} opciones={[{ valor: '', etiqueta: 'Ninguna: cuenta como una más' }, ...candidatas.map(c => ({ valor: c.id, etiqueta: `${c.nombre}${cargada(c) ? ` (${textoValor(c)})` : ''}` }))]} />
        </Campo>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" variante="primario">{inicial ? 'Guardar cambios' : !nota && !resultado && fecha >= m.hoy ? 'Guardar' : 'Cargar nota'}</Boton>
      {inicial && partes && (
        <Boton variante="texto" onClick={() => {
          if (!borrando) return setBorrando(true);
          if (!actualizarConDeshacer(`Borraste «${inicial.nombre}»`, d => A.quitarEvaluacion(d, materiaId, cursadaId, inicial.id))) return setError(NO_SE_PUDO);
          onListo();
        }}>
          {borrando ? 'Tocá otra vez para borrar' : 'Borrar esta evaluación'}
        </Boton>
      )}
    </form>
  );
}
