import { envasar, esLiquidoBase, recipienteHabitual } from './contenedores';
import { itemDeBase, normalizarTexto, type ObjetoBase } from './data';
import type { Item, Personaje, RanuraEquipo } from './types';
import { cabeEnMochila, meterEnMochila, ponerEnRanura, uid, usaMunicion } from './rules';
import { llenarContenedores } from './municion';
import { recibir } from './monedero';

const NUMEROS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };

/** «10 antorchas» → {nombre: 'antorchas', cantidad: 10}; «raciones para 9 días» → 9 raciones; «15po» → monedas. */
export function trocearEquipo(texto: string): { objetos: { nombre: string; cantidad: number }[]; po: number } {
  let po = 0;
  const objetos: { nombre: string; cantidad: number }[] = [];
  const partes = texto.replace(/\.\s*$/, '').split(/,\s*|\s+y\s+(?=[\wáéíóúñ\d])/i).map((s) => s.trim()).filter(Boolean);
  for (const s of partes) {
    const m = s.match(/^(\d+)\s*po$/i);
    if (m) { po += +m[1]; continue; }
    let cantidad = 1; let nombre = s;
    const n = s.match(/^(\d+)\s+(.*)$/);
    const w = s.match(/^(\S+)\s+(.*)$/);
    if (n) { cantidad = +n[1]; nombre = n[2]; } else if (w && NUMEROS[w[1].toLowerCase()]) { cantidad = NUMEROS[w[1].toLowerCase()]; nombre = w[2]; }
    const dias = nombre.match(/^(raciones) para (\d+) días$/i);
    if (dias) { nombre = dias[1]; cantidad = +dias[2]; }
    objetos.push({ nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), cantidad });
  }
  return { objetos, po };
}

const singular = (s: string) => normalizarTexto(s).split(/\s+/).map((w) => (w.length > 3 && /[^aeiou]es$/.test(w) && !/(ces)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ').replace(/\(.*?\)/g, '').trim();

const ALIAS: Record<string, string> = { 'raciones': 'Ración de viaje común', 'racion': 'Ración de viaje común', 'frascos de aceite': 'Aceite', 'hojas de pergamino': 'Pergamino', 'odre': 'Odre', 'disfraces': 'Disfraz', 'libro de conjuros': 'Libro', 'libro de conocimiento oculto': 'Libro' };
/** Nombres que se conservan aunque el objeto sea otro de la base (un libro de conjuros es un Libro). */
const CONSERVAR_NOMBRE = new Set(['libro de conjuros', 'libro de conocimiento oculto']);

/** Busca el objeto en la base (nombre exacto, en singular o que empiece igual). */
export function buscarObjeto(base: ObjetoBase[], nombre: string): ObjetoBase | null {
  const alias = ALIAS[normalizarTexto(nombre)] ?? ALIAS[nombre.toLowerCase()];
  if (alias) nombre = alias;
  const n = singular(nombre);
  return base.find((o) => normalizarTexto(o.nombre) === normalizarTexto(nombre))
    ?? base.find((o) => singular(o.nombre) === n)
    ?? base.find((o) => singular(o.nombre).startsWith(n))
    ?? null;
}

/** Mete en la mochila (y en las monedas) el equipo inicial elegido, p. ej. la parte «A» y la «B» del Guerrero. */
/** `instrumento`: lo elegido para «un instrumento musical» / «herramientas de artesano o instrumento musical». */
/** `mochila`: la que eligió el jugador para «mochila» a secas (Morral o Mochila de viaje, siempre tosca). */
export function meterEquipoInicial(p: Personaje, descripcion: string, base: ObjetoBase[], instrumento?: string, mochila = 'Morral') {
  const { objetos, po } = trocearEquipo(descripcion.replace(/\.\s+/g, ', '));
  const items: Item[] = objetos.map((o) => {
    const nombre = instrumento && /instrumento musical/i.test(o.nombre) ? instrumento : /^mochila$/i.test(o.nombre.trim()) ? mochila : o.nombre;
    const b = buscarObjeto(base, nombre);
    // Los líquidos van envasados en su recipiente habitual (aceite en frasco, ácido en vial…).
    const r = b && esLiquidoBase(b) ? recipienteHabitual(b, base) : null;
    if (b && r) return envasar(b, r, o.cantidad);
    return b
      ? { ...itemDeBase(b, uid(), o.cantidad), ...(CONSERVAR_NOMBRE.has(normalizarTexto(nombre)) ? { nombre } : {}) }
      : { id: uid(), nombre, descripcion: '', precio: '', cantidad: o.cantidad, tipo: 'otro' };
  });
  const ponerSi = (r: RanuraEquipo, f: (i: Item) => boolean) => {
    if (p.equipo[r]) return;
    const it = items.find(f);
    if (it) { ponerEnRanura(p, r, it.cantidad > 1 ? { ...it, cantidad: 1 } : it); if (it.cantidad > 1) it.cantidad -= 1; else items.splice(items.indexOf(it), 1); }
  };
  ponerSi('mochila', (i) => i.tipo === 'mochila');
  ponerSi('cinto', (i) => i.tipo === 'cinturon');
  ponerSi('ropa', (i) => i.tipo === 'ropa');
  ponerSi('monedero', (i) => i.tipo === 'contenedor' && /^bolsa( grande)?$/i.test(i.subtipo ?? i.nombre));
  ponerSi('armadura', (i) => i.tipo === 'armadura');
  // El contenedor de munición se equipa y se llena con la munición que traigas (lo demás va a la mochila).
  ponerSi('carcaj', (i) => i.tipo === 'contenedorMunicion');
  for (const m of items.filter((i) => i.tipo === 'municion')) { const resto = llenarContenedores([p.equipo.carcaj], m); if (resto) m.cantidad = resto; else items.splice(items.indexOf(m), 1); }
  ponerSi('manoHabil', (i) => i.tipo === 'arma' && !usaMunicion(i) && !/dos manos/i.test(i.detalles?.['Propiedades'] ?? ''));
  if (!p.equipo.manoHabil) ponerSi('manoHabil', (i) => i.tipo === 'arma');
  if (!/dos manos/i.test(p.equipo.manoHabil?.detalles?.['Propiedades'] ?? '')) ponerSi('manoTorpe', (i) => i.tipo === 'escudo');
  // A la mochila lo que quepa; lo demás, al suelo (sin mochila puesta no hay huecos).
  for (const it of items) { if (cabeEnMochila(p, it)) meterEnMochila(p, it); else p.suelo = [...(p.suelo ?? []), it]; }
  // Las monedas son objetos: al Monedero si hay bolsa, si no a la mochila o al suelo.
  if (po > 0) recibir(p, [{ m: 'PO', n: po }]);
}
