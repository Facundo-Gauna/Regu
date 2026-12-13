// Cursar con otra carrera (S6): «Dónde se puede cursar» en la materia y las sugerencias del próximo cuatrimestre en
// Planificar. Solo muestra: no guarda con qué carrera la cursás. Las correlativas son siempre las de la carrera propia (L9).

import { useMemo } from 'preact/hooks';
import { carreraPropia, correlativasPropias, mostrarDondeCursar, ofertaProximoCuatrimestre, opcionesParaCursar, textoHorario, textoOpcion, textoSugerencia } from '../vista/oferta.ts';
import { enlaces } from '../vista/rutas.ts';
import { Seccion } from './componentes.tsx';
import type { Modelo } from './modelo.ts';
import { referenciaDePlan } from './registro-planes.ts';
import './estilos-oferta.css';

/** La oferta del plan activo; los planes sin oferta no muestran nada de cursar con otra carrera. */
const ofertaDe = (m: Modelo) => {
  const r = referenciaDePlan(m.plan.id);
  return r.ok ? r.oferta : null;
};

/** «Dónde se puede cursar»: solo si otra carrera la dicta y todavía te falta cursarla. */
export function DondeCursar({ m, id }: { m: Modelo; id: string }) {
  const item = m.items.find(i => i.id === id);
  const opciones = useMemo(() => opcionesParaCursar(id, m.plan, ofertaDe(m)), [id, m.plan]);
  if (!item || !mostrarDondeCursar(item.resumen.estado.estado, opciones)) return null;
  return (
    <Seccion titulo="Dónde se puede cursar">
      <ul class="oferta__lista">
        {opciones.map(o => (
          <li key={o.carrera} class={`oferta__opcion${o.propia ? ' oferta__opcion--propia' : ''}`}>
            <strong>{textoOpcion(o)}</strong>
            <span class="fila__detalle">{textoHorario(o.horarios)}</span>
          </li>
        ))}
      </ul>
      <p class="oferta__nota">{correlativasPropias(carreraPropia(m.plan))}</p>
    </Seccion>
  );
}

/** Lo que podrías adelantar el próximo cuatrimestre con otra carrera. No aparece si no hay nada. */
export function SugerenciasOferta({ m }: { m: Modelo }) {
  const r = useMemo(() => ofertaProximoCuatrimestre({ items: m.items, cal: m.cal, hoy: m.hoy, oferta: ofertaDe(m) }), [m]);
  if (!r.proximo || r.sugerencias.length === 0) return null;
  return (
    <Seccion titulo={`Con otra carrera en el ${r.proximo.cuatrimestre} ${r.proximo.ciclo}`}>
      <ul class="oferta__lista">
        {r.sugerencias.map(s => (
          <li key={`${s.materiaId}-${s.carrera}`} class="oferta__opcion">
            <a class="fila__nombre" href={enlaces.materia(s.materiaId)}>{textoSugerencia(s)}</a>
            <span class="fila__detalle">{textoHorario(s.horarios)}</span>
          </li>
        ))}
      </ul>
      <p class="oferta__nota">{correlativasPropias(carreraPropia(m.plan))}</p>
    </Seccion>
  );
}
