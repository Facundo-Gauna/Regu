// Lo del cuestionario de «Contanos»: qué ya se contestó y la ronda a medias. Solo en este dispositivo (localStorage),
// nunca en los datos que se respaldan o se copian a Drive. localStorage puede fallar (modo privado).
import type { RespuestaElegida } from '../vista/cuestionario.ts';

const RESPONDIDAS = 'regu.contanos.respondidas';
const RONDA = 'regu.contanos.ronda';

/** Sin almacenamiento, al menos en esta sesión no se repite la pregunta. */
const enSesion = new Set<string>();

function leer(clave: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null');
  } catch {
    return null;
  }
}

function escribir(clave: string, valor: unknown): void {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch { /* sin almacenamiento: no se guarda */ }
}

export function leerRespondidas(): Set<string> {
  const v = leer(RESPONDIDAS);
  return new Set([...(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []), ...enSesion]);
}

export function marcarRespondidas(ids: string[]): void {
  for (const id of ids) enSesion.add(id);
  escribir(RESPONDIDAS, [...new Set([...leerRespondidas(), ...ids])]);
}

export function leerRonda(): Record<string, RespuestaElegida> {
  const v = leer(RONDA);
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, RespuestaElegida>) : {};
}

export function guardarRonda(elegidas: Record<string, RespuestaElegida>): void {
  escribir(RONDA, Object.keys(elegidas).length ? elegidas : null);
}

export function borrarCuestionario(): void {
  enSesion.clear();
  escribir(RESPONDIDAS, null);
  escribir(RONDA, null);
}
