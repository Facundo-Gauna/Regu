// Un mes en grilla, como el calendario de la facultad. Lo usan Finales (solo turnos) y Calendario (todo el año académico).

import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { armarMes, moverMes, type Dia, type MarcaDia, type VistaMes } from '../vista/mes.ts';
import { fechaLista, rangoLista } from '../vista/formato.ts';
import { Icono } from './componentes.tsx';
import type { Modelo } from './modelo.ts';

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const NOMBRE_MARCA: Record<MarcaDia, string> = {
  clases: 'Clases', receso: 'Receso', 'inscripcion-cursado': 'Inscripción a cursar', evento: 'Evento',
  examen: 'Examen', 'mesas-moviles': 'Mesas móviles', inscripcion: 'Inscripción a final', feriado: 'Feriado',
};
const LEYENDA: Record<VistaMes, MarcaDia[]> = {
  finales: ['examen', 'inscripcion', 'mesas-moviles', 'feriado'],
  academico: ['clases', 'examen', 'inscripcion-cursado', 'inscripcion', 'receso', 'evento', 'feriado'],
};

/** Grilla de un mes con flechas, leyenda y el detalle del día tocado. `extra` agrega texto al detalle (por ejemplo, qué podés rendir). */
export function GrillaMes({ m, vista, inicial, extra }: { m: Modelo; vista: VistaMes; inicial: string; extra?: (d: Dia) => ComponentChildren }) {
  const [clave, setClave] = useState(inicial);
  const [elegido, setElegido] = useState<Dia | null>(null);
  const mes = armarMes(m.cal, clave, m.hoy, vista);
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
        {LEYENDA[vista].map(x => <span key={x}><i class={`mes__punto mes__dia--${x}`} /> {NOMBRE_MARCA[x]}</span>)}
      </div>
      {elegido && (
        <div class="mes__detalle" aria-live="polite">
          <strong>{fechaLista(elegido.fecha, m.hoy)}</strong>
          {elegido.feriado && <span class="fila__detalle">Feriado: {elegido.feriado}</span>}
          {elegido.eventos.map(e => (
            <span key={e.clave} class="fila__detalle">{e.titulo}: {rangoLista(e.desde, e.hasta, m.hoy)}{e.detalle ? ` · ${e.detalle}` : ''}</span>
          ))}
          {extra?.(elegido)}
          {!elegido.eventos.length && !elegido.feriado && <span class="fila__detalle">{vista === 'finales' ? 'Sin exámenes ni inscripciones.' : 'Nada marcado este día.'}</span>}
        </div>
      )}
    </div>
  );
}
