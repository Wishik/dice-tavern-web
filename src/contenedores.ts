import { baseCargada, itemDeBase, type ObjetoBase } from './data';
import type { Item, Personaje, Tamano } from './types';
import { NOMBRE_TIPO, capacidadU, esContenedorAlgo, esExclusivo, esRigido, esRiqueza, huecosCapacidad, huecosSuelto, huecosUsadosEn, tamanoDe, unidadesDentro } from './huecos';
import { firmaObjeto, leerPrecio, uid } from './rules';

/**
 * Contenedores con contenido y líquidos (PDF v1.0: «Contenedores y su contenido», «Líquidos», «Líquidos y objetos juntos»).
 * Un líquido va siempre dentro de un recipiente (Item.liquido) y no ocupa huecos. v1.5: el recipiente guarda litros
 * y el líquido se gasta en usos (cada líquido dice cuánto es un uso); los usos que caben se redondean hacia abajo.
 */

/** Recipiente de líquido: los recipientes y los rígidos que admiten líquidos (barrilete, barrica, barril). */
export const esRecipiente = (it: Item | null | undefined) => !!it && (it.tipo === 'recipiente' || (it.tipo === 'contenedor' && (it.litros ?? 0) > 0));
/** Admite objetos dentro (bolsas, sacos, cofres… y recipientes por su boca). Las mochilas y los de munición tienen sus propias reglas. */
export const admiteObjetos = (it: Item | null | undefined) => !!it && (it.tipo === 'contenedor' || it.tipo === 'recipiente');
/** Vial, frasco, botella de cristal y jarro (cristal o cerámica), y las jarras, copas y vasos de licor de barro o de cristal. */
export const esFragil = (it: Item) => /^(vial|frasco|botella de cristal|jarro\b)/i.test(it.subtipo ?? it.nombre) || /^(barro|cristal)$/i.test(it.detalles?.['Material'] ?? '');

