import { useEffect, useRef, useState } from 'preact/hooks';
import {
  DATOS_AVISO, MENSAJE_MAX, MOTIVOS, MOTIVOS_POR_DATO, NOMBRE_DATO, TIPOS, armarEnvio, camposDelEnvio, mandarEnvio, nombreTipo,
  resumirNavegador, textoParaCompartir, mensajeOpcional, validarMensaje, type AvisoRef, type ContextoFeedback, type DatoAviso, type MotivoFeedback,
} from '../../vista/feedback.ts';
import { armarContexto, notasQueMuestra, retomarBorrador, type Borrador } from '../../vista/feedback-contexto.ts';
import { enlaces, type Ruta } from '../../vista/rutas.ts';
import { borrarBorrador, guardarBorrador, leerBorrador } from '../borrador.ts';
import { Aviso, Boton, Campo, Segmentado } from '../componentes.tsx';
import { Invitacion } from '../cuestionario.tsx';
import type { Modelo } from '../modelo.ts';
import { reglaDe } from '../seguimiento-cursada.tsx';
import { useStore } from '../store.ts';
import { AvisoDeFallo, BotonesDeSalida, TextoACopiar, URL_ENVIO, esFallo, useSalidaManual } from './envio.tsx';

type Estado = 'editando' | 'enviando' | 'enviado' | 'error' | 'servidor' | 'tope';

/** El botón del que se viene, si la ruta lo trae. */
function avisoDeRuta(r: Extract<Ruta, { nombre: 'contanos' }>): AvisoRef | undefined {
  if (!r.desde || !r.titulo) return undefined;
  return { desde: r.desde, titulo: r.titulo, ...(r.materiaId ? { materiaId: r.materiaId } : {}), ...(r.dato ? { dato: r.dato } : {}) };
}

/** El contexto que viaja: el del botón, armado con el modelo de ahora, o el de un borrador viejo. */
function contextoActual(m: Modelo, b: Borrador): ContextoFeedback | undefined {
  if (!b.aviso) return b.contexto;
  const id = b.aviso.materiaId;
  const cursada = m.items.find(i => i.id === id)?.resumen.estado.cursadaVigente;
  const notas = id && cursada ? notasQueMuestra(cursada, reglaDe(id, cursada.ciclo), id) : undefined;
  return armarContexto(m.plan, b.aviso, b, notas);
}

/** De qué se está avisando, a la vista y con la opción de sacarlo. */
function Resumen({ c, onQuitar }: { c: ContextoFeedback; onQuitar: () => void }) {
  const detalle: [string, string | undefined][] = [
    ['Carrera', c.carrera && `${c.carrera} · plan ${c.plan}`],
    ['Dato', c.dato && NOMBRE_DATO[c.dato]],
    ['Hoy Regu muestra', c.actual],
  ];
  return (
    <div class="tarjeta contanos__contexto">
      <p class="seccion__texto">Sobre: «{c.titulo}»{c.materia && c.materia !== c.titulo ? ` · ${c.materia}` : ''}</p>
      {detalle.map(([k, v]) => v && <p key={k} class="fila__detalle">{k}: {v}</p>)}
      <Boton chico variante="texto" onClick={onQuitar}>Quitar: es por otra cosa</Boton>
    </div>
  );
}

/** Qué está mal (si el botón no lo dijo) y por qué, para no tener que escribirlo. */
function Preguntas({ b, onCambio }: { b: Borrador; onCambio: (c: Partial<Borrador>) => void }) {
  if (!b.aviso) return null;
  const dato = b.aviso.dato ?? b.dato;
  return (
    <>
      {!b.aviso.dato && (
        <Segmentado<DatoAviso | ''> nombre="dato" etiqueta="¿Qué dato está mal?" valor={b.dato ?? ''}
          opciones={DATOS_AVISO.map(d => ({ valor: d, etiqueta: NOMBRE_DATO[d] }))}
          onCambio={v => onCambio({ dato: v || undefined, motivo: undefined })} />
      )}
      {dato && (
        <div class="contanos__motivos">
          <Segmentado<MotivoFeedback | ''> nombre="motivo" etiqueta="¿Qué pasa?" valor={b.motivo ?? ''}
            opciones={MOTIVOS_POR_DATO[dato].map(k => ({ valor: k, etiqueta: MOTIVOS[k] }))}
            onCambio={v => onCambio({ motivo: v || undefined })} />
        </div>
      )}
    </>
  );
}

/** Todo lo que viaja en el envío, tal cual. */
function VistaPrevia({ envio }: { envio: ReturnType<typeof armarEnvio> }) {
  return (
    <details class="plegable">
      <summary>Ver qué se manda</summary>
      <div class="plegable__cuerpo">
        <ul class="razones">
          <li>Tipo: {nombreTipo(envio.tipo)}</li>
          {camposDelEnvio(envio).map(([k, v]) => <li key={k}>{k}: {v}</li>)}
        </ul>
        <p class="nota-ayuda">Además va tu mensaje, tal cual lo escribiste. No se mandan tus notas, tu historial ni tu nombre.</p>
      </div>
    </details>
  );
}

