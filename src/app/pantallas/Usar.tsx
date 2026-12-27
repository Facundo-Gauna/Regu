// Lo que llega por un enlace: se muestra, y recién al elegir una materia se abre el editor de siempre con el borrador.
// Nada se guarda hasta «Guardar».

import { useEffect, useMemo, useState } from 'preact/hooks';
import * as A from '../../datos/acciones.ts';
import { borradorDe, motivoEnlace } from '../../vista/editor-notas.ts';
import { leerEnlace, olvidarPendiente, partidaDeEnlace, sistemaDeEnlace, type Compartido } from '../../vista/enlace-notas.ts';
import { NO_SE_PUDO } from '../../vista/evaluacion.ts';
import { enlaces } from '../../vista/rutas.ts';
import { ComoSeCalifica } from '../compartido.tsx';
import { Aviso, Boton, Campo, Hoja, Vacio } from '../componentes.tsx';
import { EditorNotas } from '../editor-notas.tsx';
import { idNuevo } from '../formulario-evaluacion.tsx';
import type { Modelo } from '../modelo.ts';
import { reglaDe } from '../seguimiento-cursada.tsx';
import { Selector } from '../selector.tsx';
import { actualizar } from '../store.ts';

function GuardarEnSistemas({ x }: { x: Compartido }) {
  const [estado, setEstado] = useState<'sin' | 'guardado' | 'error'>('sin');
  const sistema = sistemaDeEnlace(x, idNuevo());
  if (!sistema) return null;
  const guardar = () => setEstado(actualizar(d => A.guardarSistemaNotas(d, sistema)) ? 'guardado' : 'error');
  const sinMinimo = x.minimoParte !== undefined || x.sinMinimo ? ' La nota mínima por parte no se guarda ahí.' : '';
  return (
    <>
      {estado === 'guardado'
        ? <Aviso tipo="ok">Guardado en «Tus sistemas» como «{sistema.nombre}».{sinMinimo}</Aviso>
        : <Boton onClick={guardar}>Guardar en Tus sistemas</Boton>}
      {estado === 'error' && <Aviso tipo="error">{NO_SE_PUDO}</Aviso>}
    </>
  );
}

function Recibido({ m, x }: { m: Modelo; x: Compartido }) {
  const propia = m.items.find(i => i.id === x.materiaId);
  const [elegida, setElegida] = useState('');
  const [abierta, setAbierta] = useState(false);
  // Cada materia en curso, con lo que se aplicaría ahí y, si no se puede, por qué
  const enCurso = m.items.flatMap(i => {
    const cursada = i.resumen.estado.estado === 'cursando' ? i.resumen.estado.cursadaVigente : undefined;
    if (!cursada) return [];
    const regla = reglaDe(i.id, cursada.ciclo);
    const partida = partidaDeEnlace(x, i.id === x.materiaId ? regla : undefined, i.id);
    return [{ id: i.id, nombre: i.nombre, cursada, regla, partida, motivo: motivoEnlace(borradorDe(cursada), cursada, partida) }];
  });
  // Primero una que lo pueda usar: la del enlace, o cualquiera
  const usables = enCurso.filter(i => !i.motivo);
  const item = enCurso.find(i => i.id === elegida) ?? usables.find(i => i.id === x.materiaId) ?? usables[0] ?? enCurso.find(i => i.id === x.materiaId) ?? enCurso[0];

  return (
    <>
      <h1 class="pagina__titulo">Cómo se califica {x.nombre}</h1>
      <Aviso tipo="alerta">Lo armó otra persona: confirmalo con tu cátedra. No trae notas de nadie.</Aviso>
      <ComoSeCalifica x={x} />
      <div class="formulario">
        {enCurso.length ? (
          <>
            <Campo etiqueta="¿En qué materia lo usás?">
              <Selector valor={item!.id} onCambio={setElegida} opciones={enCurso.map(i => ({ valor: i.id, etiqueta: i.nombre }))} />
            </Campo>
            {item!.motivo && <Aviso tipo="alerta">{item!.motivo} Acá no se puede usar.</Aviso>}
            <Boton variante="primario" disabled={!!item!.motivo} onClick={() => setAbierta(true)}>Ver cómo queda</Boton>
          </>
        ) : (
          <p>
            Para usarlo tenés que estar cursando la materia.{' '}
            {propia ? <a href={enlaces.materia(propia.id)}>Marcá que estás cursando {propia.nombre}</a> : <a href={enlaces.materias()}>Ir a Materias</a>} y volvé a abrir el enlace.
          </p>
        )}
        <GuardarEnSistemas x={x} />
      </div>
      <Hoja abierta={abierta && !!item} titulo="Personalizar mis notas" onCerrar={() => setAbierta(false)}>
        {item && (
          <EditorNotas key={JSON.stringify(item.cursada)} m={m} materiaId={item.id} cursada={item.cursada} regla={item.regla} inicio="evaluaciones"
            llegada={item.partida}
            onListo={() => location.replace(enlaces.materia(item.id))} />
        )}
      </Hoja>
    </>
  );
}

export function Usar({ m, s }: { m: Modelo; s: string }) {
  const leido = useMemo(() => leerEnlace(s), [s]);
  useEffect(olvidarPendiente, [s]);
  return (
    <div class="pagina">
      {leido.ok ? <Recibido m={m} x={leido.compartido} /> : (
        <Vacio icono="alerta" titulo={leido.error}>
          <a href={enlaces.inicio()}>Ir a Inicio</a>
        </Vacio>
      )}
    </div>
  );
}
