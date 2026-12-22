import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { columnasPlan, escalaAjustada, exigencia, limitarEscala, PASO_ESCALA, relacionadas, relaciones, textoExigencia } from '../../vista/mapa.ts';
import { repartirAnclas, trazar, type Caja } from '../../vista/conectores.ts';
import type { ItemLista } from '../../vista/materias.ts';
import { enlaces } from '../../vista/rutas.ts';
import { Aviso, Boton, Icono, Insignia } from '../componentes.tsx';
import { HojaMateria } from '../formularios.tsx';
import type { Modelo } from '../modelo.ts';

const NOMBRE_NIVEL = ['', '1.er año', '2.º año', '3.er año', '4.º año', '5.º año', '6.º año'];

interface Conector {
  clave: string;
  tipo: 'requisito' | 'desbloquea';
  /** Se pide aprobada (promoción o final), no alcanza con regular. */
  aprobada: boolean;
  d: string;
}

/** Debajo de esta escala las tarjetas muestran solo el nombre, más grande, para que se lea el mapa entero. */
const ESCALA_COMPACTA = 0.75;

/** Lo que le falta a una materia bloqueada, en una línea corta para la tarjeta. */
function faltaCorta(i: ItemLista): string | null {
  if (i.presentacion.tono !== 'bloqueada') return null;
  const f = i.resumen.cursar.faltan;
  if (f.length === 0) return null;
  return f.length === 1 ? `Falta ${f[0]!.nombre}` : `Faltan ${f.length} correlativas`;
}

