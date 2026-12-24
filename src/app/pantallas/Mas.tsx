import { enlaces } from '../../vista/rutas.ts';
import { TOTAL_PASOS } from '../../vista/tutorial.ts';
import { Icono, type NombreIconoUi } from '../componentes.tsx';
import { guardarPrefs } from '../store.ts';

const OPCIONES: { href: string; icono: NombreIconoUi; titulo: string; detalle: string }[] = [
  { href: enlaces.calendario(), icono: 'calendario', titulo: 'Calendario', detalle: 'Cursado, turnos de final e inscripciones' },
  { href: enlaces.planificar(), icono: 'plan', titulo: 'Planificar', detalle: 'Qué pasa si aprobás o regularizás una materia' },
  { href: enlaces.progreso(), icono: 'progreso', titulo: 'Progreso', detalle: 'Promedios, títulos, electivas y requisitos' },
  { href: enlaces.tramites(), icono: 'materias', titulo: 'Trámites', detalle: 'Qué formulario de la facultad usar en cada caso' },
  { href: enlaces.contanos(), icono: 'editar', titulo: 'Contanos', detalle: 'Un problema, una idea o darnos una mano' },
  { href: enlaces.ajustes(), icono: 'ajustes', titulo: 'Ajustes', detalle: 'Backup, tema, fecha y datos de referencia' },
];

export function Mas() {
  return (
    <div class="pagina">
      <h1 class="pagina__titulo">Más</h1>
      <ul class="lista">
        {OPCIONES.map(o => (
          <li key={o.href}>
            <a class="fila fila--menu" href={o.href}>
              <Icono nombre={o.icono} tam={24} />
              <span class="fila__principal">
                <span class="fila__nombre">{o.titulo}</span>
                <span class="fila__detalle">{o.detalle}</span>
              </span>
              <Icono nombre="der" />
            </a>
          </li>
        ))}
        <li>
          <a class="fila fila--menu" href={enlaces.inicio()} onClick={() => guardarPrefs({ tutorialVisto: false })}>
            <Icono nombre="ayuda" tam={24} />
            <span class="fila__principal">
              <span class="fila__nombre">Cómo se usa</span>
              <span class="fila__detalle">{`Un paseo por la app, en ${TOTAL_PASOS} pasos`}</span>
            </span>
            <Icono nombre="der" />
          </a>
        </li>
      </ul>
    </div>
  );
}
