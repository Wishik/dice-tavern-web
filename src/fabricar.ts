import type { ObjetoBase } from './data';
import { normalizarTexto } from './data';
import type { Item } from './types';
import { precioPC } from './contenedores';

/**
 * Botón Fabricar (PDF v1.0): las herramientas de artesano fabrican lo de su columna Fabricar.
 * Materiales = la mitad del precio del objeto; gasta 1 uso de la herramienta.
 */

const n = (s: string) => normalizarTexto(s);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BEBIDA_ALCOHOL = /cerveza|sidra|hidromiel|vino|aguardiente|\bron\b|ginebra|whisky|licor|brandy/i;

/** Objetos de la base que fabrica esta herramienta (según su campo Fabricar). */
export function fabricables(tool: Item, base: ObjetoBase[]): ObjetoBase[] {
  let texto = tool.detalles?.['Fabricar'] ?? '';
  if (!texto) return [];
  const res = new Map<string, ObjetoBase>();
  const add = (o: ObjetoBase) => { if (!o.item) res.set(o.nombre, o); };
  // Grupos escritos con palabras.
  const salvo = texto.match(/todas las armas cuerpo a cuerpo salvo ([^;]*)/i);
  if (salvo) {
    const fuera = salvo[1].split(/,\s*|\s+y\s+/).map(n);
    base.filter((o) => o.tipo === 'arma' && /cuerpo a cuerpo/i.test(o.tipoM ?? '') && !fuera.includes(n(o.nombre))).forEach(add);
    texto = texto.replace(salvo[0], '');
  }
  if (/armaduras medias \(salvo pieles\) y pesadas/i.test(texto)) {
    base.filter((o) => o.tipo === 'armadura' && /media|pesada/i.test(o.tipoM ?? '') && !/pieles/i.test(o.nombre)).forEach(add);
    texto = texto.replace(/armaduras medias \(salvo pieles\) y pesadas(, con sus guanteletes)?/i, '');
  }
  if (/todas las cervezas, vinos y licores/i.test(texto)) {
    base.filter((o) => o.liquido && BEBIDA_ALCOHOL.test(o.nombre)).forEach(add);
    texto = texto.replace(/todas las cervezas, vinos y licores/i, '');
  }
  if (/\(todas las variantes\)/i.test(texto)) {
    texto = texto.replace(/([^,;]+?)\s*\(todas las variantes\)/gi, (_, x: string) => { base.filter((o) => n(o.nombre).startsWith(n(x.trim()))).forEach(add); return ''; });
  }
  if (/obras de arte/i.test(texto)) {
    const arte = base.filter((o) => /obra de arte/i.test(o.subtipo ?? ''));
    const cuadros = arte.filter((o) => /cuadro|retrato|pintura|lienzo|tapiz/i.test(o.nombre));
    (cuadros.length ? cuadros : arte).forEach(add);
    texto = texto.replace(/cuadros y retratos \(obras de arte\)/i, '');
  }
  if (/todos los venenos/i.test(texto)) {
    base.filter((o) => /^veneno$/i.test(o.subtipo ?? '')).forEach(add);
    texto = texto.replace(/todos los venenos( \([^)]*\))?/i, '');
  }
  if (/pergamino de conjuro/i.test(texto)) {
    base.filter((o) => /^pergamino de conjuro/i.test(o.nombre)).forEach(add);
    texto = texto.replace(/pergamino de conjuro \([^)]*\)/i, '');
  }
  texto = texto.replace(/^[^:;,]*:\s*/, (m) => (/toda la comida|disfraz/i.test(m) ? '' : m));
  // Nombres exactos: de más largo a más corto, sin solaparse («Bolsa grande» antes que «Bolsa»).
  let resto = ` ${texto} `;
  for (const o of [...base].sort((a, b) => b.nombre.length - a.nombre.length)) {
    const re = new RegExp(`(?<![\\p{L}])${esc(o.nombre)}(?![\\p{L}])`, 'iu');
    if (re.test(resto)) { add(o); resto = resto.replace(re, ' · '); }
  }
  // Lo que queda suelto: todos los que empiezan así («Cuerda» → Cuerda de cáñamo, de seda…; «Elixir»; «Tienda»).
  for (const t of resto.split(/[;,·]|\s+y\s+/).map((x) => x.trim()).filter((x) => x.length >= 4 && !/^(con sus|disfraz|ropa que)/i.test(x))) {
    base.filter((o) => n(o.nombre).startsWith(n(t))).forEach(add);
  }
  return [...res.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Materiales: la mitad del precio (en piezas de cobre, redondeando hacia arriba). `ahorro`: lo que no hace falta pagar (el recipiente que ya tienes). */
export const costeMateriales = (o: ObjetoBase, ahorro = 0) => Math.max(0, Math.ceil(precioPC(o.precio) / 2) - ahorro);