export function Contanos({ m, ruta }: { m: Modelo; ruta: Extract<Ruta, { nombre: 'contanos' }> }) {
  const s = useStore();
  const [borrador, setBorrador] = useState<Borrador>(() => retomarBorrador(leerBorrador(), avisoDeRuta(ruta)));
  const contexto = contextoActual(m, borrador);
  const mensaje = useRef<HTMLTextAreaElement>(null);
  // Si se llega desde un botón, ese aviso reemplaza al del borrador aunque no se escriba nada más
  useEffect(() => {
    if (avisoDeRuta(ruta)) guardarBorrador(borrador);
  }, []);
  const [estado, setEstado] = useState<Estado>('editando');
  const [error, setError] = useState<string>();
  const [trampa, setTrampa] = useState('');
  const enviando = useRef(false);

  const tecnico = {
    version: __VERSION__,
    pantalla: contexto ? 'Aviso sin confirmar' : 'Más',
    navegador: resumirNavegador(navigator.userAgent),
    tema: s.prefs.tema ?? 'auto',
  };
  const armar = () => armarEnvio({
    tipo: borrador.tipo, mensaje: borrador.mensaje, incluirTecnico: borrador.incluirTecnico, tecnico, trampa,
    ...(contexto ? { contexto } : {}),
  });
  const salida = useSalidaManual(() => textoParaCompartir(armar()));

  const cambiar = (cambios: Partial<Borrador>) => {
    const b = { ...borrador, ...cambios };
    setBorrador(b);
    guardarBorrador(b);
    setError(undefined);
    salida.olvidar();
  };

  // Sin esto, al recargar volvería el aviso que trae la dirección
  const olvidarRuta = () => history.replaceState(null, '', enlaces.contanos());
  const quitarAviso = () => {
    olvidarRuta();
    cambiar({ aviso: undefined, contexto: undefined, dato: undefined, motivo: undefined });
    mensaje.current?.focus();
  };
  const otroMensaje = () => {
    olvidarRuta();
    setBorrador(retomarBorrador(null, undefined));
    setEstado('editando');
  };

  const enviar = async (e: Event) => {
    e.preventDefault();
    if (enviando.current) return;
    const problema = validarMensaje(borrador.mensaje, contexto?.motivo);
    if (problema) return setError(problema);
    enviando.current = true;
    setEstado('enviando');
    salida.olvidar();
    const v = await mandarEnvio(URL_ENVIO, armar());
    if (v === 'enviado') borrarBorrador();
    enviando.current = false;
    setEstado(v === 'red' ? 'error' : v);
  };

  if (estado === 'enviado') {
    return (
      <div class="pagina contanos">
        <h1 class="pagina__titulo">Contanos</h1>
        <Aviso tipo="ok" titulo="¡Gracias! Lo vamos a leer." />
        <div class="botonera">
          <Boton onClick={otroMensaje}>Escribir otro</Boton>
        </div>
      </div>
    );
  }

  const largo = borrador.mensaje.trim().length;
  const fallo = esFallo(estado);

  return (
    <div class="pagina contanos">
      <h1 class="pagina__titulo">Contanos</h1>
      {!contexto && <Invitacion m={m} />}
      <form class="formulario" onSubmit={enviar} noValidate>
        <Segmentado nombre="tipo" etiqueta="¿Qué querés contarnos?" valor={borrador.tipo} opciones={TIPOS.map(t => ({ valor: t.clave, etiqueta: t.texto }))} onCambio={tipo => cambiar({ tipo })} />
        {contexto && <Resumen c={contexto} onQuitar={quitarAviso} />}
        <Preguntas b={borrador} onCambio={cambiar} />
        <Campo etiqueta={mensajeOpcional(contexto?.motivo) ? 'Contanos más (opcional)' : 'Tu mensaje'} ayuda="Si querés que te respondamos, dejá tu mail o WhatsApp en el mensaje." error={error}>
          <textarea ref={mensaje} rows={6} placeholder="Escribí acá…" value={borrador.mensaje} onInput={e => cambiar({ mensaje: e.currentTarget.value })} />
        </Campo>
        {largo > MENSAJE_MAX - 200 && <p class="nota-ayuda" role="status">{largo} de {MENSAJE_MAX} caracteres</p>}
        <div>
          <label class="casilla">
            <input type="checkbox" checked={borrador.incluirTecnico} onChange={e => cambiar({ incluirTecnico: e.currentTarget.checked })} />
            <span>Incluir datos técnicos</span>
          </label>
          <VistaPrevia envio={armar()} />
        </div>
        <div class="trampa" aria-hidden="true">
          <input type="text" name="sitio_web" tabIndex={-1} autocomplete="off" value={trampa} onInput={e => setTrampa(e.currentTarget.value)} />
        </div>
        <p class="nota-ayuda">Lo que escribas, incluido tu contacto si lo dejás, le llega a quien hace Regu.</p>
        <AvisoDeFallo estado={estado} />
        <div class="botonera">
          <Boton type="submit" variante="primario" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Enviar'}</Boton>
          {fallo && <BotonesDeSalida salida={salida} />}
        </div>
        <TextoACopiar salida={salida} />
      </form>
    </div>
  );
}
