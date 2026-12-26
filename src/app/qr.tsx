// El QR del enlace, como elementos SVG. Se carga recién al abrir «Compartir» (con él, la librería).

import { encode } from 'uqr';
import { qrDe } from '../vista/qr.ts';

export function CodigoQR({ texto }: { texto: string }) {
  const qr = qrDe(texto, encode);
  if (!qr) return <p class="nota-ayuda">Es demasiado para un QR que se lea bien: mandá el enlace.</p>;
  return (
    <figure class="qr">
      <svg class="qr__dibujo" viewBox={`0 0 ${qr.lado} ${qr.lado}`} role="img" aria-label="Código QR del enlace. El mismo enlace está escrito arriba." shape-rendering="crispEdges">
        <rect width={qr.lado} height={qr.lado} fill="#fff" />
        <path d={qr.trazo} fill="#000" />
      </svg>
      <figcaption class="nota-ayuda">Que lo apunten con la cámara del celular.</figcaption>
    </figure>
  );
}
