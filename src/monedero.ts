import type { Item, Moneda, Personaje } from './types';
import { esRiqueza, unidades, unidadesCapacidad } from './huecos';
import { cabeEnMochila, meterEnMochila, uid } from './rules';

/**
 * Monedas como objetos (PDF v1.0, «Monedas como objetos»): son objetos de tipo Riqueza, subtipo Moneda,
 * dentro de un contenedor o sueltos. El Monedero (1 bolsa grande, o 1 o 2 bolsas, solo riquezas) es su sitio.
 */
export const MONEDAS_OBJ: { m: Moneda; nombre: string; pc: number; precio: string }[] = [
  { m: 'PC', nombre: 'Cobre', pc: 1, precio: '1pc' },
  { m: 'PP', nombre: 'Plata', pc: 10, precio: '1pp' },
  { m: 'PE', nombre: 'Electro', pc: 20, precio: '2pp' },
  { m: 'PO', nombre: 'Oro', pc: 100, precio: '1po' },
  { m: 'PL', nombre: 'Platino', pc: 1000, precio: '10po' },
  { m: 'PM', nombre: 'Mithril', pc: 10000, precio: '100po' },
];
export const esMoneda = (it: Item | null | undefined) => !!it && it.subtipo === 'Moneda';
export const infoMoneda = (it: Item) => esMoneda(it) ? MONEDAS_OBJ.find((x) => it.nombre.toLowerCase().startsWith(x.nombre.toLowerCase())) ?? null : null;
export const valorMoneda = (it: Item) => (infoMoneda(it)?.pc ?? 0) * (it.cantidad || 0);

export function itemMoneda(m: Moneda, cantidad: number): Item {
  const x = MONEDAS_OBJ.find((y) => y.m === m)!;
  return {
    id: uid(), nombre: x.nombre, descripcion: '', precio: x.precio, cantidad, tipo: 'joya', tipoM: 'Riqueza', subtipo: 'Moneda', tamano: 'diminuto',
    gasto: { tipo: 'ninguno', texto: 'Ninguno' }, detalles: { Valor: x.precio },
  };
}

/** Bolsas del monedero (hueco Monedero y, si es una bolsa normal, la segunda). */
export const bolsasMonedero = (p: Personaje) => [p.equipo.monedero, p.equipo.monedero2].filter((b): b is Item => !!b);
/** Puede ir en el Monedero: una bolsa (de cualquier tamaño) con solo riquezas. */
export const esBolsaMonedero = (it: Item) => it.tipo === 'contenedor' && /^bolsa\b/i.test((it.subtipo ?? it.nombre).trim()) && (it.contenido ?? []).every(esRiqueza);
/** Capacidad máxima del Monedero: 2 bolsas que entre las dos no pasen de 500 unidades (Катя 30-dic). */
export const MAX_MONEDERO = 500;

/** Todas las listas donde puede haber monedas, en orden de pago: primero el Monedero, luego lo demás. */
export function listasConMonedas(p: Personaje): Item[][] {
  const out: Item[][] = [];
  for (const b of bolsasMonedero(p)) out.push(b.contenido ??= []);
  const recorrer = (l: Item[]) => { out.push(l); for (const it of l) if (it.contenido?.length && it.tipo !== 'mochila') recorrer(it.contenido); };
  recorrer(p.mochila);
  recorrer(p.cinturon.items);
  return out;
}
/** Valor de todas las monedas del personaje, estén donde estén (también en los bolsillos), en piezas de cobre. */
export function valorTotalPC(p: Personaje): number {
  let pc = 0;
  for (const l of listasConMonedas(p)) for (const it of l) pc += valorMoneda(it);
  for (const b of p.equipo.ropa?.bolsillos ?? []) for (const y of [b.item, ...(b.mas ?? [])]) if (y) pc += valorMoneda(y);
  return pc;
}
/** Cuántas de cada moneda lleva en total. */
export function contarMonedas(p: Personaje): Record<Moneda, number> {
  const r = { PM: 0, PL: 0, PO: 0, PE: 0, PP: 0, PC: 0 } as Record<Moneda, number>;
  for (const l of listasConMonedas(p)) for (const it of l) { const i = infoMoneda(it); if (i) r[i.m] += it.cantidad; }
  return r;
}
export const textoPC = (pc: number) => {
  const po = Math.floor(pc / 100), pp = Math.floor((pc % 100) / 10), c = pc % 10;
  return [po && `${po} po`, pp && `${pp} pp`, c && `${c} pc`].filter(Boolean).join(' ') || '0 po';
};

