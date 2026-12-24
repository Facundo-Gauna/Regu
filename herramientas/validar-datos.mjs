#!/usr/bin/env node
// Valida los archivos de datos de referencia (planes, calendarios, reglas y oferta de otras carreras).
// Uso: node herramientas/validar-datos.mjs [archivo.json ...]
// Sin argumentos valida todo lo que hay en datos/planes, datos/calendarios, datos/reglas y datos/oferta.
// Una oferta y un archivo de reglas se validan contra el plan de datos/planes cuyo id es su planId.
// Sale con código 1 si hay errores. Las advertencias no hacen fallar.
// La lógica vive en src/datos/validar.ts (la comparte con la app).

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, validarOferta, validarReglas } from '../src/datos/validar.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

function jsonDe(...dirs) {
  const out = [];
  for (const dir of dirs) {
    try {
      for (const f of readdirSync(join(raiz, dir))) if (f.endsWith('.json')) out.push(join(raiz, dir, f));
    } catch { /* carpeta inexistente */ }
  }
  return out;
}
const archivosPorDefecto = () => jsonDe('datos/planes', 'datos/calendarios', 'datos/reglas', 'datos/oferta');

/** Planes de referencia por id, para validar las ofertas contra su plan. */
function planesPorId() {
  const planes = new Map();
  for (const archivo of jsonDe('datos/planes')) {
    try {
      const p = JSON.parse(readFileSync(archivo, 'utf8'));
      if (p && p.tipo === 'plan') planes.set(p.id, p);
    } catch { /* el JSON roto lo informa la validación del propio plan */ }
  }
  return planes;
}

const archivos = process.argv.length > 2 ? process.argv.slice(2) : archivosPorDefecto();
let totalErrores = 0;
let planes;
for (const archivo of archivos) {
  let datos;
  try {
    datos = JSON.parse(readFileSync(archivo, 'utf8'));
  } catch (e) {
    console.log(`✗ ${archivo}: JSON inválido (${e.message})`);
    totalErrores++;
    continue;
  }
  let resultado;
  if (datos && datos.tipo === 'oferta') {
    planes ??= planesPorId();
    const plan = planes.get(datos.planId);
    resultado = plan ? validarOferta(datos, plan) : { errores: [`oferta: el plan '${String(datos.planId)}' no está en datos/planes`], avisos: [] };
  } else if (datos && datos.tipo === 'reglas') {
    planes ??= planesPorId();
    const plan = planes.get(datos.planId);
    resultado = plan ? validarReglas(datos, plan) : { errores: [`reglas: el plan '${String(datos.planId)}' no está en datos/planes`], avisos: [] };
  } else {
    resultado = validar(datos);
  }
  const { errores, avisos } = resultado;
  const nombre = relative(raiz, archivo) || archivo;
  console.log(`${errores.length ? '✗' : '✓'} ${nombre}: ${errores.length} errores, ${avisos.length} advertencias`);
  for (const e of errores) console.log(`   ERROR  ${e}`);
  for (const a of avisos) console.log(`   aviso  ${a}`);
  totalErrores += errores.length;
}
process.exitCode = totalErrores ? 1 : 0; // sin process.exit(): cortaría la salida que falta escribir
