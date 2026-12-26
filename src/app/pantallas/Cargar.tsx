// Carga rápida: materia en curso → evaluación → nota. Es adonde llevan el atajo del ícono y los accesos de Inicio.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { Evaluacion } from '../../motor/index.ts';
import { evaluacionPedida } from '../../vista/evaluaciones-agenda.ts';
import { leerPorcentaje, porcentajeDeParte } from '../../vista/estructura.ts';
import { NO_SE_PUDO } from '../../vista/evaluacion.ts';
import { cargada, originalDe, textoValor } from '../../vista/opciones.ts';
import { resumenCursada } from '../../vista/resumen-cursada.ts';
import { enlaces } from '../../vista/rutas.ts';
import { enCurso } from '../../vista/materias.ts';
import { Aviso, Boton, Campo, Hoja, Icono, Vacio } from '../componentes.tsx';
import { CargarValor, TarjetaParte, TecladoNota, FilaItem, notaVigente } from '../estructura.tsx';
import { CampoPorcentaje, FALTA_PORCENTAJE, guardarEvaluacion, idNuevo } from '../formulario-evaluacion.tsx';
import type { Modelo } from '../modelo.ts';
import { reglaDe } from '../seguimiento-cursada.tsx';
import { guardarPrefs, useStore } from '../store.ts';