/** Cabe en la bolsa: solo riquezas y hasta su capacidad (100 unidades por hueco; una moneda es 1). */
export const cabeEnBolsa = (b: Item, it: Item) => esRiqueza(it) && (b.contenido ?? []).reduce((s, y) => s + unidades(y), 0) + unidades(it) <= unidadesCapacidad(b);
/** Mete en un contenedor juntando con la pila igual (mismo nombre y precio). */
export function meterEnContenedor(b: Item, it: Item) {
  b.contenido ??= [];
  const igual = b.contenido.find((y) => y.nombre === it.nombre && y.precio === it.precio && y.subtipo === it.subtipo);
  if (igual) igual.cantidad += it.cantidad; else b.contenido.push(it);
}
/** Cuántas caben en la bolsa (por unidades). */
const cabenEnBolsa = (b: Item, it: Item) => esRiqueza(it) ? Math.max(0, Math.floor((unidadesCapacidad(b) - (b.contenido ?? []).reduce((s, y) => s + unidades(y), 0)) / (unidades({ ...it, cantidad: 1 })))) : 0;

/**
 * Guarda monedas (botín, cambio, ventas): primero en el Monedero, lo que no quepa a la mochila y, si tampoco, al suelo.
 * Devuelve dónde ha ido cada parte.
 */
export function guardarMonedas(p: Personaje, it: Item): { monedero: number; mochila: number; suelo: number } {
  const r = { monedero: 0, mochila: 0, suelo: 0 };
  let resto = it.cantidad;
  for (const b of bolsasMonedero(p)) {
    const n = Math.min(resto, cabenEnBolsa(b, it));
    if (n > 0) { meterEnContenedor(b, { ...it, id: uid(), cantidad: n }); resto -= n; r.monedero += n; }
  }
  if (resto > 0) {
    // Sueltas en la mochila: 50 iguales por hueco. Mete las que quepan.
    let lo = 0, hi = resto;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (cabeEnMochila(p, { ...it, cantidad: mid })) lo = mid; else hi = mid - 1; }
    const n = lo;
    if (n > 0) { meterEnMochila(p, { ...it, id: uid(), cantidad: n }); resto -= n; r.mochila += n; }
  }
  if (resto > 0) { p.suelo = [...(p.suelo ?? []), { ...it, id: uid(), cantidad: resto }]; r.suelo += resto; }
  return r;
}
/** Desglosa piezas de cobre en oro, plata y cobre. */
export function desglose(pc: number): { m: Moneda; n: number }[] {
  const po = Math.floor(pc / 100), pp = Math.floor((pc % 100) / 10), c = pc % 10;
  return [{ m: 'PO' as Moneda, n: po }, { m: 'PP' as Moneda, n: pp }, { m: 'PC' as Moneda, n: c }].filter((x) => x.n > 0);
}
/** Recibe dinero (en piezas de cobre o en monedas concretas). Devuelve el resumen de dónde ha ido. */
export function recibir(p: Personaje, monedas: { m: Moneda; n: number }[]) {
  const total = { monedero: 0, mochila: 0, suelo: 0 };
  for (const { m, n } of monedas) if (n > 0) { const r = guardarMonedas(p, itemMoneda(m, n)); total.monedero += r.monedero; total.mochila += r.mochila; total.suelo += r.suelo; }
  return total;
}
/** Quita las pilas vacías de todas las listas. */
function limpiar(p: Personaje) { for (const l of listasConMonedas(p)) for (let i = l.length - 1; i >= 0; i--) if (esMoneda(l[i]) && l[i].cantidad <= 0) l.splice(i, 1); }

/**
 * Paga: coge las monedas primero del Monedero y luego de los demás sitios, empezando por las de menos valor.
 * Si no llega, no paga (devuelve null). El cambio vuelve al Monedero (o donde quepa). Devuelve el cambio en pc.
 */
export function pagar(p: Personaje, precioPC: number): { cambio: number; donde: ReturnType<typeof recibir> } | null {
  if (precioPC <= 0) return { cambio: 0, donde: { monedero: 0, mochila: 0, suelo: 0 } };
  if (valorTotalPC(p) < precioPC) return null;
  let falta = precioPC;
  const pilas = listasConMonedas(p).flatMap((l, orden) => l.filter(esMoneda).map((it) => ({ it, orden: orden < bolsasMonedero(p).length ? 0 : 1 })));
  pilas.sort((a, b) => a.orden - b.orden || (infoMoneda(a.it)!.pc - infoMoneda(b.it)!.pc));
  for (const { it } of pilas) {
    if (falta <= 0) break;
    const v = infoMoneda(it)!.pc;
    const k = Math.min(it.cantidad, Math.ceil(falta / v));
    it.cantidad -= k; falta -= k * v;
  }
  limpiar(p);
  const cambio = Math.max(0, -falta);
  return { cambio, donde: recibir(p, desglose(cambio)) };
}

