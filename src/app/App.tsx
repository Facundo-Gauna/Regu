import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dejarPendiente, pendiente } from '../vista/enlace-notas.ts';
import { fechaCorta } from '../vista/formato.ts';
import { enlaces, parseRuta, pestaña, type Ruta } from '../vista/rutas.ts';
import { Aviso, Boton, Icono, Logo, type NombreIconoUi } from './componentes.tsx';
import { Cuestionario } from './cuestionario.tsx';
import { useModelo, useReferencia } from './modelo.ts';
import { BotonAyuda } from './ayuda.tsx';
import { Recorrido } from './tutorial.tsx';
import { Ajustes } from './pantallas/Ajustes.tsx';
import { Bienvenida } from './pantallas/Bienvenida.tsx';
import { Calendario } from './pantallas/Calendario.tsx';
import { Planificar } from './pantallas/Planificar.tsx';
import { Cargar } from './pantallas/Cargar.tsx';
import { Contanos } from './pantallas/Contanos.tsx';
import { Finales } from './pantallas/Finales.tsx';
import { Inicio } from './pantallas/Inicio.tsx';
import { Materia } from './pantallas/Materia.tsx';
import { Materias } from './pantallas/Materias.tsx';
import { Mas } from './pantallas/Mas.tsx';
import { Plan } from './pantallas/Plan.tsx';
import { Progreso } from './pantallas/Progreso.tsx';
import { Tramites } from './pantallas/Tramites.tsx';
import { Usar } from './pantallas/Usar.tsx';
import { aplicarActualizacionApp, cerrarDeshacer, descartarActualizacion, deshacer, guardarPrefs, registrarVisita, salirModoEjemplo, useStore } from './store.ts';

let primeraPantallaPintada = false;

/** Envuelve la pantalla actual: al cambiar de ruta  entra con un fundido corto; la primera pintada no anima. */
function Transicion({ children }: { children: ComponentChildren }) {
  const animar = useRef(primeraPantallaPintada).current;
  useEffect(() => { primeraPantallaPintada = true; }, []);
  return <div class={animar ? 'pantalla-entra' : undefined}>{children}</div>;
}