const DESPLAZA: Record<Tamano, number> = { diminuto: 0.05, pequeno: 1, mediano: 5, grande: 10, enorme: 15, gargantuesco: 40 };
/** Litros que desplaza un objeto sumergido (diminuto 0,05, pequeño 1, mediano 5, grande 10, enorme 15). */
export const desplaza = (it: Item) => DESPLAZA[tamanoDe(it)] * Math.max(1, it.cantidad || 1);
const EPS = 1e-9;
/** Litros con dos decimales como mucho, a la española («0,25»). */
export const fmtL = (x: number) => `${(Math.round(x * 100) / 100).toLocaleString('es-ES')} L`;
type Liq = { nombre: string; litrosUso?: number; soloEn?: string };
/** Lo que mide un uso de un líquido, en litros (agua, vino… 0,25; cerveza 0,5; licor 0,1; pociones y venenos, 1 vial). */
export function litrosUso(l: Liq): number {
  if (l.litrosUso) return l.litrosUso;
  const b = baseCargada()?.find((o) => o.nombre === l.nombre);
  if (b?.litrosUso) return b.litrosUso;
  const n = l.nombre.toLowerCase();
  if (/bendita|fuego de alquimista/.test(n)) return 0.5;
  if (/cerveza|sidra|hidromiel/.test(n)) return 0.5;
  if (/^(agua|leche|zumo|infusi|t[eé] |vino|aceite)/.test(n)) return 0.25;
  return 0.1;
}
/** ¿Admite este recipiente ese líquido? (fuego de alquimista y agua bendita, solo en su frasco). */
const admiteLiquido = (c: { subtipo?: string; nombre: string }, l: Liq) => !l.soloEn || (c.subtipo ?? c.nombre).toLowerCase().startsWith(l.soloEn.toLowerCase());
const desplazado = (c: Item) => (c.contenido ?? []).reduce((s, y) => s + desplaza(y), 0);
/** Litros libres de un recipiente (con su líquido y lo que lleve sumergido). */
export const litrosLibres = (c: Item) => (c.litros ?? 0) - (c.liquido ? c.liquido.usos * litrosUso(c.liquido.item) : 0) - desplazado(c);
/** Usos de ese líquido (o del que lleva) que aún caben. */
export const usosLibres = (c: Item, l: Liq | undefined = c.liquido?.item) => (l && admiteLiquido(c, l) ? Math.max(0, Math.floor(litrosLibres(c) / litrosUso(l) + EPS)) : 0);
/** Usos de ese líquido (o del que lleva) que caben en total, con lo que lleve sumergido. */
export const usosCaben = (c: Item, l: Liq | undefined = c.liquido?.item) => (l && admiteLiquido(c, l) ? Math.max(0, Math.floor(((c.litros ?? 0) - desplazado(c)) / litrosUso(l) + EPS)) : 0);
/** Usos que caben en un recipiente nuevo de la base. */
export const usosEnBase = (r: ObjetoBase, l: Liq) => (admiteLiquido(r, l) ? Math.floor((r.litros ?? 0) / litrosUso(l) + EPS) : 0);
/** «Agua 5/8 usos» o «Vacío (2 L)». */
export const textoLiquido = (c: Item) => c.liquido ? `${c.liquido.item.nombre} ${c.liquido.usos}/${usosCaben(c)} ${c.liquido.usos === 1 && usosCaben(c) === 1 ? 'uso' : 'usos'}` : `vacío, ${fmtL(c.litros ?? 0)}`;
const ORDEN: Tamano[] = ['diminuto', 'pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'];
const hasta = (it: Item, t: Tamano) => ORDEN.indexOf(tamanoDe(it)) <= ORDEN.indexOf(t);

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
    return litrosLibres(c) + EPS >= desplaza(it) ? null : `No cabe: quedan ${fmtL(Math.max(0, litrosLibres(c)))} libres y desplaza ${fmtL(desplaza(it))}.`;
  }
  if (c.tipo !== 'contenedor') return 'Aquí no se puede guardar nada.';
  if (c.tamano && !hasta(it, c.tamano)) return `No cabe: es más grande que el contenedor (${c.tamano}).`;
  const cap = capacidadU(c);
  const despues = [...dentro, it];
  const usados = unidadesDentro(c, despues), antes = unidadesDentro(c, dentro);
  const huecos = huecosUsadosEn(c, despues), hc = huecosCapacidad(c);
  const vol = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  // Катя 30-dic: explicar el porqué cuando el contenedor pasaría de «solo un tipo» a mezcla (se pierde el aprovechamiento).
  const pasaAMezcla = dentro.length > 0 && esExclusivo(dentro, c) && !esExclusivo(despues, c);
  if (pasaAMezcla && (usados > cap + 1e-9 || huecos > hc)) {
    const de = esRiqueza(dentro[0]) ? 'riquezas' : esRigido(c) ? `la misma categoría que lo de dentro (${NOMBRE_TIPO[dentro[0].tipo] ?? dentro[0].tipo})` : `«${dentro[0].subtipo ?? dentro[0].nombre}»`;
    const ochenta = esRigido(c) && dentro.some((y) => ['mediano', 'grande', 'enorme', 'gargantuesco'].includes(tamanoDe(y)));
    return `No cabe: «${it.nombre}» no es de ${de}, así que ${c.nombre} pasaría a mezcla. En mezcla ${ochenta ? 'lo mediano o mayor deja de ocupar solo el 80 % y ' : ''}cada tipo va en sus propios huecos: ${huecos > hc ? `necesitaría ${huecos} huecos y tiene ${hc}` : `ocuparía ${vol(usados)} de volumen (ahora ${vol(antes)}) y caben ${cap}`}. Guárdalo en otro sitio o saca algo antes.`;
  }
  const mezcla = !esExclusivo(despues, c);
  if (mezcla && huecos > hc) return `No cabe: hay objetos de tipos distintos y cada tipo va en sus propios huecos; con «${it.nombre}» necesitaría ${huecos} huecos y tiene ${hc}.`;
  if (usados > cap + 1e-9) return `No cabe: ocuparía ${vol(usados)} de volumen (ahora lleva ${vol(antes)}) y caben ${cap}.`;
  if (huecos > hc) return `No cabe: hay objetos de tipos distintos y cada tipo va en sus propios huecos; con «${it.nombre}» necesitaría ${huecos} huecos y tiene ${hc}.`;
  if ((c.litros ?? 0) > 0 && c.liquido && litrosLibres(c) + EPS < desplaza(it)) return `No cabe: el líquido deja ${fmtL(Math.max(0, litrosLibres(c)))} libres.`;
  return null;
}
/** Mete `it` en `c`, juntándolo con la pila igual (todo igual, también lo que lleva dentro: frascos de aceite llenos, sí; uno lleno y otro a medias, no). */
export function meterDentro(c: Item, it: Item) {
  c.contenido ??= [];
  const f = firmaObjeto(it);
  const igual = !it.bolsa && !it.contenido?.length ? c.contenido.find((y) => !y.bolsa && !y.contenido?.length && firmaObjeto(y) === f) : undefined;
  if (igual) igual.cantidad += it.cantidad; else c.contenido.push(it);
}
/** Junta las pilas iguales que quedaron separadas dentro de un contenedor (y dentro de los de dentro). */
export function compactarDentro(c: Item) {
  if (!c.contenido?.length) return;
  const l = c.contenido; c.contenido = [];
  for (const y of l) { compactarDentro(y); meterDentro(c, y); }
}

