// Lo que comparten los dos envíos de «Contanos» (mensaje y cuestionario): adónde van, qué se dice si fallan y cómo
// sacar el texto a mano.
import { useState } from 'preact/hooks';
import { Aviso, Boton, Campo } from '../componentes.tsx';

export const URL_ENVIO: string = import.meta.env['VITE_FEEDBACK_URL'] ?? '/api/feedback';

export const esFallo = (estado: string): boolean => estado === 'error' || estado === 'servidor' || estado === 'tope';

export function AvisoDeFallo({ estado }: { estado: string }) {
  return (
    <>
      {estado === 'error' && <Aviso tipo="error" titulo="No se pudo enviar. Queda guardado: probá de nuevo cuando tengas internet" />}
      {estado === 'servidor' && <Aviso tipo="error" titulo="Tu mensaje no llegó: el servidor de Regu no pudo guardarlo. No es tu conexión. Queda guardado: copialo o compartilo abajo" />}
      {estado === 'tope' && <Aviso tipo="alerta" titulo="Mandaste varios seguidos. Probá en un rato." />}
    </>
  );
}

export function useSalidaManual(texto: () => string) {
  const [copia, setCopia] = useState<'copiado' | 'a-mano'>();

  const copiar = async () => {
    try {
      // El navegador puede no contestar nunca (permiso sin resolver): sin límite, el botón no haría nada
      await Promise.race([
        navigator.clipboard.writeText(texto()),
        new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('sin respuesta')), 1500)),
      ]);
      setCopia('copiado');
    } catch {
      setCopia('a-mano');
    }
  };

  const compartir = async () => {
    try {
      await navigator.share({ text: texto() });
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setCopia('a-mano'); // cancelar no es un error
    }
  };

  return { copia, texto, copiar, compartir, olvidar: () => setCopia(undefined) };
}

type Salida = ReturnType<typeof useSalidaManual>;

export function BotonesDeSalida({ salida }: { salida: Salida }) {
  return (
    <>
      <Boton onClick={salida.copiar}>{salida.copia === 'copiado' ? 'Copiado' : 'Copiar'}</Boton>
      {typeof navigator.share === 'function' && <Boton onClick={salida.compartir}>Compartir</Boton>}
    </>
  );
}

export function TextoACopiar({ salida }: { salida: Salida }) {
  if (salida.copia !== 'a-mano') return null;
  return (
    <Campo etiqueta="Seleccioná y copiá el texto">
      <textarea readOnly rows={8} value={salida.texto()} onFocus={e => e.currentTarget.select()} />
    </Campo>
  );
}
