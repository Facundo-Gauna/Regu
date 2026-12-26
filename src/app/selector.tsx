// Selector (0.5, T3 / S3): reemplaza al <select> nativo con una lista propia que respeta el tema.
// Patrón «combobox de solo selección» de WAI-ARIA: el foco se queda en el botón y la opción activa se anuncia con
// aria-activedescendant. Mismo contrato que el <select>: `valor` (texto) y `onCambio(valor)`.
import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  aplanar, buscarPorTexto, esGrupo, moverActiva, primeraHabilitada, ultimaHabilitada, type ItemSelector, type OpcionSelector,
} from './selector-logica.ts';

export type { ItemSelector, OpcionSelector, GrupoSelector } from './selector-logica.ts';

/** `Campo` publica acá el id de su etiqueta para que el Selector se nombre con ella. */
export const EtiquetaCampo = createContext<string | undefined>(undefined);

interface Props {
  valor: string;
  onCambio: (valor: string) => void;
  opciones: readonly ItemSelector[];
  /** Texto cuando ningún valor coincide con una opción. */
  placeholder?: string;
  /** Nombre accesible cuando no hay un `Campo` que lo dé. */
  etiqueta?: string;
  deshabilitado?: boolean;
  class?: string;
}

interface Posicion { izquierda: number; ancho: number; arriba?: number; abajo?: number; alto: number }

const ESPERA_BUSQUEDA_MS = 700;

let contador = 0;
function useIdEstable(): number {
  const r = useRef(0);
  if (!r.current) r.current = ++contador;
  return r.current;
}