/** Busca un objeto por id en la mochila, el cinturón, el equipo y dentro de sus contenedores. */
export function porId(p: Personaje, id: string): Item | null {
  const ver = (l: (Item | null | undefined)[]): Item | null => {
    for (const it of l) { if (!it) continue; if (it.id === id) return it; const d = (it.contenido ? ver(it.contenido) : null) ?? (it.bolsillos ? ver(it.bolsillos.flatMap((b) => [b.item, ...(b.mas ?? [])])) : null); if (d) return d; }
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
/** Recipientes de la base, de menor a mayor (los que se ofrecen al comprar un líquido); con `l`, solo donde cabe al menos 1 uso. */
export const recipientesBase = (base: ObjetoBase[], l?: Liq) => base.filter((o) => (o.litros ?? 0) > 0 && (!l || usosEnBase(o, l) >= 1)).sort((a, b) => (a.litros ?? 0) - (b.litros ?? 0));
/** Es un líquido: las bebidas y lo que se vende ya envasado (pociones, aceite, ácido…). */
export const esLiquidoBase = (o: ObjetoBase) => !!o.liquido || !!o.recipiente;
const pc = (s: string | undefined) => { const r = s ? leerPrecio(s) : null; if (!r) return 0; return Math.round(r.cantidad * ({ PC: 1, PP: 10, PE: 20, PO: 100, PL: 1000, PM: 10000 } as Record<string, number>)[r.moneda]); };
export const precioPC = pc;
/** Recipiente habitual de un líquido envasado («Vial (se recupera)» → Vial). */
export const recipienteHabitual = (o: ObjetoBase, base: ObjetoBase[]) => {
  const n = (o.recipiente ?? '').split(/[\s(]/)[0].toLowerCase();
  return n ? recipientesBase(base).find((r) => r.nombre.toLowerCase().startsWith(n)) ?? null : null;
};
/**
 * Precio de un uso a granel, en piezas de cobre (con decimales):
 * envasados → precio a granel en su recipiente habitual entre los usos que caben; bebidas → su precio por uso.
 */
export function precioUso(o: ObjetoBase, base: ObjetoBase[]): number {
  if (o.precioGranel) { const r = recipienteHabitual(o, base); return pc(o.precioGranel) / Math.max(1, r ? usosEnBase(r, o) : 1); }
  return pc(o.precio);
}
/** Precio envasado: los usos que caben a precio de granel (redondeando hacia arriba al cobre) más el recipiente vacío. */
export const precioEnvasado = (o: ObjetoBase, r: ObjetoBase, base: ObjetoBase[]) => Math.ceil(usosEnBase(r, o) * precioUso(o, base) - EPS) + pc(r.calidades?.find((c) => c.id === r.calidad)?.precio ?? r.precio);
/** Precio a granel de n usos (redondeando hacia arriba al cobre). */
export const precioGranel = (o: ObjetoBase, n: number, base: ObjetoBase[]) => Math.ceil(n * precioUso(o, base) - EPS);

/** El líquido como objeto (sin huecos: los ocupa el recipiente). */
export function itemLiquido(o: ObjetoBase): Item {
  const it: Item = { id: uid(), nombre: o.nombre, descripcion: o.descripcion ?? '', precio: o.precio ?? '', cantidad: 1, tipo: 'consumible', tipoM: o.tipoM ?? 'Consumible', subtipo: o.subtipo ?? o.nombre, detalles: o.detalles };
  if (o.gasto) it.gasto = structuredClone(o.gasto);
  it.litrosUso = litrosUso(o);
  if (o.soloEn) it.soloEn = o.soloEn;
  return it;
}
/** Un recipiente nuevo de la base (con su material si lo tiene), lleno del líquido (cantidad: cuántos iguales). */
export function envasar(o: ObjetoBase, r: ObjetoBase, cantidad = 1): Item {
  const it = itemDeBase(r, uid(), cantidad);
  it.gasto ??= { tipo: 'ninguno', texto: 'Ninguno' };
  it.liquido = { item: itemLiquido(o), usos: usosEnBase(r, o) };
  return it;
}
/** ¿Se puede verter este líquido en el recipiente? Vacío, o con el mismo líquido, y con sitio para 1 uso. */
export const puedeVerter = (c: Item, l: Liq) => esRecipiente(c) && (!c.liquido || c.liquido.item.nombre === l.nombre) && usosLibres(c, l) > 0;
/** Recipientes del personaje (en la mochila, el cinturón y la cantimplora atada) donde cabe ese líquido. */
export function recipientesPara(p: Personaje, l: Liq): Item[] {
  const atados = Object.values(p.equipo.mochila?.atado ?? {}).flat();
  return [...p.mochila, ...p.cinturon.items, ...atados].filter((c) => puedeVerter(c, l));
}
/** Separa una unidad de un montón de recipientes iguales (para llenar o vaciar solo uno). Devuelve la unidad. */
export function separarUno(lista: Item[], c: Item): Item {
  if ((c.cantidad || 1) <= 1) return c;
  c.cantidad -= 1;
  const uno = { ...structuredClone(c), id: uid(), cantidad: 1 };
  lista.splice(lista.indexOf(c) + 1, 0, uno);
  return uno;
}
/** Vierte n usos en el recipiente (con el líquido dado). */
export function verter(c: Item, liquido: Item, n: number) {
  if (c.liquido) c.liquido.usos += n; else c.liquido = { item: liquido, usos: n };
}
/** Pasa líquido de un recipiente a otro (lleva 1 minuto). Devuelve los usos pasados. */
export function trasvasar(de: Item, a: Item, n?: number): number {
  if (!de.liquido || !puedeVerter(a, de.liquido.item)) return 0;
  const k = Math.min(n ?? de.liquido.usos, de.liquido.usos, usosLibres(a, de.liquido.item));
  if (k <= 0) return 0;
  verter(a, structuredClone(de.liquido.item), k);
  de.liquido.usos -= k;
  if (de.liquido.usos <= 0) delete de.liquido;
  return k;
}
/** v1.5: pasa un objeto guardado con dosis (1 dosis = 0,1 L) a litros y usos (hacia abajo, sin restos). */
export function migrarLiquido(it: Item) {
  const v = it as Item & { dosisMax?: number; liquido?: { item: Item; usos: number; dosis?: number } };
  if (v.dosisMax != null) { if (v.litros == null) v.litros = Math.round(v.dosisMax * 10) / 100; delete v.dosisMax; }
  if (v.liquido && v.liquido.usos == null) {
    const l = v.liquido.item;
    if (l.gasto?.tipo === 'dosis') l.gasto = { tipo: 'usos', n: 1, texto: 'Usos: 1' };
    l.litrosUso = litrosUso(l);
    v.liquido.usos = Math.floor(((v.liquido.dosis ?? 0) * 0.1) / l.litrosUso + EPS);
    delete v.liquido.dosis;
    if (v.liquido.usos <= 0) delete v.liquido;
  }
}
/** Huecos que ocuparía (para avisar al mover). */
export const huecosLleno = (it: Item) => huecosSuelto(it);