/**
 * Con qué se puede pagar (Катя 29-dic): cada pila de monedas, gemas o joyas, esté donde esté (Monedero primero,
 * luego mochila y sus bolsas o sacos, cinturón, bolsillos, lo que llevas en el equipo o atado), con su sitio.
 */
export type Fuente = { it: Item; pc: number; donde: string; monedero: boolean };
export function fuentesPago(p: Personaje): Fuente[] {
  const out: Fuente[] = [];
  const valor = (it: Item) => infoMoneda(it)?.pc ?? precioTextoPC(it.precio);
  const ver = (l: (Item | null | undefined)[], donde: string, monedero: boolean, prof = 0) => {
    for (const it of l) {
      if (!it || prof > 6) continue;
      if (esRiqueza(it) && it.cantidad > 0) out.push({ it, pc: valor(it), donde, monedero });
      if (it.contenido?.length && it.tipo !== 'mochila') ver(it.contenido, `${donde} · ${it.nombre}`, monedero, prof + 1);
    }
  };
  bolsasMonedero(p).forEach((b, i) => ver(b.contenido ?? [], `Monedero${bolsasMonedero(p).length > 1 ? ` ${i + 1}` : ''} · ${b.nombre}`, true));
  ver(p.mochila, 'Mochila', false);
  ver(p.cinturon.items, 'Cinturón', false);
  (p.equipo.ropa?.bolsillos ?? []).forEach((b, i) => ver([b.item, ...(b.mas ?? [])], `Bolsillo ${i + 1}`, false));
  for (const [r, it] of Object.entries(p.equipo)) if (it && r !== 'monedero' && r !== 'monedero2' && r !== 'mochila' && it.contenido?.length) ver(it.contenido, it.nombre, false);
  for (const [e, l] of Object.entries(p.equipo.mochila?.atado ?? {})) for (const it of l ?? []) if (it.contenido?.length) ver(it.contenido, `Atado (${e}) · ${it.nombre}`, false);
  return out;
}
/** Gemas, joyas y otras riquezas del Monedero (no monedas). */
export function riquezasMonedero(p: Personaje): { it: Item; pc: number }[] {
  return fuentesPago(p).filter((f) => f.monedero && !infoMoneda(f.it));
}
const precioTextoPC = (s?: string) => {
  const m = (s ?? '').replace(/\s/g, '').toLowerCase().match(/^(\d+(?:[.,]\d+)?)(pc|pp|pe|po|pl|pm)$/);
  if (!m) return 0;
  const v = parseFloat(m[1].replace(',', '.'));
  return Math.round(v * ({ pc: 1, pp: 10, pe: 20, po: 100, pl: 1000, pm: 10000 } as Record<string, number>)[m[2]]);
};
/** Todo lo que puedes dar para pagar (monedas y riquezas de todas partes), en pc. */
export const valorParaPagar = (p: Personaje) => fuentesPago(p).reduce((t, f) => t + f.pc * f.it.cantidad, 0);
/** Aviso cuando no llega (Катя 29-dic: contando gemas y joyas). */
export function textoNoLlega(p: Personaje, coste: number): string {
  const mon = valorTotalPC(p), joy = valorParaPagar(p) - mon;
  return `No te llega: cuesta ${textoPC(coste)} y llevas ${textoPC(mon + joy)}${joy ? ` (${textoPC(mon)} en monedas y ${textoPC(joy)} en gemas y joyas)` : ''}.`;
}
/** Lo elegido para pagar: cuántas de cada pila (por id). */
export type Eleccion = Record<string, number>;
export const valorEleccion = (p: Personaje, e: Eleccion) => fuentesPago(p).reduce((t, f) => t + f.pc * Math.min(e[f.it.id] ?? 0, f.it.cantidad), 0);

/**
 * Propuesta de pago (botón Automático: rellena, no paga). Primero el Monedero: monedas de más valor a menos sin pasarse;
 * luego las de otros sitios; si sobra algo, la moneda más pequeña que lo cubra; y si no basta, gemas o joyas.
 */
