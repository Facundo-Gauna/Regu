// El registro de planes de la app: acá se declara qué planes incluye Regu (una entrada por plan).
// Cada plan se valida por separado (src/datos/planes.ts): uno roto se desactiva solo.
//
// PARA AGREGAR UN PLAN: un import del JSON del plan, uno de sus reglas (opcional) y una línea en ENTRADAS.
//   import isi2008 from '../../datos/planes/utn-frvm-isi-2008.json';
//   import reglasIsi2008 from '../../datos/reglas/utn-frvm-isi-2008-2026.json';
//   ...y en ENTRADAS: { id: 'utn-frvm-isi-2008', plan: isi2008, reglas: reglasIsi2008, oferta: ofertaIsi2008 },   // oferta: opcional

import calendarioJson from '../../datos/calendarios/utn-frvm-2026-27.json';
import isi2023 from '../../datos/planes/utn-frvm-isi-2023.json';
import reglasIsi2023 from '../../datos/reglas/utn-frvm-isi-2026.json';
import ofertaIsi2023 from '../../datos/oferta/utn-frvm-2026.json';
import ofertaIsi2008 from '../../datos/oferta/utn-frvm-isi-2008-2026.json';
import isi2008 from '../../datos/planes/utn-frvm-isi-2008.json';
import reglasIsi2008 from '../../datos/reglas/utn-frvm-isi-2008-2026.json';
import electronica2023 from '../../datos/planes/utn-frvm-electronica-2023.json';
import reglasElectronica2023 from '../../datos/reglas/utn-frvm-electronica-2026.json';
import ofertaElectronica2023 from '../../datos/oferta/utn-frvm-electronica-2026.json';
import civil2023 from '../../datos/planes/utn-frvm-civil-2023.json';
import industrial2023 from '../../datos/planes/utn-frvm-industrial-2023.json';
import mecanica2023 from '../../datos/planes/utn-frvm-mecanica-2023.json';
import quimica2023 from '../../datos/planes/utn-frvm-quimica-2023.json';
import { catalogoDe, crearRegistro, referenciaDe, type EntradaPlan, type ReferenciaPlan } from '../datos/planes.ts';

export { PLAN_POR_DEFECTO } from '../datos/planes.ts';

const ENTRADAS: EntradaPlan[] = [
  { id: 'utn-frvm-isi-2023', plan: isi2023, reglas: reglasIsi2023, oferta: ofertaIsi2023 },
  { id: 'utn-frvm-isi-2008', plan: isi2008, reglas: reglasIsi2008, oferta: ofertaIsi2008 },
  { id: 'utn-frvm-electronica-2023', plan: electronica2023, reglas: reglasElectronica2023, oferta: ofertaElectronica2023 },
  { id: 'utn-frvm-civil-2023', plan: civil2023 },
  { id: 'utn-frvm-industrial-2023', plan: industrial2023 },
  { id: 'utn-frvm-mecanica-2023', plan: mecanica2023 },
  { id: 'utn-frvm-quimica-2023', plan: quimica2023 },
];

export const registro = crearRegistro(ENTRADAS, calendarioJson);
export const catalogoPlanes = catalogoDe(registro);

/** La referencia del plan guardado en el perfil (undefined = todavía no hay perfil: plan por defecto sin aviso). */
export function referenciaDePlan(planId: string | undefined): ReferenciaPlan {
  return referenciaDe(registro, planId);
}
