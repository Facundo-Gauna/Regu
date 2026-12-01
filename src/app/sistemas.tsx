// Elegir un sistema de notas para una cursada (uno común o uno propio) y guardar el de una materia para reutilizarlo.

import { useState } from 'preact/hooks';
import type { Cursada, SistemaNotas } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';
import { SISTEMAS_GENERICOS, describirCriterio, sistemaDeCursada } from '../vista/sistemas.ts';
import { Aviso, Boton, Campo, Icono } from './componentes.tsx';
import { idNuevo } from './formulario-evaluacion.tsx';
import type { Modelo } from './modelo.ts';
import { actualizar } from './store.ts';

function Opcion({ s, onUsar, onBorrar }: { s: SistemaNotas; onUsar: () => void; onBorrar?: () => void }) {
  const [borrando, setBorrando] = useState(false);
  return (
    <li class="sistema">
      <button type="button" class="sistema__usar" onClick={onUsar}>
        <strong>{s.nombre}</strong>
        <span class="fila__detalle">{s.evaluaciones.map(e => e.nombre).join(', ')}</span>
        <span class="fila__detalle">{describirCriterio(s.criterio)}</span>
      </button>
      {onBorrar && (
        <Boton chico variante={borrando ? 'peligro' : 'texto'} aria-label={borrando ? `Confirmar: borrar ${s.nombre}` : `Borrar ${s.nombre}`} onClick={() => (borrando ? onBorrar() : setBorrando(true))}>
          {borrando ? '¿Borrar?' : <Icono nombre="borrar" tam={16} />}
        </Boton>
      )}
    </li>
  );
}

export function FormSistema({ m, materiaId, cursada, onListo, onAMano }: { m: Modelo; materiaId: string; cursada: Cursada; onListo: () => void; onAMano: () => void }) {
  const propios = m.datos.sistemasNotas ?? [];
  const nombreMateria = m.items.find(i => i.id === materiaId)?.nombre ?? '';
  const [nombre, setNombre] = useState(`Como ${nombreMateria}`);
  const [guardado, setGuardado] = useState('');
  const usar = (s: SistemaNotas) => {
    actualizar(d => A.usarSistemaNotas(d, materiaId, cursada.id, s, idNuevo));
    onListo();
  };
  const guardar = (e: Event) => {
    e.preventDefault();
    const s = sistemaDeCursada(cursada, nombre || nombreMateria, idNuevo());
    if (!s) return;
    actualizar(d => A.guardarSistemaNotas(d, s));
    setGuardado(s.nombre);
  };

  return (
    <div class="formulario">
      <p class="nota-ayuda">Elegí uno y se arman las notas. Las que ya cargaste no se pierden.</p>
      {propios.length > 0 && (
        <>
          <h3 class="sistemas__titulo">Tus sistemas</h3>
          <ul class="sistemas">{propios.map(s => <Opcion key={s.id} s={s} onUsar={() => usar(s)} onBorrar={() => actualizar(d => A.quitarSistemaNotas(d, s.id))} />)}</ul>
        </>
      )}
      <h3 class="sistemas__titulo">Comunes</h3>
      <ul class="sistemas">{SISTEMAS_GENERICOS.map(s => <Opcion key={s.id} s={s} onUsar={() => usar(s)} />)}</ul>
      <Boton variante="texto" onClick={onAMano}><Icono nombre="editar" tam={16} /> Ninguno sirve: armarlo a mano</Boton>
      {cursada.criterio && (
        <form class="formulario sistemas__guardar" onSubmit={guardar}>
          <h3 class="sistemas__titulo">Guardar el de esta materia</h3>
          <Campo etiqueta="Nombre" ayuda="Queda en «Tus sistemas» para usarlo en otras materias.">
            <input type="text" value={nombre} onInput={e => setNombre(e.currentTarget.value)} maxLength={80} />
          </Campo>
          {guardado ? <Aviso tipo="ok">Guardado: «{guardado}».</Aviso> : <Boton type="submit">Guardar sistema</Boton>}
        </form>
      )}
    </div>
  );
}
