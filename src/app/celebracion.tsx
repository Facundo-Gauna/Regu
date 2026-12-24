import { useEffect, useRef, useState } from 'preact/hooks';
import { debeCelebrar, DURACION_CELEBRACION_MS } from './celebracion.ts';

// Doce piezas que salen del sello hacia afuera; ángulos y alcances fijos para que no haya azar ni parpadeos.
const PIEZAS = Array.from({ length: 12 }, (_, i) => {
  const ang = (i / 12) * Math.PI * 2 + 0.3;
  const alcance = 70 + (i % 3) * 22;
  return { dx: Math.round(Math.cos(ang) * alcance), dy: Math.round(Math.sin(ang) * alcance + 20), giro: (i % 2 ? 1 : -1) * (180 + i * 20) };
});

/**
 * Festejo breve al pasar una materia a «aprobada» con la pantalla abierta (no al abrirla ni al recargar).
 * El texto «¡Aprobada!» va en una región viva y es lo único que queda con «reducir movimiento»;
 * las piezas son decoración (aria-hidden, sin eventos) y el CSS solo las muestra si el movimiento está permitido.
 */
export function Celebracion({ estado }: { estado: string }) {
  const previo = useRef<string | undefined>(undefined);
  const [activa, setActiva] = useState(false);

  useEffect(() => {
    const celebrar = debeCelebrar(previo.current, estado);
    previo.current = estado;
    if (!celebrar) return;
    setActiva(true);
    const t = setTimeout(() => setActiva(false), DURACION_CELEBRACION_MS);
    return () => clearTimeout(t);
  }, [estado]);

  return (
    <>
      <span class="oculto" role="status" aria-live="polite">{activa ? '¡Aprobada!' : ''}</span>
      {activa && (
        <span class="celebracion" aria-hidden="true">
          {PIEZAS.map((p, i) => <span key={i} class="celebracion__pieza" style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--giro': `${p.giro}deg` }} />)}
        </span>
      )}
    </>
  );
}
