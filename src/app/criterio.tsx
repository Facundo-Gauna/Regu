// «Cómo se aprueba»: cada nota, el promedio o las dos, para promocionar y para regularizar. Solo dibuja los campos del
// borrador; guardar lo hace el editor.

import type { Ref } from 'preact';
import { useState } from 'preact/hooks';
import type { Cursada, ReglaCursada } from '../motor/tipos.ts';
import { camposCriterio, conCriterio, criterioPorDefecto, esLista, type BorradorNotas, type CamposNivel, type Modo } from '../vista/editor-notas.ts';
import { MINIMO_PARTE_GENERAL } from '../vista/estructura.ts';
import { Boton, Campo, Segmentado } from './componentes.tsx';

const MODOS: { valor: Modo; etiqueta: string; detalle: string }[] = [
  { valor: 'cada', etiqueta: 'Cada nota', detalle: 'Todas tienen que llegar al mínimo.' },
  { valor: 'promedio', etiqueta: 'El promedio', detalle: 'Solo importa el promedio.' },
  { valor: 'ambas', etiqueta: 'Las dos cosas', detalle: 'Un mínimo en cada una y además un promedio.' },
];

/** Una nota con botones grandes para subir y bajar; también se puede escribir. */
function Contador({ etiqueta, valor, onCambio }: { etiqueta: string; valor: string; onCambio: (v: string) => void }) {
  const mover = (paso: number) => {
    const n = Number(valor.replace(',', '.'));
    onCambio(String(Math.min(10, Math.max(1, (Number.isFinite(n) ? n : 6) + paso))));
  };
  return (
    <div class="contador">
      <span class="campo__etiqueta">{etiqueta}</span>
      <div class="contador__controles">
        <button type="button" class="boton contador__boton" aria-label={`Bajar: ${etiqueta}`} onClick={() => mover(-1)}>−</button>
        <input type="number" inputMode="decimal" min={1} max={10} step="any" aria-label={etiqueta} value={valor} onInput={e => onCambio(e.currentTarget.value)} />
        <button type="button" class="boton contador__boton" aria-label={`Subir: ${etiqueta}`} onClick={() => mover(1)}>+</button>
      </div>
    </div>
  );
}

function Nivel({ nombre, titulo, campos, onCambio }: { nombre: string; titulo: string; campos: CamposNivel; onCambio: (c: CamposNivel) => void }) {
  return (
    <fieldset class="criterio__nivel">
      <legend class="oculto">{titulo}</legend>
      <h4>{titulo}</h4>
      <Segmentado nombre={nombre} etiqueta="¿Qué se pide?" valor={campos.modo as Modo} onCambio={modo => onCambio({ ...campos, modo })} opciones={MODOS} />
      {(campos.modo === 'cada' || campos.modo === 'ambas') && <Contador etiqueta={`Mínimo en cada nota para ${titulo.toLowerCase()}`} valor={campos.cada} onCambio={cada => onCambio({ ...campos, cada })} />}
      {(campos.modo === 'promedio' || campos.modo === 'ambas') && <Contador etiqueta={`Promedio mínimo para ${titulo.toLowerCase()}`} valor={campos.promedio} onCambio={promedio => onCambio({ ...campos, promedio })} />}
    </fieldset>
  );
}

export function ComoSeAprueba({ b, cursada, regla, materiaId, titulo, onCambio, onPorDefecto }: { b: BorradorNotas; cursada: Cursada; regla: ReglaCursada | undefined; materiaId: string; titulo: Ref<HTMLHeadingElement>; onCambio: (b: BorradorNotas) => void; onPorDefecto: (b: BorradorNotas) => void }) {
  const campos = camposCriterio(b, cursada, regla, materiaId);
  // Vacío es el general sin confirmar; mientras no lo toque se muestra ese valor
  const [tocoMinimo, setTocoMinimo] = useState(false);
  const minimo = b.minimo === '' && !tocoMinimo ? String(MINIMO_PARTE_GENERAL) : b.minimo;
  const sinEstructura = esLista(b) && b.items.every(x => x.peso.trim() === '');
  return (
    <section class="formulario">
      <h3 class="editor-notas__titulo" tabIndex={-1} ref={titulo}>Cómo se aprueba</h3>
      <p class="seccion__texto">Copiá lo que dice la planificación de tu cátedra. Con esto Regu hace las cuentas; no cambia el estado de la materia.</p>
      <Nivel nombre="modo-promocion" titulo="Promocionar" campos={campos.promocion} onCambio={promocion => onCambio(conCriterio(b, { ...campos, promocion }))} />
      <Nivel nombre="modo-regular" titulo="Regularizar" campos={campos.regular} onCambio={regular => onCambio(conCriterio(b, { ...campos, regular }))} />
      {sinEstructura && (
        <Campo etiqueta="¿Cuántas notas se toman en total? (opcional)" ayuda="Con este dato te decimos cuánto necesitás en las que faltan.">
          <input type="text" inputMode="numeric" value={campos.instancias} onInput={e => onCambio(conCriterio(b, { ...campos, instancias: e.currentTarget.value }))} />
        </Campo>
      )}
      {b.partes.length > 1 && (
        <>
          <label class="casilla">
            <input type="checkbox" checked={!b.sinMinimo} onChange={e => onCambio({ ...b, sinMinimo: !e.currentTarget.checked })} />
            <span>Además hay que aprobar cada parte por separado</span>
          </label>
          {!b.sinMinimo && <Contador etiqueta="Para aprobar cada parte" valor={minimo} onCambio={v => { setTocoMinimo(true); onCambio({ ...b, minimo: v }); }} />}
        </>
      )}
      {(cursada.criterio || cursada.umbrales) && b.criterio.origen !== 'defecto' && (
        <Boton variante="texto" onClick={() => onPorDefecto(criterioPorDefecto(b))}>Volver a lo que traía por defecto</Boton>
      )}
    </section>
  );
}