function useRuta(): Ruta {
  const [ruta, setRuta] = useState<Ruta>(() => parseRuta(location.hash));
  useEffect(() => {
    const alCambiar = () => setRuta(parseRuta(location.hash));
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);
  return ruta;
}

const PESTAÑAS: { clave: ReturnType<typeof pestaña>; href: string; icono: NombreIconoUi; etiqueta: string }[] = [
  { clave: 'inicio', href: enlaces.inicio(), icono: 'inicio', etiqueta: 'Inicio' },
  { clave: 'materias', href: enlaces.materias(), icono: 'materias', etiqueta: 'Materias' },
  { clave: 'plan', href: enlaces.plan(), icono: 'plan', etiqueta: 'Plan' },
  { clave: 'finales', href: enlaces.finales(), icono: 'finales', etiqueta: 'Finales' },
  { clave: 'mas', href: enlaces.mas(), icono: 'mas', etiqueta: 'Más' },
];

const TITULOS: Record<Ruta['nombre'], string> = {
  inicio: 'Inicio', materias: 'Materias', materia: 'Materia', plan: 'Plan', finales: 'Finales', calendario: 'Calendario', progreso: 'Progreso', planificar: 'Planificar', ajustes: 'Ajustes', usar: 'Te pasaron', mas: 'Más', cargar: 'Cargar nota', contanos: 'Contanos',
};

/** Cambia cuando cambia la pantalla: así entra con el fundido. */
function claveDePantalla(ruta: Ruta): string {
  if (ruta.nombre === 'materia') return `materia-${ruta.id}`;
  if (ruta.nombre === 'contanos' && ruta.preguntas) return 'preguntas';
  if (ruta.nombre === 'mas' && ruta.tramites) return 'tramites';
  return ruta.nombre;
}

function tituloDe(ruta: Ruta): string {
  return ruta.nombre === 'mas' && ruta.tramites ? 'Trámites' : TITULOS[ruta.nombre];
}

export function App() {
  const s = useStore();
  const ruta = useRuta();
  const m = useModelo();
  const referencia = useReferencia();

  // Tema. Antes de pintar, para que un tema guardado no parpadee en claro
  useLayoutEffect(() => {
    const t = s.prefs.tema ?? 'auto';
    if (t === 'auto') delete document.documentElement.dataset['tema'];
    else document.documentElement.dataset['tema'] = t;
    // La barra del sistema acompaña al encabezado del tema
    const cromo = getComputedStyle(document.documentElement).getPropertyValue('--cromo').trim();
    if (cromo) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cromo);
  }, [s.prefs.tema]);

  // Cada pantalla arranca arriba y actualiza el título de la pestaña
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = ruta.nombre === 'inicio' ? 'Regu' : `${tituloDe(ruta)} · Regu`;
  }, [ruta]);

  // Registra la visita de hoy (para el saludo de «volviste» en Inicio): al abrir con datos y si cambia el día
  const conPerfil = !s.cargando && !!s.datos && s.modo === 'normal';
  useEffect(() => {
    if (conPerfil) registrarVisita();
  }, [conPerfil, s.hoyReal]);

  // El recorrido de bienvenida arranca al llegar a Inicio sin haberlo visto, y sigue aunque cambie la pantalla
  const [enRecorrido, setEnRecorrido] = useState(false);
  const pideRecorrido = !s.cargando && !!s.datos && s.modo === 'normal' && !s.prefs.tutorialVisto;
  useEffect(() => {
    if (!pideRecorrido) setEnRecorrido(false);
    else if (ruta.nombre === 'inicio' && parseRuta(location.hash).nombre === 'inicio' && !pendiente()) setEnRecorrido(true); // no al irse de Inicio, ni si espera algo compartido
  }, [pideRecorrido, ruta]);

  // Sin perfil, lo que llegó por un enlace espera (lo que dure la pestaña) a que termine la bienvenida
  const sinPerfil = !s.cargando && !s.datos;
  useEffect(() => {
    if (sinPerfil && ruta.nombre === 'usar' && ruta.s) dejarPendiente(ruta.s);
  }, [sinPerfil, ruta]);
  // Vale para cualquier forma de terminarla: perfil nuevo, backup, Drive o el ejemplo
  const esperoPerfil = useRef(false);
  useEffect(() => {
    if (sinPerfil) esperoPerfil.current = true;
    else if (s.datos && esperoPerfil.current) {
      esperoPerfil.current = false;
      const guardado = pendiente();
      if (guardado) location.hash = enlaces.usar(guardado);
    }
  }, [sinPerfil, s.datos]);

  if (!referencia.ok) {
    return (
      <main class="pantalla-error">
        <Logo alto={32} />
        <Aviso tipo="error" titulo="Los datos del plan no son válidos">
          Regu no puede calcular con datos inconsistentes. Esto es un error de la app, no tuyo.
          <ul class="razones">{referencia.errores.slice(0, 10).map(e => <li key={e}>{e}</li>)}</ul>
        </Aviso>
      </main>
    );
  }
  if (s.cargando) {
    return (
      <main class="pantalla-carga" aria-busy="true">
        <Logo alto={40} />
      </main>
    );
  }
  if (s.errorCarga) {
    return (
      <main class="pantalla-error">
        <Logo alto={32} />
        <Aviso tipo="error" titulo="No se pudieron leer tus datos guardados">
          Los datos siguen en el dispositivo y no se tocaron. Pasá el error al desarrollador o restaurá un backup.
          <p class="fila__detalle">{s.errorCarga}</p>
        </Aviso>
      </main>
    );
  }
  if (!s.datos || !m) return <Bienvenida compartido={ruta.nombre === 'usar' && ruta.s ? ruta.s : pendiente()} />;

  const activa = pestaña(ruta);

  return (
    <div class="app">
      <header class="cabecera">
        <a href={enlaces.inicio()} class="cabecera__logo" aria-label="Regu, ir al inicio"><Logo alto={24} /></a>
        <span class="cabecera__titulo">{tituloDe(ruta)}</span>
        {(m.simulada || s.modo === 'ejemplo') && (
          <span class="cabecera__modos">
            {m.simulada && <span class="cabecera__modo cabecera__modo--fecha">Fecha simulada</span>}
            {s.modo === 'ejemplo' && <span class="cabecera__modo">Ejemplo</span>}
          </span>
        )}
        <BotonAyuda key={ruta.nombre} ruta={ruta.nombre} />
      </header>

      <nav class="nav" aria-label="Secciones">
        <a class="nav__logo" href={enlaces.inicio()} aria-label="Regu"><Logo alto={26} /></a>
        {PESTAÑAS.map(p => (
          <a key={p.clave} href={p.href} class={`nav__item${activa === p.clave ? ' nav__item--activo' : ''}`} aria-current={activa === p.clave ? 'page' : undefined}>
            <Icono nombre={p.icono} tam={22} />
            <span>{p.etiqueta}</span>
          </a>
        ))}
        <BotonAyuda key={ruta.nombre} ruta={ruta.nombre} texto="Ayuda" clase="nav__item nav__ayuda" />
      </nav>

      <main class="contenido">
        {s.modo === 'ejemplo' && (
          <div class="franja-ejemplo" role="status">
            <span>Datos de ejemplo: nada se guarda</span>
            <button type="button" class="enlace-boton" onClick={() => void salirModoEjemplo()}>Salir</button>
          </div>
        )}
        {m.simulada && (
          <div class="franja-ejemplo franja-fecha" role="status">
            <span>Fecha simulada: {fechaCorta(m.hoy)}. Todo se calcula para ese día.</span>
            <button type="button" class="enlace-boton" onClick={() => guardarPrefs({ fechaSimulada: null })}>Volver a hoy</button>
          </div>
        )}
        {s.errorGuardado && <Aviso tipo="error" titulo="No se pudieron guardar los cambios">{s.errorGuardado}. Descargá un backup desde Ajustes.</Aviso>}
        {s.errorOtraPestania && <Aviso tipo="error" titulo="No se pudo leer lo que guardó otra pestaña">Recargá la app antes de seguir, así no se pisan esos cambios. ({s.errorOtraPestania})</Aviso>}
        {s.actualizacionDisponible && (
          <Aviso tipo="info" titulo="Hay una versión nueva de Regu" accion={<div class="botonera"><Boton chico variante="primario" onClick={aplicarActualizacionApp}>Actualizar</Boton><Boton chico variante="texto" onClick={descartarActualizacion}>Después</Boton></div>}>
            Tus datos no se tocan.
          </Aviso>
        )}
        <Transicion key={claveDePantalla(ruta)}>
          {ruta.nombre === 'inicio' && <Inicio m={m} />}
          {ruta.nombre === 'materias' && <Materias m={m} filtro={ruta.filtro} />}
          {ruta.nombre === 'materia' && <Materia key={ruta.id} m={m} id={ruta.id} />}
          {ruta.nombre === 'plan' && <Plan m={m} inicial={ruta.seleccion} />}
          {ruta.nombre === 'finales' && <Finales m={m} />}
          {ruta.nombre === 'calendario' && <Calendario m={m} />}
          {ruta.nombre === 'progreso' && <Progreso m={m} />}
          {ruta.nombre === 'planificar' && <Planificar m={m} />}
          {ruta.nombre === 'ajustes' && <Ajustes m={m} />}
          {ruta.nombre === 'usar' && <Usar key={ruta.s} m={m} s={ruta.s} />}
          {ruta.nombre === 'mas' && !ruta.tramites && <Mas />}
          {ruta.nombre === 'mas' && ruta.tramites && <Tramites />}
          {ruta.nombre === 'contanos' && ruta.preguntas && <Cuestionario key={m.plan.id} m={m} />}
          {ruta.nombre === 'contanos' && !ruta.preguntas && <Contanos key={`${ruta.titulo}-${ruta.materiaId}-${ruta.dato}`} m={m} ruta={ruta} />}
          {ruta.nombre === 'cargar' && <Cargar key={`${ruta.materiaId}-${ruta.parte}-${ruta.evaluacionId}`} m={m} materiaId={ruta.materiaId} parte={ruta.parte} evaluacionId={ruta.evaluacionId} />}
        </Transicion>
      </main>
      {/* Siempre montada, para que se anuncie */}
      <div class="franja-deshacer" role="status">
        {s.deshacer && (
          <div class="franja-deshacer__caja">
            <span>{s.deshacer.texto}</span>
            <Boton chico variante="primario" onClick={deshacer}>Deshacer</Boton>
            <Boton chico variante="texto" onClick={cerrarDeshacer}>Cerrar</Boton>
          </div>
        )}
      </div>
      {enRecorrido && pideRecorrido && ruta.nombre !== 'usar' && <Recorrido materiaId={m.plan.materias[0]?.id ?? ''} ruta={ruta} />}
    </div>
  );
}
