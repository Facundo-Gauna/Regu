// Contraste de los colores en cada tono: los textos y cuadros tienen que verse en todos (WCAG AA).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src/app/estilos.css'), 'utf8');

/** Variables declaradas en el primer bloque cuyo selector contiene `selector`. */
function bloque(selector: string): Record<string, string> {
  const i = css.indexOf(selector);
  assert.ok(i >= 0, `falta ${selector}`);
  const abre = css.indexOf('{', i);
  const cierra = css.indexOf('}', abre);
  const vars: Record<string, string> = {};
  for (const m of css.slice(abre + 1, cierra).matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]!] = m[2]!.trim();
  return vars;
}

const base = bloque(':root {');
const oscuro = bloque(":root[data-tema='oscuro'], :root[data-tema='violeta'], :root[data-tema='oceano'] {");
const autoOscuro = bloque(':root:not([data-tema]) {');
const tema = (t: string) => bloque(`:root[data-tema='${t}'] {`);
const TONOS: Record<string, Record<string, string>> = {
  claro: base,
  'auto oscuro': { ...base, ...autoOscuro },
  oscuro: { ...base, ...oscuro },
  utn: { ...base, ...tema('utn') },
  atardecer: { ...base, ...tema('atardecer') },
  violeta: { ...base, ...oscuro, ...tema('violeta') },
  oceano: { ...base, ...oscuro, ...tema('oceano') },
};

function color(vars: Record<string, string>, nombre: string): string {
  let v = vars[nombre];
  for (let i = 0; v && v.startsWith('var(') && i < 10; i++) v = vars[v.slice(6, -1)];
  assert.ok(v && /^#[0-9a-f]{6}$/i.test(v), `--${nombre} no es un color resoluble: ${v}`);
  return v!;
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contraste = (a: string, b: string) => { const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

const ESTADOS = ['aprobada', 'regular', 'cursando', 'habilitada', 'bloqueada', 'recursar'];
const TEXTO: [string, string][] = [
  ...['fondo', 'superficie', 'superficie-2'].flatMap(f => [['texto', f], ['texto-suave', f], ['enlace', f]] as [string, string][]),
  ['cromo-texto', 'cromo'], ['cromo-suave', 'cromo'],
  ['accion-texto', 'accion'], ['accion-texto', 'accion-hover'], ['activo-fg', 'activo-bg'], ['sobre-marca', 'marca'],
  ...ESTADOS.map(e => [`${e}-fg`, `${e}-bg`] as [string, string]),
  // Texto encima del color fuerte (sellos, días de examen, pasos hechos, botón de peligro)
  ['aprobada-sobre', 'aprobada-fuerte'], ['regular-sobre', 'regular-fuerte'], ['peligro-sobre', 'peligro'],
];
const GRAFICO: [string, string][] = [
  ['borde-campo', 'superficie'], ['foco', 'fondo'], ['cromo-acento', 'cromo'], ['peligro', 'superficie'],
  ...ESTADOS.filter(e => e !== 'bloqueada').map(e => [`${e}-fuerte`, 'superficie'] as [string, string]),
];

for (const [tono, vars] of Object.entries(TONOS)) {
  test(`contraste en el tono ${tono}: textos ≥ 4.5 y bordes o marcas ≥ 3`, () => {
    const fallas = [
      ...TEXTO.map(([a, b]) => [a, b, contraste(color(vars, a), color(vars, b)), 4.5] as const),
      ...GRAFICO.map(([a, b]) => [a, b, contraste(color(vars, a), color(vars, b)), 3] as const),
    ].filter(([, , c, min]) => c < min).map(([a, b, c]) => `--${a} sobre --${b}: ${c.toFixed(2)}`);
    assert.deepEqual(fallas, []);
  });
}
