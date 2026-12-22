type Hijo = Node | string | number | null | undefined | false;
type Props = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;

function aplicar(el: Element, props: Props, hijos: Hijo[]) {
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const h of hijos) {
    // append() inserta los textos como nodos de texto: nunca se interpretan como HTML.
    if (h !== null && h !== undefined && h !== false) el.append(h instanceof Node ? h : String(h));
  }
}

/** Crea un elemento. Los props con función se registran como eventos. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props = {}, ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  aplicar(el, props, hijos);
  return el;
}

export function svg(tag: string, props: Props = {}, ...hijos: Hijo[]): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  aplicar(el, props, hijos);
  return el;
}

export function $<T extends Element = HTMLElement>(selector: string, raiz: ParentNode = document): T {
  const el = raiz.querySelector<T>(selector);
  if (!el) throw new Error(`No existe ${selector}`);
  return el;
}

/** Solo se enlaza a https; cualquier otro esquema se descarta. */
export function urlSegura(url: string | null): string | null {
  try {
    return url && new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Tabla con encabezados asociados, dentro de una zona desplazable con teclado. */
export function tabla(titulo: string, columnas: string[], filas: Hijo[][]): HTMLElement {
  return h('div', { class: 'tabla', role: 'region', 'aria-label': titulo, tabindex: 0 },
    h('table', {},
      h('caption', {}, titulo),
      h('thead', {}, h('tr', {}, ...columnas.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, ...filas.map(([primera, ...resto]) =>
        h('tr', {}, h('th', { scope: 'row' }, primera), ...resto.map((c) => h('td', {}, c)))))));
}
