import { useEffect, useState } from 'preact/hooks';
import { Boton, Icono } from './componentes.tsx';

/** Botón de borrado en dos toques: el primero pide confirmación (sin diálogos del navegador). */
export function BotonBorrar({ etiqueta, onBorrar }: { etiqueta: string; onBorrar: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  useEffect(() => {
    if (!confirmando) return;
    const t = setTimeout(() => setConfirmando(false), 3500);
    return () => clearTimeout(t);
  }, [confirmando]);
  return confirmando ? (
    <Boton chico variante="peligro" onClick={onBorrar} aria-label={`Confirmar: ${etiqueta}`}>¿Borrar?</Boton>
  ) : (
    <Boton chico variante="texto" onClick={() => setConfirmando(true)} aria-label={etiqueta}><Icono nombre="borrar" tam={16} /></Boton>
  );
}
