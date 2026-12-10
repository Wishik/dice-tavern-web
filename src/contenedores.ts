import type { ObjetoBase } from './data';
import type { Item, Personaje, Tamano } from './types';
import { esContenedorAlgo, esRiqueza, huecosDentro, huecosSuelto, tamanoDe } from './huecos';
import { leerPrecio, uid } from './rules';

/**
 * Contenedores con contenido y líquidos (PDF v1.0: «Contenedores y su contenido», «Líquidos», «Líquidos y objetos juntos»).
 * Un líquido va siempre dentro de un recipiente (Item.liquido) y se mide en dosis; no ocupa huecos.
 */

/** Recipiente de líquido: los recipientes y los rígidos que admiten líquidos (barrilete, barrica, barril). */
export const esRecipiente = (it: Item | null | undefined) => !!it && (it.tipo === 'recipiente' || (it.tipo === 'contenedor' && (it.dosisMax ?? 0) > 0));
/** Admite objetos dentro (bolsas, sacos, cofres… y recipientes por su boca). Las mochilas y los de munición tienen sus propias reglas. */
export const admiteObjetos = (it: Item | null | undefined) => !!it && (it.tipo === 'contenedor' || it.tipo === 'recipiente');
/** Vial, frasco, botella de cristal y jarro: cristal o cerámica. */
export const esFragil = (it: Item) => /^(vial|frasco|botella de cristal|jarro)/i.test(it.subtipo ?? it.nombre);

const DESPLAZA: Record<Tamano, number> = { diminuto: 0.5, pequeno: 10, mediano: 50, grande: 100, enorme: 150, gargantuesco: 400 };
/** Dosis que desplaza un objeto sumergido (diminuto ½, pequeño 10, mediano 50, grande 100, enorme 150). */
export const desplaza = (it: Item) => DESPLAZA[tamanoDe(it)] * Math.max(1, it.cantidad || 1);
const ORDEN: Tamano[] = ['diminuto', 'pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'];
const hasta = (it: Item, t: Tamano) => ORDEN.indexOf(tamanoDe(it)) <= ORDEN.indexOf(t);
/** Dosis libres de un recipiente (con su líquido y lo que lleve sumergido). */
export const dosisLibres = (c: Item) => Math.floor((c.dosisMax ?? 0) - (c.liquido?.dosis ?? 0) - (c.contenido ?? []).reduce((s, y) => s + desplaza(y), 0));

/** Por qué no cabe `it` dentro de `c` (null si cabe). `soloRiquezas`: bolsas del Monedero. */
export function motivoNoCabe(c: Item, it: Item, soloRiquezas = false): string | null {
  if (c.id === it.id) return 'Un contenedor no cabe dentro de sí mismo.';
  if (it.tipo === 'mochila') return 'Una mochila no se guarda dentro de un contenedor.';
  if (soloRiquezas && !esRiqueza(it)) return 'En el Monedero solo van riquezas (monedas, gemas, obras de arte y joyas).';
  const dentro = c.contenido ?? [];
  if (c.tipo === 'recipiente') {
    const boca = c.boca ?? 'estrecha';
    const sub = (c.subtipo ?? c.nombre).toLowerCase();
    if (esContenedorAlgo(it) && !hasta(it, 'diminuto')) return 'No pasa por la boca.';
    if (boca === 'estrecha' && !hasta(it, 'diminuto')) return 'Boca estrecha: solo caben objetos diminutos.';
    if (boca === 'mediana' && !hasta(it, 'pequeno')) return 'Boca mediana: solo caben objetos pequeños o diminutos.';
    if (boca === 'ancha') {
      if (/cubo/.test(sub)) { if (!hasta(it, 'mediano')) return 'En el cubo cabe como mucho un objeto mediano.'; if (tamanoDe(it) === 'mediano' && ((it.cantidad || 1) > 1 || dentro.some((y) => tamanoDe(y) === 'mediano'))) return 'En el cubo cabe un solo objeto mediano.'; }
      else if (!hasta(it, 'pequeno')) return 'En la olla solo caben objetos pequeños o diminutos.';
    }
    return dosisLibres(c) >= desplaza(it) ? null : `No cabe: quedan ${Math.max(0, dosisLibres(c))} dosis libres y desplaza ${desplaza(it)}.`;
  }
  if (c.tipo !== 'contenedor') return 'Aquí no se puede guardar nada.';
  const cap = c.capacidad ?? 1;
  const usados = huecosDentro([...dentro, it]);
  if (usados > cap) return `No cabe: ocuparía ${usados} huecos y caben ${cap}.`;
  if ((c.dosisMax ?? 0) > 0 && c.liquido && dosisLibres(c) < desplaza(it)) return `No cabe: el líquido deja ${Math.max(0, dosisLibres(c))} dosis libres.`;
  return null;
}
/** Mete `it` en `c`, juntándolo con la pila igual (mismo nombre, tipo, subtipo y precio). */
export function meterDentro(c: Item, it: Item) {
  c.contenido ??= [];
  const igual = c.contenido.find((y) => y.nombre === it.nombre && y.tipo === it.tipo && y.subtipo === it.subtipo && y.precio === it.precio && !y.contenido?.length && !y.liquido && !it.liquido && !it.contenido?.length);
  if (igual) igual.cantidad += it.cantidad; else c.contenido.push(it);
}

