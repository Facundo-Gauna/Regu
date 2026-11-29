// Recorrido de bienvenida: un paso por vez, se puede saltear y volver a ver desde Más.

import { useState } from 'preact/hooks';
import { PASOS_TUTORIAL } from '../vista/tutorial.ts';
import { Boton, Hoja } from './componentes.tsx';
import { guardarPrefs } from './store.ts';

export function Tutorial() {
  const [paso, setPaso] = useState(0);
  const p = PASOS_TUTORIAL[paso]!;
  const ultimo = paso === PASOS_TUTORIAL.length - 1;
  const cerrar = () => guardarPrefs({ tutorialVisto: true });
  return (
    <Hoja abierta titulo="Cómo se usa Regu" onCerrar={cerrar}>
      <div class="tutorial">
        <p class="tutorial__contador">{paso + 1} de {PASOS_TUTORIAL.length}</p>
        <h3 class="tutorial__titulo">{p.titulo}</h3>
        <p class="tutorial__texto">{p.texto}</p>
        <div class="tutorial__puntos" aria-hidden="true">
          {PASOS_TUTORIAL.map((_, i) => <span key={i} class={i === paso ? 'activo' : undefined} />)}
        </div>
        <div class="botonera">
          {paso > 0 && <Boton variante="texto" onClick={() => setPaso(paso - 1)}>Anterior</Boton>}
          <Boton variante="primario" onClick={() => (ultimo ? cerrar() : setPaso(paso + 1))}>{ultimo ? 'Listo' : 'Siguiente'}</Boton>
          {!ultimo && <Boton variante="texto" onClick={cerrar}>Saltear</Boton>}
        </div>
      </div>
    </Hoja>
  );
}
