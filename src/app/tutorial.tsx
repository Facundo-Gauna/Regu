// Recorrido de bienvenida sobre la app real: lleva a cada pantalla, resalta una parte y explica en una línea.
// No obliga a nada: se avanza con «Siguiente», se saltea con «Saltear» o Escape, y se vuelve a ver desde Más.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { enlaces, parseRuta, type Ruta } from '../vista/rutas.ts';
import { pasosRecorrido, ubicarTarjeta } from '../vista/tutorial.ts';
import { Boton } from './componentes.tsx';
import { guardarPrefs } from './store.ts';

/** Cuánto se espera a que aparezca lo que hay que resaltar; después la tarjeta se muestra sola. */
const ESPERA_MS = 2500;
/** Aire alrededor de lo resaltado. */
const AIRE = 6;

interface Caja { top: number; left: number; width: number; height: number }

/** El primero que coincide y se ve. Un selector que el navegador no entiende cuenta como «no está». */
function hallarVisible(selector: string): HTMLElement | null {
  try {
    return [...document.querySelectorAll<HTMLElement>(selector)].find(e => e.getClientRects().length > 0) ?? null;
  } catch {
    return null;
  }
}

const mismaRuta = (a: Ruta, b: Ruta) => JSON.stringify(a) === JSON.stringify(b);
const moverse = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export function Recorrido({ materiaId, ruta }: { materiaId: string; ruta: Ruta }) {
  const pasos = useMemo(() => pasosRecorrido(materiaId), [materiaId]);
  const [paso, setPaso] = useState(0);
  const [objetivo, setObjetivo] = useState<HTMLElement | null>(null);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [arriba, setArriba] = useState<number | null>(null);
  const tarjeta = useRef<HTMLDivElement>(null);
  const p = pasos[paso]!;
  const ultimo = paso === pasos.length - 1;
  const enPantalla = mismaRuta(ruta, parseRuta(p.ruta));

  const terminar = () => {
    guardarPrefs({ tutorialVisto: true });
    if (parseRuta(location.hash).nombre !== 'inicio') location.hash = enlaces.inicio();
  };

  // Cada paso: ir a su pantalla (el primero arranca donde está, en Inicio). El foco pasa a la tarjeta
  const primero = useRef(true);
  useEffect(() => {
    if (!primero.current && !mismaRuta(parseRuta(location.hash), parseRuta(p.ruta))) location.hash = p.ruta;
    primero.current = false;
    tarjeta.current?.focus({ preventScroll: true });
  }, [paso]);

  // Ya en la pantalla del paso: esperar lo que hay que resaltar (con tope) y llevarlo a la vista
  useEffect(() => {
    setObjetivo(null);
    if (!enPantalla) return;
    let vivo = true;
    const t0 = performance.now();
    const buscar = () => {
      if (!vivo) return;
      const el = hallarVisible(p.selector);
      if (el) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: moverse() });
        setObjetivo(el);
      } else if (performance.now() - t0 < ESPERA_MS) setTimeout(buscar, 50);
    };
    // Después de que la pantalla nueva se dibuje y vuelva arriba
    const t = setTimeout(buscar, 50);
    return () => { vivo = false; clearTimeout(t); };
  }, [paso, enPantalla]);

  // Seguir lo resaltado mientras se desplaza la pantalla o cambia de tamaño; la tarjeta se ubica donde no lo tape
  useEffect(() => {
    let cuadro = 0;
    let anterior = '';
    const medir = () => {
      let el = objetivo;
      if (el && !el.isConnected) el = hallarVisible(p.selector);
      const r = el?.getBoundingClientRect();
      // El recorte no sale de la pantalla: así el anillo se ve entero también en lo que toca un borde (el «?»)
      const W = document.documentElement.clientWidth, H = window.innerHeight;
      const caja = r && r.width > 0 && {
        top: Math.max(r.top - AIRE, AIRE), left: Math.max(r.left - AIRE, AIRE),
        right: Math.min(r.right + AIRE, W - AIRE), bottom: Math.min(r.bottom + AIRE, H - AIRE),
      };
      const c = caja && caja.right > caja.left && caja.bottom > caja.top
        ? { top: caja.top, left: caja.left, width: caja.right - caja.left, height: caja.bottom - caja.top } : null;
      const alto = tarjeta.current?.offsetHeight ?? 0;
      const y = ubicarTarjeta(c && { top: c.top, bottom: c.top + c.height }, alto, window.innerHeight);
      const firma = JSON.stringify([c, y]);
      if (firma !== anterior) {
        anterior = firma;
        setCaja(c);
        setArriba(alto ? y : null);
      }
      cuadro = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo]);

  // Escape saltea, salvo que haya una hoja abierta encima (esa se cierra sola)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) terminar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  return (
    <div class="recorrido">
      {caja && <div class="recorrido__foco" aria-hidden="true" style={{ top: `${caja.top}px`, left: `${caja.left}px`, width: `${caja.width}px`, height: `${caja.height}px` }} />}
      <div ref={tarjeta} class="recorrido__tarjeta" role="dialog" aria-modal="false" aria-labelledby="recorrido-titulo" tabIndex={-1}
        style={arriba === null ? undefined : { top: `${arriba}px`, bottom: 'auto' }}>
        <div aria-live="polite" aria-atomic="true">
          <p class="recorrido__contador">Cómo se usa Regu · {paso + 1} de {pasos.length}</p>
          <h2 id="recorrido-titulo" class="recorrido__titulo">{p.titulo}</h2>
          <p class="recorrido__texto">{p.texto}</p>
        </div>
        <div class="recorrido__puntos" aria-hidden="true">
          {pasos.map((_, i) => <span key={i} class={i === paso ? 'activo' : undefined} />)}
        </div>
        <div class="botonera">
          {paso > 0 && <Boton chico variante="texto" onClick={() => setPaso(paso - 1)}>Anterior</Boton>}
          <Boton chico variante="primario" onClick={() => (ultimo ? terminar() : setPaso(paso + 1))}>{ultimo ? 'Listo' : 'Siguiente'}</Boton>
          {!ultimo && <Boton chico variante="texto" onClick={terminar}>Saltear</Boton>}
        </div>
      </div>
    </div>
  );
}