/** Busca un objeto por id en la mochila, el cinturón, el equipo y dentro de sus contenedores. */
export function porId(p: Personaje, id: string): Item | null {
  const ver = (l: (Item | null | undefined)[]): Item | null => {
    for (const it of l) { if (!it) continue; if (it.id === id) return it; const d = (it.contenido ? ver(it.contenido) : null) ?? (it.bolsillos ? ver(it.bolsillos.map((b) => b.item)) : null); if (d) return d; }
    return null;
  };
  return ver(p.mochila) ?? ver(p.cinturon.items) ?? ver(Object.values(p.equipo)) ?? ver(Object.values(p.equipo.mochila?.atado ?? {}).flat());
}
/** La lista (mochila, cinturón, enganche o contenido) donde está el objeto con ese id. */
export function listaDe(p: Personaje, id: string): Item[] | null {
  const ver = (l: Item[]): Item[] | null => {
    if (l.some((y) => y.id === id)) return l;
    for (const it of l) if (it.contenido) { const d = ver(it.contenido); if (d) return d; }
    return null;
  };
  const equipo = Object.values(p.equipo).filter((y): y is Item => !!y);
  for (const e of equipo) if (e.contenido) { const d = ver(e.contenido); if (d) return d; }
  return ver(p.mochila) ?? ver(p.cinturon.items) ?? Object.values(p.equipo.mochila?.atado ?? {}).map((l) => ver(l ?? [])).find(Boolean) ?? null;
}

