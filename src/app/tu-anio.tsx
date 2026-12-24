// «Tu año en Regu»: hoja con la vista previa de una tarjeta para compartir (historia o cuadrada), dibujada en un <canvas>.
// Sin datos personales: solo carrera, año y números. Cada dato se puede ocultar antes de compartir.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { calcularTuAnio, textoAlternativo, TODOS_VISIBLES, type Dato, type Visibles } from '../vista/tu-anio.ts';
import { Boton, Hoja, Segmentado, Vacio } from './componentes.tsx';
import type { Modelo } from './modelo.ts';
import { aBlob, cargarFuentes, dibujarTarjeta, leerColores, type Formato } from './tu-anio-dibujo.ts';

const DATOS: { clave: Dato; etiqueta: string }[] = [
  { clave: 'materias', etiqueta: 'Materias aprobadas' },
  { clave: 'promedio', etiqueta: 'Promedio' },
  { clave: 'avance', etiqueta: 'Avance de la carrera' },
  { clave: 'mejorNota', etiqueta: 'Mejor nota del año' },
  { clave: 'racha', etiqueta: 'Racha de finales' },
];

export function BotonTuAnio({ m }: { m: Modelo }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Boton onClick={() => setAbierta(true)}>Tu año en Regu</Boton>
      <Hoja abierta={abierta} titulo="Tu año en Regu" onCerrar={() => setAbierta(false)}>
        <ContenidoTuAnio m={m} />
      </Hoja>
    </>
  );
}

function ContenidoTuAnio({ m }: { m: Modelo }) {
  const anio = Number(m.hoy.slice(0, 4));
  const t = useMemo(() => calcularTuAnio(m.resumen, m.datos, anio), [m.resumen, m.datos, anio]);
  const carrera = m.plan.carrera.nombre;
  const [formato, setFormato] = useState<Formato>('historia');
  const [visibles, setVisibles] = useState<Visibles>(TODOS_VISIBLES);
  const [aviso, setAviso] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const alt = textoAlternativo(t, carrera, visibles);
  const ningunoVisible = !Object.values(visibles).some(Boolean);

  useEffect(() => {
    let vigente = true;
    void cargarFuentes().then(() => {
      if (vigente && canvas.current) dibujarTarjeta(canvas.current, t, carrera, visibles, formato, leerColores());
    });
    return () => { vigente = false; };
  }, [t, carrera, visibles, formato]);

  const nombreArchivo = `regu-tu-anio-${anio}-${formato}.png`;
  const png = async () => (canvas.current ? aBlob(canvas.current) : null);
  const puedeCompartir = (() => {
    try {
      return typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files: [new File([], nombreArchivo, { type: 'image/png' })] });
    } catch {
      return false;
    }
  })();

  const compartir = async () => {
    setAviso('');
    const blob = await png();
    if (!blob) { setAviso('No pude armar la imagen. Probá de nuevo.'); return; }
    const archivo = new File([blob], nombreArchivo, { type: 'image/png' });
    try {
      await navigator.share({ files: [archivo], title: `Tu año en Regu ${anio}` });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // cerró el menú de compartir: no es un error
      setAviso('No se pudo compartir. Probá con «Descargar imagen».');
    }
  };

  const descargar = async () => {
    setAviso('');
    const blob = await png();
    if (!blob) { setAviso('No pude armar la imagen. Probá de nuevo.'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setAviso('Imagen descargada.');
  };

  if (!t.hayDatos) {
    return (
      <Vacio icono="info" titulo={`Todavía no hay nada de ${anio}`}>
        Cuando apruebes una materia o rindas un final este año, acá vas a poder armar una tarjeta para compartir.
      </Vacio>
    );
  }

  return (
    <>
      <p class="seccion__texto">Armá una tarjeta con tu año. No lleva tu nombre ni datos personales, solo la carrera y los números que elijas.</p>
      <Segmentado
        nombre="tu-anio-formato" etiqueta="Formato" valor={formato} onCambio={setFormato}
        opciones={[{ valor: 'historia', etiqueta: 'Historia', detalle: '1080×1920' }, { valor: 'cuadrada', etiqueta: 'Cuadrada', detalle: '1080×1080' }]}
      />
      <div class={`tu-anio__vista tu-anio__vista--${formato}`}>
        <canvas ref={canvas} class="tu-anio__tarjeta" role="img" aria-label={alt} />
      </div>
      <fieldset class="tu-anio__datos">
        <legend class="campo__etiqueta">Qué mostrar</legend>
        {DATOS.map(d => (
          <label key={d.clave} class="tu-anio__dato">
            <input type="checkbox" checked={visibles[d.clave]} onChange={e => { const marcada = e.currentTarget.checked; setVisibles(v => ({ ...v, [d.clave]: marcada })); }} />
            <span>{d.etiqueta}</span>
          </label>
        ))}
      </fieldset>
      {ningunoVisible && <p class="fila__detalle">Marcá al menos un dato para que la tarjeta tenga algo para mostrar.</p>}
      <div class="tu-anio__acciones">
        {puedeCompartir && <Boton variante="primario" onClick={() => void compartir()}>Compartir</Boton>}
        <Boton variante={puedeCompartir ? 'secundario' : 'primario'} onClick={() => void descargar()}>Descargar imagen</Boton>
      </div>
      <p class="fila__detalle" role="status" aria-live="polite">{aviso}</p>
    </>
  );
}