export function Selector({ valor, onCambio, opciones, placeholder = 'Elegir…', etiqueta, deshabilitado, class: clase }: Props) {
  const id = `sel-${useIdEstable()}`;
  const etiquetaCampo = useContext(EtiquetaCampo);
  const ops = aplanar(opciones);
  const elegida = ops.findIndex(o => o.valor === valor);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const [pos, setPos] = useState<Posicion | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const tipeado = useRef({ texto: '', timer: 0 });

  const abrir = (desde?: number) => {
    if (deshabilitado || ops.length === 0) return;
    setActiva(desde ?? (elegida >= 0 && !ops[elegida]!.deshabilitada ? elegida : primeraHabilitada(ops)));
    setAbierto(true);
  };
  const cerrar = (devolverFoco = false) => {
    setAbierto(false);
    setPos(null);
    if (devolverFoco) boton.current?.focus();
  };
  const elegir = (i: number) => {
    const o = ops[i];
    if (!o || o.deshabilitada) return;
    cerrar(true);
    if (o.valor !== valor) onCambio(o.valor);
  };

  // Posición fija bajo el botón (o encima si abajo no entra), así no la recorta ningún contenedor con scroll
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const r = boton.current.getBoundingClientRect();
    const abajo = window.innerHeight - r.bottom - 8;
    const arriba = r.top - 8;
    const haciaAbajo = abajo >= 220 || abajo >= arriba;
    const alto = Math.max(120, Math.min(320, haciaAbajo ? abajo : arriba));
    setPos({ izquierda: r.left, ancho: r.width, alto, ...(haciaAbajo ? { arriba: r.bottom + 4 } : { abajo: window.innerHeight - r.top + 4 }) });
  }, [abierto]);

  // Cierra al tocar afuera, al cambiar el tamaño o si un desplazamiento mueve el botón
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: Event) => {
      const t = e.target as Node;
      if (!boton.current?.contains(t) && !lista.current?.contains(t)) cerrar();
    };
    // En una hoja solo cuenta lo que se desplaza adentro: la página de atrás no mueve el botón
    const hoja = boton.current?.closest('dialog');
    const desplazo = (e: Event) => {
      const t = e.target as Node;
      if (t.contains(boton.current) && (!hoja || hoja.contains(t))) cerrar();
    };
    const cambio = () => cerrar();
    document.addEventListener('pointerdown', afuera, true);
    document.addEventListener('scroll', desplazo, true);
    window.addEventListener('resize', cambio);
    return () => {
      document.removeEventListener('pointerdown', afuera, true);
      document.removeEventListener('scroll', desplazo, true);
      window.removeEventListener('resize', cambio);
    };
  }, [abierto]);

  // La opción activa siempre a la vista. Mueve solo la lista: scrollIntoView movía también la hoja mientras se abre, y eso la cerraba
  useEffect(() => {
    const l = lista.current;
    const o = abierto && activa >= 0 ? document.getElementById(`${id}-o${activa}`) : null;
    if (!l || !o) return;
    if (o.offsetTop < l.scrollTop) l.scrollTop = o.offsetTop;
    else if (o.offsetTop + o.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = o.offsetTop + o.offsetHeight - l.clientHeight;
  }, [abierto, activa, pos]);

  const buscar = (letra: string) => {
    const t = tipeado.current;
    clearTimeout(t.timer);
    t.texto += letra;
    t.timer = window.setTimeout(() => { t.texto = ''; }, ESPERA_BUSQUEDA_MS);
    const i = buscarPorTexto(ops, t.texto, abierto ? activa : elegida);
    if (i < 0) return;
    if (abierto) setActiva(i); else abrir(i);
  };

  const teclado = (ev: KeyboardEvent) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const tecla = ev.key;
    const frenar = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (!abierto) {
      if (tecla === 'ArrowDown' || tecla === 'ArrowUp' || tecla === 'Enter' || tecla === ' ') { frenar(); abrir(); }
      else if (tecla === 'Home') { frenar(); abrir(primeraHabilitada(ops)); }
      else if (tecla === 'End') { frenar(); abrir(ultimaHabilitada(ops)); }
      else if (tecla.length === 1) { frenar(); buscar(tecla); }
      return;
    }
    if (tecla === 'ArrowDown') { frenar(); setActiva(moverActiva(ops, activa, 1)); }
    else if (tecla === 'ArrowUp') { frenar(); setActiva(moverActiva(ops, activa, -1)); }
    else if (tecla === 'PageDown') { frenar(); setActiva(moverActiva(ops, activa, 10)); }
    else if (tecla === 'PageUp') { frenar(); setActiva(moverActiva(ops, activa, -10)); }
    else if (tecla === 'Home') { frenar(); setActiva(primeraHabilitada(ops)); }
    else if (tecla === 'End') { frenar(); setActiva(ultimaHabilitada(ops)); }
    else if (tecla === 'Enter' || tecla === ' ') { frenar(); elegir(activa); }
    else if (tecla === 'Escape') { frenar(); cerrar(true); } // frenar también evita que cierre la hoja que lo contiene
    else if (tecla === 'Tab') cerrar();
    else if (tecla.length === 1) { frenar(); buscar(tecla); }
  };

  const texto = elegida >= 0 ? ops[elegida]!.etiqueta : placeholder;

  const opcion = (o: OpcionSelector, i: number) => (
    <div
      key={`${i}-${o.valor}`}
      id={`${id}-o${i}`}
      role="option"
      tabIndex={-1}
      aria-selected={i === elegida}
      aria-disabled={o.deshabilitada || undefined}
      class={`selector__opcion${i === activa ? ' selector__opcion--activa' : ''}${i === elegida ? ' selector__opcion--elegida' : ''}${o.deshabilitada ? ' selector__opcion--apagada' : ''}`}
      onMouseMove={() => { if (!o.deshabilitada && i !== activa) setActiva(i); }}
      onClick={() => elegir(i)}
    >
      <span>{o.etiqueta}</span>
    </div>
  );

  let indice = 0;
  const contenido = opciones.map((item, g) => {
    if (!esGrupo(item)) return opcion(item, indice++);
    return (
      <div key={`g${g}`} role="group" aria-label={item.grupo} class="selector__grupo">
        <div class="selector__titulo" aria-hidden="true">{item.grupo}</div>
        {item.opciones.map(o => opcion(o, indice++))}
      </div>
    );
  });

  const estilo = pos
    ? { left: `${pos.izquierda}px`, width: `${pos.ancho}px`, maxHeight: `${pos.alto}px`, top: pos.arriba !== undefined ? `${pos.arriba}px` : undefined, bottom: pos.abajo !== undefined ? `${pos.abajo}px` : undefined }
    : { visibility: 'hidden' as const };

  return (
    <div class={`selector${clase ? ` ${clase}` : ''}`}>
      <button
        ref={boton}
        type="button"
        role="combobox"
        class={`selector__boton${elegida < 0 ? ' selector__boton--vacio' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? `${id}-lista` : undefined}
        aria-activedescendant={abierto && activa >= 0 ? `${id}-o${activa}` : undefined}
        aria-labelledby={etiquetaCampo && !etiqueta ? `${etiquetaCampo} ${id}-valor` : undefined}
        aria-label={etiqueta}
        disabled={deshabilitado}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={teclado}
        onBlur={e => { if (!lista.current?.contains(e.relatedTarget as Node | null)) cerrar(); }}
      >
        <span id={`${id}-valor`} class="selector__valor">{texto}</span>
        <span class="selector__flecha" aria-hidden="true" />
      </button>
      {abierto && (
        <div
          ref={lista}
          id={`${id}-lista`}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={etiquetaCampo}
          aria-label={etiqueta}
          class="selector__lista"
          style={estilo}
          // El foco no sale del botón; y dentro de un <label> un clic acá no debe reactivar el botón
          onMouseDown={e => e.preventDefault()}
          onClick={e => e.preventDefault()}
        >
          {contenido}
        </div>
      )}
    </div>
  );
}
