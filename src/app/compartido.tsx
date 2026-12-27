// Lo que se comparte de una cursada: cómo se ve (el mismo resumen para quien manda y para quien recibe) y la hoja para
// mandarlo, con el enlace y el QR.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import type { Cursada, ReglaCursada } from '../motor/tipos.ts';
import { recuperarBorrador } from '../vista/editor-notas.ts';
import { armarEnlace, noViajan, type Compartido } from '../vista/enlace-notas.ts';
import { marcas } from '../vista/opciones.ts';
import { enlaces } from '../vista/rutas.ts';
import { formatearNota } from '../vista/seguimiento.ts';
import { describirCriterio } from '../vista/sistemas.ts';
import { Aviso, Boton } from './componentes.tsx';
import { useSalidaManual } from './pantallas/envio.tsx';

function Evaluaciones({ de }: { de: Compartido['evaluaciones'] }) {
  return (
    <ul class="razones">
      {de.map((e, i) => (
        <li key={i}>{[e.nombre, ...(e.peso === undefined ? [] : [`${formatearNota(e.peso)} %`]), ...marcas(e)].join(' · ')}</li>
      ))}
    </ul>
  );
}

const DE_DONDE = { catedra: ' (de la cátedra)', 'sin-confirmar': ' (sin confirmar)' } as const;

/** Cómo se aprueba, en una frase, diciendo de dónde sale lo que nadie fijó. */
function comoSeAprueba(x: Compartido): string {
  if (x.soloRegla) return `Se calcula con la regla de la cátedra de ${x.nombre}: solo se puede usar donde Regu la tiene.`;
  if (!x.criterio) return 'No dice cómo se aprueba: vale lo de tu cátedra o el valor por defecto.';
  const n = x.criterio.instancias;
  return `${describirCriterio(x.criterio)}${n ? ` · ${n} notas en total` : ''}${x.origen ? DE_DONDE[x.origen] : ''}`;
}

/** Todo como texto: los nombres los escribió otra persona. */
export function ComoSeCalifica({ x }: { x: Compartido }) {
  return (
    <div class="tarjeta compartido">
      {x.partes.length === 0 ? <Evaluaciones de={x.evaluaciones} /> : x.partes.map((p, i) => (
        <div key={i}>
          <strong>{p.nombre}</strong>
          <span class="fila__detalle">
            {[x.partes.length > 1 ? `peso ${formatearNota(p.peso)}` : '', p.mejores ? `cuentan las mejores ${p.mejores}` : ''].filter(Boolean).join(' · ')}
          </span>
          <Evaluaciones de={x.evaluaciones.filter(e => e.parte === i)} />
        </div>
      ))}
      {x.minimoParte !== undefined && <p>Para aprobar cada parte: {formatearNota(x.minimoParte)} o más.</p>}
      {x.sinMinimo && x.partes.length > 1 && <p>No hace falta aprobar cada parte por separado.</p>}
      <p>{comoSeAprueba(x)}</p>
    </div>
  );
}

/** El QR y su librería llegan recién acá; si no cargan, queda el enlace. */
function Qr({ url }: { url: string }) {
  const [estado, setEstado] = useState<{ Codigo?: ComponentType<{ texto: string }>; fallo?: true }>({});
  useEffect(() => {
    let vivo = true;
    import('./qr.tsx').then(
      m => { if (vivo) setEstado({ Codigo: m.CodigoQR }); },
      () => { if (vivo) setEstado({ fallo: true }); },
    );
    return () => { vivo = false; };
  }, []);
  if (estado.fallo) return <p class="nota-ayuda">No se pudo cargar el QR: mandá el enlace.</p>;
  return estado.Codigo ? <estado.Codigo texto={url} /> : <p class="nota-ayuda">Armando el QR…</p>;
}

export function Compartir({ materiaId, nombre, cursada, regla }: { materiaId: string; nombre: string; cursada: Cursada; regla?: ReglaCursada | undefined }) {
  const r = armarEnlace(cursada, nombre, materiaId, regla);
  // La dirección de la app abierta; lo compartido va en el #, que no le llega a ningún servidor
  const url = r.ok ? `${location.origin}${location.pathname}${enlaces.usar(r.s)}` : '';
  const salida = useSalidaManual(() => url);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (salida.copia === 'a-mano') campo.current?.focus();
  }, [salida.copia]);
  const sinGuardar = recuperarBorrador(`${materiaId}/${cursada.id}`, cursada) !== null;

  const afuera = noViajan(cursada);

  if (!r.ok) return <Aviso tipo="alerta" titulo="Todavía no se puede compartir">{r.error}.</Aviso>;
  return (
    <div class="formulario">
      <p>Se manda cómo se califica: nombres, porcentajes y cómo se aprueba. <strong>Sin tus notas</strong>, sin fechas y sin datos tuyos.</p>
      {sinGuardar && <Aviso tipo="alerta">Tenés cambios sin guardar en «Personalizar mis notas»: se comparte lo guardado.</Aviso>}
      <ComoSeCalifica x={r.compartido} />
      {afuera.length > 0 && <p class="compartido__afuera">No se manda: {afuera.map(n => `«${n}»`).join(', ')}.</p>}
      <div class="botonera">
        {typeof navigator.share === 'function' && <Boton variante="primario" onClick={salida.compartir}>Compartir</Boton>}
        <Boton onClick={salida.copiar}>Copiar enlace</Boton>
      </div>
      <p role="status" class="nota-ayuda">
        {salida.copia === 'copiado' ? 'Enlace copiado.' : salida.copia === 'a-mano' ? 'No se pudo: seleccioná y copiá el enlace.' : ''}
      </p>
      <textarea ref={campo} class="enlace-compartido" aria-label="Enlace para compartir" readOnly rows={3} value={url} onFocus={e => e.currentTarget.select()} />
      <Qr url={url} />
    </div>
  );
}
