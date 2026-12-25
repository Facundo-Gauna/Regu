// Notas con estructura propia: el teclado para cargar una nota y la vista por partes.

import { useState } from 'preact/hooks';
import type { Evaluacion, Id, Umbrales } from '../motor/tipos.ts';
import { formatearContra, formatearTotal, type CalculoEstructura, type ItemParte, type ParteCalculada } from '../vista/estructura.ts';
import { textoNecesarias, type Necesarias } from '../vista/resumen-cursada.ts';
import { formatearNota, type ResultadoNivel } from '../vista/seguimiento.ts';
import { Aviso, Boton, Icono } from './componentes.tsx';
import { Selector } from './selector.tsx';
import { Medidor } from './medidor.tsx';

const numero = (s: string) => Number(s.replace(',', '.'));

// ---------- Teclado de nota ----------

/** Un toque para las notas enteras; el campo de abajo para decimales como 7,5. */
export function TecladoNota({ actual, onElegir }: { actual: number | null; onElegir: (n: number | null) => void }) {
  const [texto, setTexto] = useState(actual !== null && !Number.isInteger(actual) ? String(actual) : '');
  const [error, setError] = useState('');
  const guardarTexto = (e: Event) => {
    e.preventDefault();
    const n = numero(texto);
    if (texto.trim() === '' || !Number.isFinite(n) || n < 1 || n > 10) return setError('La nota va de 1 a 10');
    onElegir(n);
  };
  return (
    <div class="teclado">
      <div class="teclado__numeros" role="group" aria-label="Elegir nota">
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" class={`teclado__tecla${actual === n ? ' teclado__tecla--activa' : ''}`} aria-pressed={actual === n} onClick={() => onElegir(n)}>{n}</button>
        ))}
      </div>
      <form class="teclado__decimal" onSubmit={guardarTexto}>
        <input type="text" inputMode="decimal" value={texto} onInput={e => setTexto(e.currentTarget.value)} placeholder="Otra, ej. 7,5" aria-label="Nota con decimales" />
        <Boton type="submit">Guardar</Boton>
      </form>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {actual !== null && <Boton variante="texto" onClick={() => onElegir(null)}>Dejar sin nota</Boton>}
    </div>
  );
}

// ---------- Vista por partes ----------

/** A qué evaluación va la nota al tocar un ítem: al recuperatorio si hay uno. */
export const notaVigente = (i: ItemParte) => i.reemplazo ?? i.pendiente ?? i.evaluacion;

const ESTADO_PARTE: Record<ParteCalculada['estado'], { tono: string; texto: string }> = {
  aprobada: { tono: 'aprobada', texto: 'Parte aprobada' },
  desaprobada: { tono: 'recursar', texto: 'No llega' },
  pendiente: { tono: 'bloqueada', texto: 'Falta cargar' },
};
export const TEXTO_NIVEL = { cumple: ['aprobada', 'Por tus notas, cumplís'], 'no-cumple': ['recursar', 'Por tus notas, no alcanza'], pendiente: ['cursando', 'Todavía no se puede saber'] } as const;