export function propuestaPago(p: Personaje, precio: number): Eleccion {
  const fs = fuentesPago(p);
  const e: Eleccion = {};
  let falta = precio;
  const libres = (f: Fuente) => f.it.cantidad - (e[f.it.id] ?? 0);
  const monedas = fs.filter((f) => infoMoneda(f.it) && f.pc > 0);
  for (const grupo of [monedas.filter((f) => f.monedero), monedas.filter((f) => !f.monedero)]) {
    for (const f of [...grupo].sort((a, b) => b.pc - a.pc)) {
      const n = Math.min(libres(f), Math.floor(falta / f.pc));
      if (n > 0) { e[f.it.id] = (e[f.it.id] ?? 0) + n; falta -= n * f.pc; }
    }
  }
  if (falta > 0) {
    const f = [...monedas].filter((x) => libres(x) > 0 && x.pc >= falta).sort((a, b) => Number(b.monedero) - Number(a.monedero) || a.pc - b.pc)[0];
    if (f) { e[f.it.id] = (e[f.it.id] ?? 0) + 1; falta -= f.pc; }
  }
  if (falta > 0) for (const f of fs.filter((x) => !infoMoneda(x.it) && x.pc > 0).sort((a, b) => Number(b.monedero) - Number(a.monedero) || a.pc - b.pc)) {
    while (falta > 0 && libres(f) > 0) { e[f.it.id] = (e[f.it.id] ?? 0) + 1; falta -= f.pc; }
    if (falta <= 0) break;
  }
  return e;
}

/** Quita (o resta) n de la pila con ese id, esté donde esté entre las fuentes de pago. */
function restar(p: Personaje, id: string, n: number) {
  const quitarDe = (l: Item[] | undefined): boolean => {
    if (!l) return false;
    const k = l.findIndex((y) => y.id === id);
    if (k >= 0) { l[k].cantidad -= n; if (l[k].cantidad <= 0) l.splice(k, 1); return true; }
    return l.some((y) => y.tipo !== 'mochila' && quitarDe(y.contenido));
  };
  for (const b of bolsasMonedero(p)) if (quitarDe(b.contenido)) return;
  if (quitarDe(p.mochila) || quitarDe(p.cinturon.items)) return;
  for (const b of p.equipo.ropa?.bolsillos ?? []) {
    const y = [b.item, ...(b.mas ?? [])].find((z) => z?.id === id);
    if (y) { y.cantidad -= n; if (y.cantidad <= 0) { if (b.item?.id === id) b.item = b.mas?.shift() ?? null; else b.mas = (b.mas ?? []).filter((z) => z.id !== id); if (!b.mas?.length) delete b.mas; } return; }
  }
  for (const [r, it] of Object.entries(p.equipo)) if (it && r !== 'mochila' && quitarDe(it.contenido)) return;
  for (const l of Object.values(p.equipo.mochila?.atado ?? {})) for (const it of l ?? []) if (quitarDe(it.contenido)) return;
}

/**
 * Paga con lo elegido (Катя 29-dic: «2 de oro, 5 de plata y 3 de cobre», un diamante, monedas de la mochila…).
 * Si hay precio y se da de más, el cambio vuelve en monedas al Monedero. Devuelve un error, o el cambio.
 */
export function pagarCon(p: Personaje, e: Eleccion, precio?: number): { error?: string; cambio: number; donde?: ReturnType<typeof recibir> } {
  const fs = fuentesPago(p);
  for (const [id, n] of Object.entries(e)) {
    if (!n) continue;
    const f = fs.find((x) => x.it.id === id);
    if (!f || f.it.cantidad < n) return { error: f ? `No tienes tantas de «${f.it.nombre}» en ${f.donde} (hay ${f.it.cantidad}).` : 'Eso ya no está.', cambio: 0 };
  }
  const total = valorEleccion(p, e);
  if (precio !== undefined && total < precio) return { error: `Falta ${textoPC(precio - total)}.`, cambio: 0 };
  for (const [id, n] of Object.entries(e)) if (n > 0) restar(p, id, n);
  const cambio = precio !== undefined ? total - precio : 0;
  return { cambio, donde: cambio > 0 ? recibir(p, desglose(cambio)) : undefined };
}

/** Cambia monedas de un metal a otro dentro de la misma bolsa. Devuelve un error o null si se hizo. */
export function convertirEn(b: Item, de: Moneda, a: Moneda, n: number): string | null {
  const d = MONEDAS_OBJ.find((x) => x.m === de)!, h = MONEDAS_OBJ.find((x) => x.m === a)!;
  const pila = (b.contenido ?? []).find((y) => infoMoneda(y)?.m === de);
  if (!pila || pila.cantidad < n || n <= 0) return 'No tienes tantas monedas de ese metal en esta bolsa.';
  const pc = n * d.pc;
  if (pc % h.pc) return `${n} ${de} no dan un número exacto de ${a}.`;
  const nuevas = pc / h.pc;
  const antes = (b.contenido ?? []).reduce((s, y) => s + unidades(y), 0);
  if (antes - n + nuevas > unidadesCapacidad(b)) return `No caben: quedarían ${antes - n + nuevas} de volumen y en la bolsa caben ${unidadesCapacidad(b)}.`;
  pila.cantidad -= n;
  if (pila.cantidad <= 0) b.contenido = b.contenido!.filter((y) => y !== pila);
  meterEnContenedor(b, itemMoneda(a, nuevas));
  return null;
}
