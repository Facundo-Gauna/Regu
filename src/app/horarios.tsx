// Horario de una cursada: días y horas cargados a mano, y el aviso cuando dos cursadas vigentes se pisan.

import { useState } from 'preact/hooks';
import type { Cursada, DiaSemana, FranjaHoraria } from '../motor/index.ts';
import * as A from '../datos/acciones.ts';
import { DIAS, ordenarFranjas, textoFranja, textoSuperposicion, validarFranja, type Superposicion } from '../vista/horarios.ts';
import { enlaces } from '../vista/rutas.ts';
import { Aviso, Boton, Icono } from './componentes.tsx';
import { actualizar } from './store.ts';

/** «Lun 18:00–20:00 · Jue 18:00–20:00», o null sin horario. */
export function resumenHorario(c: Cursada): string | null {
  return c.horarios?.length ? ordenarFranjas(c.horarios).map(textoFranja).join(' · ') : null;
}

/** Carga y edición del horario semanal de una cursada. Cada fila es un día con su hora de inicio y de fin. */
export function FormHorarios({ materiaId, cursada, onListo }: { materiaId: string; cursada: Cursada; onListo: () => void }) {
  const [filas, setFilas] = useState<FranjaHoraria[]>(cursada.horarios?.length ? ordenarFranjas(cursada.horarios) : [{ dia: 'lun', inicio: '', fin: '' }]);
  const [error, setError] = useState('');
  const cambiar = (i: number, cambio: Partial<FranjaHoraria>) => {
    setFilas(fs => fs.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
    setError('');
  };

  const guardar = (e: Event) => {
    e.preventDefault();
    // Una fila sin horas se ignora: es la que se agregó y no se usó
    const usadas = filas.filter(f => f.inicio || f.fin);
    for (const [i, f] of usadas.entries()) {
      const motivo = validarFranja(f);
      if (motivo) return setError(usadas.length > 1 ? `Fila ${i + 1}: ${motivo.charAt(0).toLowerCase()}${motivo.slice(1)}.` : `${motivo}.`);
    }
    actualizar(d => A.fijarHorarios(d, materiaId, cursada.id, usadas));
    onListo();
  };

  return (
    <form class="formulario" onSubmit={guardar}>
      <p class="nota-ayuda">Copialo de autogestión o del aula. Sirve para avisarte si dos materias se pisan.</p>
      <ul class="franjas">
        {filas.map((f, i) => (
          <li key={i} class="franja">
            <select aria-label={`Día ${i + 1}`} value={f.dia} onChange={e => cambiar(i, { dia: e.currentTarget.value as DiaSemana })}>
              {DIAS.map(d => <option key={d.valor} value={d.valor}>{d.corto}</option>)}
            </select>
            <input type="time" aria-label={`Desde (fila ${i + 1})`} value={f.inicio} onInput={e => cambiar(i, { inicio: e.currentTarget.value })} />
            <input type="time" aria-label={`Hasta (fila ${i + 1})`} value={f.fin} onInput={e => cambiar(i, { fin: e.currentTarget.value })} />
            <Boton chico variante="texto" aria-label={`Quitar fila ${i + 1}`} onClick={() => { setFilas(fs => fs.filter((_, j) => j !== i)); setError(''); }}>
              <Icono nombre="borrar" tam={16} />
            </Boton>
          </li>
        ))}
      </ul>
      <div>
        <Boton chico onClick={() => setFilas(fs => [...fs, { dia: fs.at(-1)?.dia ?? 'lun', inicio: '', fin: '' }])}><Icono nombre="agregar" tam={16} /> Agregar día</Boton>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" variante="primario">Guardar horario</Boton>
    </form>
  );
}

/** Aviso de Inicio y Planificar: qué materias se pisan, qué día y a qué hora. No dice qué hacer: decide la persona. */
export function AvisoSuperposicion({ lista }: { lista: Superposicion[] }) {
  if (!lista.length) return null;
  return (
    <Aviso tipo="alerta" titulo={lista.length === 1 ? 'Dos materias se pisan' : 'Hay materias que se pisan'}>
      <ul class="lista-avisos">
        {lista.map(s => (
          <li key={`${s.a.materiaId}-${s.b.materiaId}-${s.dia}-${s.inicio}`}>
            {textoSuperposicion(s)} <a href={enlaces.materia(s.a.materiaId)}>Ver horario</a>
          </li>
        ))}
      </ul>
      <p>Según los horarios que cargaste. Revisalos con autogestión.</p>
    </Aviso>
  );
}