function Nivel({ titulo, r }: { titulo: string; r: ResultadoNivel }) {
  const [tono, texto] = TEXTO_NIVEL[r.estado];
  return (
    <div class="condicion">
      <strong>{titulo}</strong>
      <span class={`etiqueta t-${tono}`}>{texto}</span>
      <ul class="razones">{r.detalles.map(t => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

export function FilaItem({ item, minimo, onNota, onEditar, onEditarRecu, necesarias }: { item: ItemParte; necesarias?: Necesarias | undefined; minimo: number; onNota: () => void; onEditar?: () => void; onEditarRecu?: (e: Evaluacion) => void }) {
  const e = item.evaluacion;
  const tono = item.nota === null ? 'bloqueada' : item.nota >= minimo ? 'aprobada' : 'recursar';
  const recu = item.reemplazo ?? item.pendiente;
  const detalle = [e.peso !== undefined ? `${formatearNota(e.peso)} %` : '', item.reemplazo ? `con «${item.reemplazo.nombre}»` : '', item.pendiente ? `«${item.pendiente.nombre}» sin nota` : ''].filter(Boolean).join(' · ');
  const texto = (
    <>
      <strong>{e.nombre}</strong>
      {detalle && <span class="fila__detalle">{detalle}</span>}
    </>
  );
  const falta = textoNecesarias(necesarias);
  return (
    <li class="item">
      {onEditar
        ? <button type="button" class="item__texto" aria-label={`Editar ${e.nombre}`} onClick={onEditar}>{texto}</button>
        : <span class="item__texto">{texto}</span>}
      {onEditar && recu && onEditarRecu && <Boton chico variante="texto" aria-label={`Editar ${recu.nombre}`} onClick={() => onEditarRecu(recu)}><Icono nombre="repetir" tam={16} /></Boton>}
      <button type="button" class={`item__nota t-${tono}${item.nota === null ? ' item__nota--vacia' : ''}`} aria-label={`Nota de ${e.nombre}: ${item.nota === null ? 'sin cargar' : formatearNota(item.nota)}`} onClick={onNota}>
        {item.nota === null ? 'Cargar' : formatearNota(item.nota)}
      </button>
      {falta && <p class="fila__detalle item__necesaria">{falta}</p>}
    </li>
  );
}

export function TarjetaParte({ p, minimo, unica, onNota, onEditar, accion, necesarias }: { necesarias?: Map<Id, Necesarias>; p: ParteCalculada; minimo: number; unica: boolean; onNota: (e: ItemParte) => void; onEditar?: (e: Evaluacion) => void; accion?: preact.ComponentChildren }) {
  const estado = ESTADO_PARTE[p.estado];
  return (
    <section class="parte" aria-label={p.parte.nombre}>
      <header class="parte__cab">
        <div>
          <h3>{p.parte.nombre}</h3>
          {!unica && <span class="fila__detalle">pesa {formatearNota(Math.round(p.fraccion * 100))} %</span>}
        </div>
        {p.nota !== null && <strong class="parte__nota">{formatearContra(p.nota, minimo)}</strong>}
      </header>
      {p.nota !== null && minimo > 0 && <Medidor valor={p.nota} marcas={[minimo]} tono={p.nota < minimo ? 'recursar' : 'aprobada'} />}
      {!unica && minimo > 0 && <span class={`etiqueta t-${estado.tono}`}>{estado.texto}</span>}
      {p.aviso && <Aviso tipo="alerta">{p.aviso}</Aviso>}
      {p.items.length ? (
        <ul class="items">
          {p.items.map(i => <FilaItem key={i.evaluacion.id} item={i} necesarias={necesarias?.get(i.evaluacion.id)} minimo={minimo} onNota={() => onNota(i)} {...(onEditar ? { onEditar: () => onEditar(i.evaluacion), onEditarRecu: onEditar } : {})} />)}
        </ul>
      ) : (
        <p class="fila__detalle">Todavía no tiene evaluaciones.</p>
      )}
      {accion}
    </section>
  );
}

export function VistaEstructura({ calculo, umbrales, onNota, onEditar, onAsignar, necesarias }: { necesarias: Map<Id, Necesarias>; calculo: CalculoEstructura; umbrales: Umbrales; onNota: (e: Evaluacion) => void; onEditar: (e: Evaluacion) => void; onAsignar: (e: Evaluacion, parte: string) => void }) {
  const unica = calculo.partes.length === 1;
  const notaDe = (i: ItemParte) => onNota(notaVigente(i));
  return (
    <>
      <div class="marcador">
        <strong class="marcador__titulo total">{calculo.total === null ? 'Todavía no hay notas cargadas' : <>Con lo cargado: <span class="marcador__nota">{formatearTotal(calculo.total, umbrales)}</span></>}</strong>
        {calculo.total !== null && <Medidor valor={calculo.total} marcas={[umbrales.regular, umbrales.promocion]} tono={calculo.total >= umbrales.promocion ? 'aprobada' : calculo.total >= umbrales.regular ? 'regular' : 'recursar'} />}
        <Nivel titulo="Para promocionar" r={calculo.promocion} />
        <Nivel titulo="Para regularizar" r={calculo.regular} />
      </div>
      {calculo.partes.map(p => <TarjetaParte key={p.parte.id} p={p} minimo={calculo.minimoParte} unica={unica} onNota={notaDe} onEditar={onEditar} necesarias={necesarias} />)}
      {calculo.sinParte.length > 0 && (
        <section class="parte parte--suelta" aria-label="Sin parte">
          <h3>Sin parte: no cuentan</h3>
          <ul class="items">
            {calculo.sinParte.map(e => (
              <li key={e.id} class="item">
                <span class="item__texto"><strong>{e.nombre}</strong><span class="fila__detalle">{e.nota === null ? 'sin nota' : formatearNota(e.nota)}</span></span>
                <Selector class="item__asignar" etiqueta={`Asignar ${e.nombre} a una parte`} valor="" onCambio={v => v && onAsignar(e, v)} opciones={[{ valor: '', etiqueta: 'Asignar a…' }, ...calculo.partes.map(p => ({ valor: p.parte.id, etiqueta: p.parte.nombre }))]} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