export function Plan({ m, inicial }: { m: Modelo; inicial?: string }) {
  const columnas = useMemo(() => columnasPlan(m.resumen, m.plan), [m]);
  const [seleccion, setSeleccion] = useState<string | null>(inicial ?? null);
  const [editando, setEditando] = useState<string | null>(null);
  const [conectores, setConectores] = useState<Conector[]>([]);
  const [escala, setEscala] = useState(1);
  const mapa = useRef<HTMLDivElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const escalaRef = useRef(escala);
  escalaRef.current = escala;
  const tarjetas = useRef(new Map<string, HTMLButtonElement>());

  // Un enlace con ?sel=<id> deja esa materia seleccionada
  useEffect(() => setSeleccion(inicial ?? null), [inicial]);

  const relac = useMemo(() => (seleccion ? relacionadas(m.plan, seleccion) : null), [m.plan, seleccion]);
  const elegida = seleccion ? m.items.find(i => i.id === seleccion) : undefined;
  const rel = seleccion ? relaciones(m.plan, seleccion) : null;
  const nombre = (id: string) => m.items.find(i => i.id === id)?.nombre ?? id;
  const necesita = rel ? [...new Set([...rel.requiere.regularizadas, ...rel.requiere.aprobadas])] : [];
  const desbloquea = rel ? [...new Set([...rel.desbloqueaCursar, ...rel.desbloqueaRendir])] : [];

  /** Mide las tarjetas y arma los caminos. Las coordenadas son relativas al mapa, así que el desplazamiento no las cambia. */
  const medir = useCallback(() => {
    const cont = mapa.current;
    const origen = seleccion ? tarjetas.current.get(seleccion) : undefined;
    if (!cont || !relac || !origen) return setConectores([]);
    const base = cont.getBoundingClientRect();
    // Con zoom, lo medido está escalado y el SVG dibuja sin escalar
    const k = escalaRef.current || 1;
    const caja = (el: Element): Caja => {
      const r = el.getBoundingClientRect();
      return { izq: (r.left - base.left) / k, der: (r.right - base.left) / k, arriba: (r.top - base.top) / k, abajo: (r.bottom - base.top) / k };
    };
    const centro = caja(origen);
    const otros = [...relac]
      .map(([id, tipo]) => ({ id, tipo, el: tarjetas.current.get(id) })) // las electivas no están en el mapa
      .filter((x): x is { id: string; tipo: 'requisito' | 'desbloquea'; el: HTMLButtonElement } => !!x.el)
      .map(x => ({ ...x, caja: caja(x.el) }));
    // Cada camino engancha a una altura distinta del costado de la tarjeta elegida
    const nuevos: Conector[] = [];
    for (const tipo of ['requisito', 'desbloquea'] as const) {
      const grupo = otros.filter(x => x.tipo === tipo);
      const anclas = repartirAnclas(centro, grupo.map(x => (x.caja.arriba + x.caja.abajo) / 2));
      grupo.forEach((x, k) => {
        const d = tipo === 'requisito' ? trazar(x.caja, centro, { y2: anclas[k] }) : trazar(centro, x.caja, { y1: anclas[k] });
        const e = tipo === 'requisito' ? exigencia(m.plan, seleccion!, x.id) : exigencia(m.plan, x.id, seleccion!);
        nuevos.push({ clave: `${tipo}-${x.id}`, tipo, aprobada: e.cursar !== 'regular', d });
      });
    }
    setConectores(nuevos);
  }, [seleccion, relac, m.plan]);

  useLayoutEffect(() => {
    medir();
  }, [medir, columnas, escala]);

  /** Ver el mapa entero a lo ancho: mide el ancho sin zoom y ajusta, con los topes de siempre. */
  const verCompleto = () => {
    const cont = mapa.current;
    const caja = marco.current;
    if (!cont || !caja) return;
    // Se mide en modo compacto, que es el que se usa para verlo entero
    cont.classList.add('mapa--compacto');
    // Se mide de la primera a la última columna (el SVG de las líneas no cuenta)
    const niveles = cont.querySelectorAll('.mapa__nivel');
    const primera = niveles[0]?.getBoundingClientRect();
    const ultima = niveles[niveles.length - 1]?.getBoundingClientRect();
    if (!primera || !ultima) return;
    const natural = (ultima.right - primera.left) / (escalaRef.current || 1);
    // Ancho útil del marco: sin su relleno y con un margen para que no aparezca la barra de desplazamiento
    const estilo = getComputedStyle(caja);
    const visible = caja.clientWidth - Number.parseFloat(estilo.paddingLeft) - Number.parseFloat(estilo.paddingRight) - 4;
    setEscala(escalaAjustada(visible, natural));
  };
  const cambiarEscala = (delta: number) => setEscala(e => limitarEscala(e + delta));

  // Pellizco con dos dedos y Ctrl + rueda: zoom con topes, sin agrandar toda la página
  useEffect(() => {
    const caja = marco.current;
    if (!caja) return;
    let inicio: { distancia: number; escala: number } | null = null;
    const distancia = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const empieza = (e: TouchEvent) => {
      if (e.touches.length === 2) inicio = { distancia: distancia(e.touches), escala: escalaRef.current };
    };
    const mueve = (e: TouchEvent) => {
      if (!inicio || e.touches.length !== 2) return;
      e.preventDefault();
      setEscala(limitarEscala(inicio.escala * (distancia(e.touches) / inicio.distancia)));
    };
    const termina = (e: TouchEvent) => {
      if (e.touches.length < 2) inicio = null;
    };
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setEscala(x => limitarEscala(x - Math.sign(e.deltaY) * 0.1));
    };
    caja.addEventListener('touchstart', empieza, { passive: true });
    caja.addEventListener('touchmove', mueve, { passive: false });
    caja.addEventListener('touchend', termina);
    caja.addEventListener('wheel', rueda, { passive: false });
    return () => {
      caja.removeEventListener('touchstart', empieza);
      caja.removeEventListener('touchmove', mueve);
      caja.removeEventListener('touchend', termina);
      caja.removeEventListener('wheel', rueda);
    };
  }, []);

  // Si cambia el tamaño (girar el celular, cargar la tipografía), los caminos se recalculan
  useEffect(() => {
    const cont = mapa.current;
    if (!cont || typeof ResizeObserver === 'undefined') return;
    // Se mide en el cuadro siguiente: medir dentro del aviso del observador cambia el layout y el navegador
    // responde «ResizeObserver loop completed with undelivered notifications».
    let cuadro = 0;
    const observador = new ResizeObserver(() => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(medir);
    });
    observador.observe(cont);
    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
    };
  }, [medir]);

  // La materia elegida se centra en la tira para ver lo que necesita y lo que desbloquea
  useEffect(() => {
    if (!seleccion) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    tarjetas.current.get(seleccion)?.scrollIntoView({ block: 'center', inline: 'center', behavior: quieto ? 'auto' : 'smooth' });
  }, [seleccion]);

  return (
    <div class="pagina pagina--ancha">
      <h1 class="pagina__titulo">Plan de estudios</h1>
      {m.datos.materias.length === 0 && (
        <Aviso tipo="info" titulo="Marcá lo que ya hiciste">
          Tocá una materia y después <strong>Editar estado</strong>.
        </Aviso>
      )}

      <div class="leyenda" aria-label="Referencias de colores">
        {(['aprobada', 'regular', 'cursando', 'habilitada', 'bloqueada', 'recursar'] as const).map(t => (
          <span key={t} class={`leyenda__item t-${t}`}>
            <span class="leyenda__punto" />
            {{ aprobada: 'Aprobada', regular: 'Regular', cursando: 'Cursando', habilitada: 'Habilitada', bloqueada: 'Bloqueada', recursar: 'Recursar' }[t]}
          </span>
        ))}
        {seleccion && (
          <span class="leyenda__camino" aria-hidden="true">
            <svg width="30" height="8" viewBox="0 0 30 8"><path class="conector" d="M1 4H29" /></svg> necesita regular
            <svg width="30" height="8" viewBox="0 0 30 8"><path class="conector conector--aprobada" d="M1 4H29" /></svg> necesita aprobada
            <svg width="30" height="8" viewBox="0 0 30 8"><path class="conector conector--desbloquea" d="M1 4H29" /></svg> desbloquea
          </span>
        )}
      </div>

      <div class="zoom" role="group" aria-label="Zoom del mapa">
        <Boton chico variante="secundario" aria-label="Alejar" onClick={() => cambiarEscala(-PASO_ESCALA)} disabled={escala <= limitarEscala(0)}>−</Boton>
        <span class="zoom__valor" aria-live="polite">{Math.round(escala * 100)} %</span>
        <Boton chico variante="secundario" aria-label="Acercar" onClick={() => cambiarEscala(PASO_ESCALA)} disabled={escala >= limitarEscala(99)}>+</Boton>
        {escala < 1 ? <Boton chico variante="texto" onClick={() => setEscala(1)}>Tamaño normal</Boton> : <Boton chico variante="texto" onClick={verCompleto}>Ver completo</Boton>}
      </div>

      <div class="mapa-marco" ref={marco} tabIndex={0 /* NOSONAR: región con desplazamiento; con el teclado hay que poder enfocarla para moverla (WCAG 2.1.1) */} role="region" aria-label="Mapa del plan de estudios, se desplaza hacia los costados">
        <div class={`mapa${escala < ESCALA_COMPACTA ? ' mapa--compacto' : ''}`} ref={mapa} style={{ zoom: escala }}>
          <svg class="mapa__conectores" aria-hidden="true" focusable="false">
            <defs>
              <marker id="flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
                <path d="M1 1.5L9 5L1 8.5z" />
              </marker>
            </defs>
            {conectores.map(c => (
              <path key={c.clave} class={`conector${c.aprobada ? ' conector--aprobada' : ''}${c.tipo === 'desbloquea' ? ' conector--desbloquea' : ''}`} d={c.d} markerEnd="url(#flecha)" />
            ))}
          </svg>
          {columnas.map(c => (
            <section key={c.nivel} class="mapa__nivel" aria-label={NOMBRE_NIVEL[c.nivel]}>
              <h2 class="mapa__titulo">{NOMBRE_NIVEL[c.nivel] ?? `${c.nivel}.º año`}</h2>
              <ul class="mapa__lista">
                {c.items.map(i => {
                  const tipo = relac?.get(i.id);
                  const pide = tipo === 'requisito' ? textoExigencia(exigencia(m.plan, seleccion!, i.id)) : tipo === 'desbloquea' ? textoExigencia(exigencia(m.plan, i.id, seleccion!)) : '';
                  const falta = faltaCorta(i);
                  const clases = ['chip-materia', `t-${i.presentacion.tono}`];
                  if (seleccion === i.id) clases.push('chip-materia--elegida');
                  if (tipo === 'requisito') clases.push('chip-materia--requisito');
                  if (tipo === 'desbloquea') clases.push('chip-materia--desbloquea');
                  if (seleccion && seleccion !== i.id && !tipo) clases.push('chip-materia--apagada');
                  return (
                    <li key={i.id}>
                      <button
                        type="button"
                        class={clases.join(' ')}
                        aria-pressed={seleccion === i.id}
                        ref={el => {
                          if (el) tarjetas.current.set(i.id, el);
                          else tarjetas.current.delete(i.id);
                        }}
                        onClick={() => setSeleccion(seleccion === i.id ? null : i.id)}
                      >
                        <span class="chip-materia__nombre">{i.nombre}</span>
                        <span class="chip-materia__estado">
                          <Icono nombre={i.presentacion.icono} tam={13} />
                          {i.presentacion.etiqueta}
                        </span>
                        {falta && <span class="chip-materia__falta">{falta}</span>}
                        {tipo && (
                          <span class={`chip-materia__relacion${pide.startsWith('aprobada') ? ' chip-materia__relacion--aprobada' : ''}`}>
                            {tipo === 'requisito' ? `necesita ${pide || 'cumplida'}` : `desbloquea${pide ? ` · con ${pide}` : ''}`}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      {elegida && rel && (
        <aside class="panel-seleccion" aria-live="polite">
          <div class="panel-seleccion__cab">
            <div>
              <strong>{elegida.nombre}</strong>
              <div class="panel-seleccion__estado">
                <Insignia p={elegida.presentacion} chica />
                <span class="fila__detalle">{elegida.detalle}</span>
              </div>
            </div>
            <button type="button" class="boton boton--icono" aria-label="Cerrar selección" onClick={() => setSeleccion(null)}><Icono nombre="cerrar" /></button>
          </div>
          <p class="panel-seleccion__resumen" aria-hidden="true">
            Necesita {necesita.length} · Desbloquea {desbloquea.length}
          </p>
          {/* El mapa se ve con las líneas; esta lista es la misma información en texto para lectores de pantalla */}
          <dl class="oculto">
            <dt>Necesita</dt>
            <dd>{necesita.length ? necesita.map(nombre).join(', ') : 'Nada para cursar'}</dd>
            <dt>Desbloquea</dt>
            <dd>{desbloquea.map(nombre).join(', ') || 'Nada'}</dd>
          </dl>
          <div class="botonera">
            <Boton variante="primario" chico onClick={() => setEditando(elegida.id)}><Icono nombre="editar" tam={16} /> Editar estado</Boton>
            <a class="boton boton--chico" href={enlaces.materia(elegida.id)}>Ver detalle</a>
          </div>
        </aside>
      )}

      <HojaMateria m={m} materiaId={editando} onCerrar={() => setEditando(null)} />
    </div>
  );
}
