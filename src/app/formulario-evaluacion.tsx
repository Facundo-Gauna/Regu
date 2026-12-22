// Formulario para cargar o editar una nota de la cursada, y el generador de ids de las evaluaciones.

import { useState } from 'preact/hooks';
import type { Evaluacion, ParteCursada, TipoEvaluacion } from '../motor/index.ts';
import * as A from '../datos/acciones.ts';
import { Aviso, Boton, Campo, Segmentado } from './componentes.tsx';
import type { Modelo } from './modelo.ts';
import { actualizar } from './store.ts';

type EventoEntrada = { currentTarget: { value: string } };
const valor = (e: EventoEntrada) => e.currentTarget.value;

const TIPOS: { valor: TipoEvaluacion; etiqueta: string }[] = [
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
