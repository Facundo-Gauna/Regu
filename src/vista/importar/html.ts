// Lector de HTML chico y tolerante, sin DOM: sirve igual en el navegador y en las pruebas con Node (que no tiene DOMParser).
// Alcanza para las páginas guardadas del campus (Moodle) y de autogestión: atributos con o sin comillas, etiquetas que no
// se cierran (<br>, <p>, <td>), comentarios y scripts. No ejecuta nada: solo arma un árbol de nodos y texto.

export interface Nodo {
  tag: string;
  attrs: Record<string, string>;
  hijos: (Nodo | string)[];
}

const VACIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const CRUDOS = new Set(['script', 'style', 'textarea', 'title']);
const BLOQUES = new Set(['p', 'div', 'table', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'header', 'footer', 'form']);
const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
  uuml: 'ü', ordm: 'º', ordf: 'ª', deg: '°', iquest: '¿', iexcl: '¡',
};

export function decodificar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (todo, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : todo;
    }
    return ENTIDADES[e] ?? todo;
  });
}

const RE_ATRIBUTO = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const RE_ETIQUETA = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/y;

function leerAtributos(s: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of s.matchAll(RE_ATRIBUTO)) attrs[m[1]!.toLowerCase()] = decodificar(m[2] ?? m[3] ?? m[4] ?? '');
  return attrs;
}

/** Arma el árbol. La raíz es un nodo `#raiz`. */
export function parsearHtml(html: string): Nodo {
  const raiz: Nodo = { tag: '#raiz', attrs: {}, hijos: [] };
  const pila: Nodo[] = [raiz];
  const actual = () => pila[pila.length - 1]!;
  const texto = (t: string) => { if (t) actual().hijos.push(decodificar(t)); };
  /** Cierra hasta el último `tag` abierto, sin pasar por encima de un límite (por ejemplo, la tabla). */
  const cerrarHasta = (tags: Set<string>, limites: Set<string>) => {
    for (let i = pila.length - 1; i > 0; i--) {
      const t = pila[i]!.tag;
      if (tags.has(t)) { pila.length = i; return; }
      if (limites.has(t)) return;
    }
  };
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { texto(html.slice(i)); break; }
    texto(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const fin = html.indexOf('-->', lt + 4);
      i = fin < 0 ? html.length : fin + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const fin = html.indexOf('>', lt);
      i = fin < 0 ? html.length : fin + 1;
      continue;
    }
    RE_ETIQUETA.lastIndex = lt;
    const m = RE_ETIQUETA.exec(html);
    if (!m) { texto('<'); i = lt + 1; continue; }
    i = RE_ETIQUETA.lastIndex;
    const tag = m[2]!.toLowerCase();
    if (m[1]) {
      // Cierre: si no está abierta, se ignora
      for (let k = pila.length - 1; k > 0; k--) if (pila[k]!.tag === tag) { pila.length = k; break; }
      continue;
    }
    // Cierres implícitos, como hace el navegador
    if (tag === 'td' || tag === 'th') cerrarHasta(new Set(['td', 'th']), new Set(['tr', 'table']));
    else if (tag === 'tr') cerrarHasta(new Set(['tr']), new Set(['table', 'tbody', 'thead', 'tfoot']));
    else if (tag === 'tbody' || tag === 'thead' || tag === 'tfoot') cerrarHasta(new Set(['tbody', 'thead', 'tfoot']), new Set(['table']));
    else if (tag === 'li') cerrarHasta(new Set(['li']), new Set(['ul', 'ol']));
    else if (tag === 'option') cerrarHasta(new Set(['option']), new Set(['select']));
    if (BLOQUES.has(tag)) cerrarHasta(new Set(['p']), new Set(['td', 'th', 'li', 'div', 'body', 'table']));
    const nodo: Nodo = { tag, attrs: leerAtributos(m[3] ?? ''), hijos: [] };
    actual().hijos.push(nodo);
    if (VACIOS.has(tag) || m[0].endsWith('/>')) continue;
    if (CRUDOS.has(tag)) {
      const fin = html.toLowerCase().indexOf(`</${tag}`, i);
      const contenido = html.slice(i, fin < 0 ? html.length : fin);
      if (contenido) nodo.hijos.push(tag === 'title' || tag === 'textarea' ? decodificar(contenido) : contenido);
      const cierre = fin < 0 ? -1 : html.indexOf('>', fin);
      i = cierre < 0 ? html.length : cierre + 1;
      continue;
    }
    pila.push(nodo);
  }
  return raiz;
}

export const clases = (n: Nodo): string[] => (n.attrs['class'] ?? '').split(/\s+/).filter(Boolean);
export const tieneClase = (n: Nodo, c: string): boolean => clases(n).includes(c);

/** Todos los nodos que cumplen la condición, en orden de documento. No entra en los que coinciden si `profundo` es false. */
export function buscar(n: Nodo, cumple: (x: Nodo) => boolean, profundo = true): Nodo[] {
  const res: Nodo[] = [];
  const recorrer = (x: Nodo) => {
    for (const h of x.hijos) {
      if (typeof h === 'string') continue;
      if (cumple(h)) {
        res.push(h);
        if (!profundo) continue;
      }
      recorrer(h);
    }
  };
  recorrer(n);
  return res;
}

export const primero = (n: Nodo, cumple: (x: Nodo) => boolean): Nodo | undefined => buscar(n, cumple)[0];

/** Lo que no es contenido para leer: scripts, menús de acciones y textos solo para lectores de pantalla. */
function oculto(n: Nodo): boolean {
  if (n.tag === 'script' || n.tag === 'style' || n.tag === 'template' || n.tag === 'noscript') return true;
  const c = clases(n);
  return c.includes('sr-only') || c.includes('visually-hidden') || c.includes('accesshide') || c.includes('action-menu');
}

/** Texto visible del nodo, con los espacios juntados. */
export function textoDe(n: Nodo): string {
  const partes: string[] = [];
  const recorrer = (x: Nodo) => {
    for (const h of x.hijos) {
      if (typeof h === 'string') partes.push(h);
      else if (h.tag === 'br') partes.push(' ');
      else if (!oculto(h)) {
        if (BLOQUES.has(h.tag)) partes.push(' ');
        recorrer(h);
        if (BLOQUES.has(h.tag)) partes.push(' ');
      }
    }
  };
  recorrer(n);
  return partes.join('').replace(/\s+/g, ' ').trim();
}

const FIN_DE_LINEA = new Set([...BLOQUES, 'tr', 'li', 'br', 'dt', 'dd', 'thead', 'tbody', 'article', 'aside', 'nav', 'main']);

/** Texto con renglones, como al copiar la página: las filas en líneas y las celdas separadas por tabulaciones. */
export function textoConLineas(n: Nodo): string {
  const partes: string[] = [];
  const recorrer = (x: Nodo) => {
    for (const h of x.hijos) {
      if (typeof h === 'string') partes.push(h.replace(/\s+/g, ' '));
      else if (h.tag === 'br') partes.push('\n');
      else if (!oculto(h) && h.tag !== 'head') {
        recorrer(h);
        if (h.tag === 'td' || h.tag === 'th') partes.push('\t');
        else if (FIN_DE_LINEA.has(h.tag)) partes.push('\n');
      }
    }
  };
  recorrer(n);
  return partes.join('').split('\n')
    // Acá los espacios ya son de a uno: solo quedan espacios y tabulaciones. Se recorta cada celda y después el renglón.
    .map(l => l.split('\t').map(c => c.trim()).join('\t').trim()).filter(Boolean).join('\n');
}