export function Cargar({ m, materiaId, parte, evaluacionId }: { m: Modelo; materiaId?: string; parte?: string; evaluacionId?: string }) {
  const { prefs } = useStore();
  const [elegida, setElegida] = useState<Evaluacion | null>(null);
  const [nueva, setNueva] = useState<{ nombre: string; parte?: string; peso: string; error?: string } | null>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const materias = enCurso(m.items);
  const actual = materias.find(x => x.item.id === materiaId);
  const titulo = useRef<HTMLHeadingElement>(null);

  // Llegando desde «Cargar» de una evaluación, se abre su hoja. El foco va antes al título: ahí vuelve al cerrarla
  useEffect(() => {
    const pedida = actual && evaluacionPedida(actual.cursada, evaluacionId);
    if (!pedida) return;
    titulo.current?.focus({ preventScroll: true });
    setElegida(pedida);
  }, []);

  if (!actual) {
    return (
      <div class="pagina">
        <h1 class="pagina__titulo">Cargar nota</h1>
        {materias.length === 0 ? (
          <Vacio icono="materias" titulo="No tenés materias en curso">
            <a href={enlaces.materias()}>Marcá una como «cursando»</a> y vas a poder cargarle notas.
          </Vacio>
        ) : (
          <ul class="lista">
            {materias.map(({ item }) => (
              <li key={item.id}>
                <a class="fila" href={enlaces.cargar(item.id)}>
                  <span class="fila__principal"><span class="fila__nombre">{item.nombre}</span></span>
                  <Icono nombre="der" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const { item, cursada } = actual;
  // Las mismas cuentas que la materia
  const { s, calculo, conteo } = resumenCursada(cursada, reglaDe(item.id, cursada.ciclo), item.id);
  const partes = calculo?.partes.filter(p => !parte || p.parte.id === parte) ?? [];
  // Un acceso a una parte que ya no existe muestra la materia entera
  const visibles = calculo && !partes.length ? calculo.partes : partes;
  const accesos = prefs.accesos ?? [];
  const clave = parte && calculo?.partes.some(p => p.parte.id === parte) ? parte : undefined;
  const fijado = accesos.some(a => a.materiaId === item.id && a.parte === clave);
  const fijar = () =>
    guardarPrefs({ accesos: fijado ? accesos.filter(a => !(a.materiaId === item.id && a.parte === clave)) : [...accesos, { materiaId: item.id, ...(clave ? { parte: clave } : {}) }] });

  const porcentaje = porcentajeDeParte(cursada.evaluaciones ?? [], nueva?.parte ?? '');

  const elegir = (e: Evaluacion) => {
    setError('');
    setElegida(e);
  };

  const guardar = (ev: Evaluacion) => {
    // Poner la nota en una casilla vacía no necesita «Deshacer»; cambiar una ya cargada, sí
    const anterior = cursada.evaluaciones?.find(x => x.id === ev.id);
    if (!guardarEvaluacion(item.id, cursada.id, ev, anterior && cargada(anterior) ? anterior : undefined)) {
      if (nueva) setNueva({ ...nueva, error: NO_SE_PUDO });
      else setError(NO_SE_PUDO);
      return;
    }
    setAviso(cargada(ev) ? `${ev.nombre}: ${textoValor(ev)} guardado` : `${ev.nombre}: ${ev.conceptual ? 'sin resultado' : 'sin nota'}`);
    setElegida(null);
    setNueva(null);
  };

  const guardarNueva = (nota: number | null) => {
    if (!nueva) return;
    const peso = porcentaje.pide ? leerPorcentaje(nueva.peso) : null;
    if (porcentaje.pide && peso === null) return setNueva({ ...nueva, error: FALTA_PORCENTAJE });
    guardar({ id: idNuevo(), nombre: nueva.nombre.trim() || 'Nota', tipo: 'otra', nota, ...(nueva.parte ? { parte: nueva.parte } : {}), ...(peso !== null ? { peso } : {}) });
  };

  const agregar = (idParte?: string) => (
    <Boton chico onClick={() => setNueva({ nombre: `Nota ${(cursada.evaluaciones?.length ?? 0) + 1}`, peso: '', ...(idParte ? { parte: idParte } : {}) })}>
      <Icono nombre="agregar" tam={16} /> Nueva nota
    </Boton>
  );

  return (
    <div class="pagina">
      <a class="volver" href={enlaces.cargar()}><Icono nombre="izq" tam={16} /> Otra materia</a>
      <h1 class="pagina__titulo" ref={titulo} tabIndex={-1}>{item.nombre}</h1>
      <p class="cargar__aviso" role="status">{aviso}</p>

      {calculo ? (
        <>
          {visibles.map(p => (
            <TarjetaParte key={p.parte.id} p={p} minimo={calculo.minimoParte} unica={calculo.partes.length === 1} onNota={i => elegir(notaVigente(i))} accion={agregar(p.parte.id)} />
          ))}
          {clave && calculo.partes.length > 1 && <a class="enlace-seccion" href={enlaces.cargar(item.id)}>Ver todas las partes</a>}
          {!clave && calculo.partes.length > 1 && (
            <div class="botonera">
              {calculo.partes.map(p => <a key={p.parte.id} class="boton boton--chico" href={enlaces.cargar(item.id, p.parte.id)}>Solo {p.parte.nombre}</a>)}
            </div>
          )}
        </>
      ) : (
        <div class="parte">
          <ul class="items">
            {s.filas.map(f => (
              <FilaItem key={f.evaluacion.id} item={{ evaluacion: f.evaluacion, nota: f.evaluacion.nota, fraccion: 0, ...(conteo.get(f.evaluacion.id)?.cuenta === false ? { noCuenta: conteo.get(f.evaluacion.id)! } : {}) }} original={originalDe(f.evaluacion, cursada.evaluaciones ?? [])} minimo={s.umbrales.regular} onNota={() => elegir(f.evaluacion)} />
            ))}
          </ul>
          {agregar()}
        </div>
      )}

      <div class="botonera">
        <Boton onClick={fijar} aria-pressed={fijado}>{fijado ? 'Quitar de Inicio' : 'Fijar en Inicio'}</Boton>
        <a class="enlace-seccion" href={enlaces.materia(item.id)}>Ver la materia <Icono nombre="der" tam={14} /></a>
      </div>

      <Hoja abierta={elegida !== null} titulo={elegida?.nombre ?? ''} onCerrar={() => setElegida(null)}>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {elegida && <CargarValor e={elegida} onElegir={guardar} />}
      </Hoja>
      <Hoja abierta={nueva !== null} titulo="Nueva nota" onCerrar={() => setNueva(null)}>
        {nueva && (
          <>
            <Campo etiqueta="Nombre"><input type="text" value={nueva.nombre} onInput={e => setNueva({ ...nueva, nombre: e.currentTarget.value })} /></Campo>
            {porcentaje.pide && <CampoPorcentaje valor={nueva.peso} otras={porcentaje.otras} onCambio={peso => setNueva({ nombre: nueva.nombre, peso, ...(nueva.parte ? { parte: nueva.parte } : {}) })} />}
            {nueva.error && <Aviso tipo="error">{nueva.error}</Aviso>}
            <TecladoNota actual={null} onElegir={guardarNueva} />
          </>
        )}
      </Hoja>
    </div>
  );
}

/** Los accesos fijados, en Inicio. Los que quedaron sin materia en curso no se muestran. */
export function AccesosRapidos({ m, ocultarVacio = false }: { m: Modelo; ocultarVacio?: boolean }) {
  const { prefs } = useStore();
  const materias = enCurso(m.items);
  if (!materias.length) return null;
  const accesos = (prefs.accesos ?? []).flatMap(a => {
    const x = materias.find(y => y.item.id === a.materiaId);
    if (!x) return [];
    const parte = x.cursada.estructura?.partes.find(p => p.id === a.parte);
    if (a.parte && !parte) return [];
    return [{ href: enlaces.cargar(a.materiaId, a.parte), nombre: x.item.nombre, parte: parte?.nombre }];
  });
  // Si la tarjeta de «lo próximo» ya ofrece cargar notas y no hay accesos fijados, no se repite
  if (!accesos.length && ocultarVacio) return null;
  return (
    <section class="seccion">
      <div class="seccion__cab">
        <h2 class="seccion__titulo">Cargar nota</h2>
        <a class="enlace-seccion" href={enlaces.cargar()}>{accesos.length ? 'Otra' : 'Elegir materia'} <Icono nombre="der" tam={14} /></a>
      </div>
      {accesos.length > 0 && (
        <ul class="accesos">
          {accesos.map(a => (
            <li key={a.href}>
              <a class="acceso" href={a.href}>
                <Icono nombre="agregar" tam={18} />
                <strong>{a.nombre}</strong>
                {a.parte && <span class="fila__detalle">{a.parte}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
