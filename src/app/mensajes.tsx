// Mensaje del día arriba en Inicio: uno por vez, con los colores del tono elegido, y se puede cerrar.

import { useMemo } from 'preact/hooks';
import { mensajeDelDia, regionDe, type DestinoMensaje } from '../vista/mensajes.ts';
import { carreraPropia } from '../vista/oferta.ts';
import { enlaces } from '../vista/rutas.ts';
import { Icono } from './componentes.tsx';
import type { Modelo } from './modelo.ts';
import { referenciaDePlan } from './registro-planes.ts';
import { descartarMensaje, useStore } from './store.ts';

const DESTINOS: Record<DestinoMensaje, () => string> = {
  finales: () => enlaces.finales(),
  habilitadas: () => enlaces.materias('habilitadas'),
  plan: () => enlaces.plan(),
  cargar: () => enlaces.cargar(),
  progreso: () => enlaces.progreso(),
};

export function MensajeDelDia({ m, yaEnPantalla }: { m: Modelo; yaEnPantalla?: string[] }) {
  const s = useStore();
  const ejemplo = s.modo !== 'normal';
  const refPlan = referenciaDePlan(m.plan.id);
  const ofertaPlan = useMemo(() => (refPlan.ok && refPlan.oferta ? { ...refPlan.oferta, carreraPropia: carreraPropia(m.plan) } : null), [refPlan, m.plan]);
  const mensaje = useMemo(
    () => (ejemplo ? null : mensajeDelDia({
      cal: m.cal,
      resumen: m.resumen,
      datos: m.datos,
      hoy: m.hoy,
      hoyReal: s.hoyReal,
      visitaAnterior: s.visitaAnterior,
      descartados: s.prefs.mensajesDescartados,
      yaEnPantalla,
      region: regionDe(m.plan.institucion.facultad),
      oferta: ofertaPlan,
      plan: m.plan,
    })),
    [m, ofertaPlan, ejemplo, s.hoyReal, s.visitaAnterior, s.prefs.mensajesDescartados, yaEnPantalla?.join()],
  );

  // La región con aria-live está siempre: así los lectores de pantalla anuncian el mensaje cuando aparece
  return (
    <div class="mensaje-zona" aria-live="polite">
      {mensaje && (
        <section class="mensaje" aria-label="Mensaje de Regu">
          <div class="mensaje__cuerpo">
            <p class="mensaje__titulo">{mensaje.titulo}</p>
            <p class="mensaje__texto">{mensaje.texto}</p>
            {mensaje.accion && <a class="boton boton--primario boton--chico mensaje__accion" href={DESTINOS[mensaje.accion.destino]()}>{mensaje.accion.texto}</a>}
          </div>
          <button type="button" class="mensaje__cerrar" aria-label="Cerrar mensaje" onClick={() => descartarMensaje(mensaje.id)}>
            <Icono nombre="cerrar" />
          </button>
        </section>
      )}
    </div>
  );
}