// ---------------------------------------------------------------- Líquidos
/** Recipientes de la base, de menor a mayor (los que se ofrecen al comprar un líquido). */
export const recipientesBase = (base: ObjetoBase[]) => base.filter((o) => (o.dosisMax ?? 0) > 0).sort((a, b) => (a.dosisMax ?? 0) - (b.dosisMax ?? 0));
/** Es un líquido: las bebidas y lo que se vende ya envasado (pociones, aceite, ácido…). */
export const esLiquidoBase = (o: ObjetoBase) => !!o.liquido || !!o.recipiente;
const pc = (s: string | undefined) => { const r = s ? leerPrecio(s) : null; if (!r) return 0; return Math.round(r.cantidad * ({ PC: 1, PP: 10, PE: 20, PO: 100, PL: 1000, PM: 10000 } as Record<string, number>)[r.moneda]); };
export const precioPC = pc;
/** Recipiente habitual de un líquido envasado («Vial (se recupera)» → Vial). */
export const recipienteHabitual = (o: ObjetoBase, base: ObjetoBase[]) => {
  const n = (o.recipiente ?? '').split(/[\s(]/)[0].toLowerCase();
  return recipientesBase(base).find((r) => r.nombre.toLowerCase().startsWith(n)) ?? null;
};
/**
 * Precio de una dosis a granel, en piezas de cobre (con decimales):
 * envasados → precio a granel del recipiente habitual entre sus dosis; bebidas → precio por uso entre las dosis por uso.
 */
export function precioDosis(o: ObjetoBase, base: ObjetoBase[]): number {
  if (o.precioGranel) { const r = recipienteHabitual(o, base); return pc(o.precioGranel) / Math.max(1, r?.dosisMax ?? 1); }
  return pc(o.precio) / Math.max(1, o.gasto?.n ?? 1);
}
/** Precio envasado: las dosis que caben a precio de granel (redondeando hacia arriba al cobre) más el recipiente vacío. */
export const precioEnvasado = (o: ObjetoBase, r: ObjetoBase, base: ObjetoBase[]) => Math.ceil((r.dosisMax ?? 0) * precioDosis(o, base) - 1e-9) + pc(r.precio);
/** Precio a granel de n dosis (redondeando hacia arriba al cobre). */
export const precioGranel = (o: ObjetoBase, n: number, base: ObjetoBase[]) => Math.ceil(n * precioDosis(o, base) - 1e-9);

/** El líquido como objeto (sin huecos: los ocupa el recipiente). */
export function itemLiquido(o: ObjetoBase): Item {
  const it: Item = { id: uid(), nombre: o.nombre, descripcion: o.descripcion ?? '', precio: o.precio ?? '', cantidad: 1, tipo: 'consumible', tipoM: o.tipoM ?? 'Consumible', subtipo: o.subtipo ?? o.nombre, detalles: o.detalles };
  if (o.gasto) it.gasto = structuredClone(o.gasto);
  return it;
}
/** Un recipiente nuevo de la base, lleno del líquido (cantidad: cuántos iguales). */
export function envasar(o: ObjetoBase, r: ObjetoBase, cantidad = 1): Item {
  return {
    id: uid(), nombre: r.nombre, descripcion: r.descripcion ?? '', precio: r.precio ?? '', cantidad, tipo: r.tipo, tipoM: r.tipoM, subtipo: r.subtipo ?? r.nombre, tamano: r.tamano,
    ocupa: r.ocupa, capacidad: r.capacidad, clase: r.clase, dosisMax: r.dosisMax, boca: r.boca, gasto: r.gasto ? structuredClone(r.gasto) : { tipo: 'ninguno', texto: 'Ninguno' }, detalles: r.detalles,
    liquido: { item: itemLiquido(o), dosis: r.dosisMax ?? 0 },
  };
}
/** ¿Se puede verter este líquido en el recipiente? Vacío, o con el mismo líquido y sitio. */
export const puedeVerter = (c: Item, liquido: string) => esRecipiente(c) && (!c.liquido || c.liquido.item.nombre === liquido) && dosisLibres(c) > 0;
/** Recipientes del personaje (en la mochila, el cinturón y la cantimplora atada) donde cabe ese líquido. */
export function recipientesPara(p: Personaje, liquido: string): Item[] {
  const atados = Object.values(p.equipo.mochila?.atado ?? {}).flat();
  return [...p.mochila, ...p.cinturon.items, ...atados].filter((c) => puedeVerter(c, liquido));
}
/** Separa una unidad de un montón de recipientes iguales (para llenar o vaciar solo uno). Devuelve la unidad. */
export function separarUno(lista: Item[], c: Item): Item {
  if ((c.cantidad || 1) <= 1) return c;
  c.cantidad -= 1;
  const uno = { ...structuredClone(c), id: uid(), cantidad: 1 };
  lista.splice(lista.indexOf(c) + 1, 0, uno);
  return uno;
}
/** Vierte n dosis en el recipiente (con el líquido dado). */
export function verter(c: Item, liquido: Item, n: number) {
  if (c.liquido) c.liquido.dosis += n; else c.liquido = { item: liquido, dosis: n };
}
/** Pasa líquido de un recipiente a otro (lleva 1 minuto). Devuelve las dosis pasadas. */
export function trasvasar(de: Item, a: Item, n?: number): number {
  if (!de.liquido || !puedeVerter(a, de.liquido.item.nombre)) return 0;
  const k = Math.min(n ?? de.liquido.dosis, de.liquido.dosis, dosisLibres(a));
  if (k <= 0) return 0;
  verter(a, structuredClone(de.liquido.item), k);
  de.liquido.dosis -= k;
  if (de.liquido.dosis <= 0) delete de.liquido;
  return k;
}
/** Huecos que ocuparía (para avisar al mover). */
export const huecosLleno = (it: Item) => huecosSuelto(it);
