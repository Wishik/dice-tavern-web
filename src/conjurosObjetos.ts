import type { ConjuroPersonaje, Item, Personaje } from './types';

/** Objetos del personaje: equipados y llevados (mochila, cinturón). */
const objetos = (p: Personaje): Item[] => [...Object.values(p.equipo ?? {}).filter(Boolean) as Item[], ...(p.mochila ?? []), ...(p.cinturon?.items ?? [])];

/**
 * Mejora «Concede un conjuro»: mientras tengas el objeto, su conjuro sale en «Otros conjuros» (fijo, del objeto);
 * solo se puede lanzar con él equipado (ver bloqueoObjeto). Si el objeto ya no está, el conjuro se quita.
 * Devuelve si ha cambiado algo.
 */
export function sincronizarConjurosObjetos(x: Personaje): boolean {
  const quiere: ConjuroPersonaje[] = [];
  const vistos = new Set<string>();
  for (const it of objetos(x)) {
    if (vistos.has(it.id)) continue; vistos.add(it.id);
    (it.bonos ?? []).forEach((b, i) => {
      if (b.donde !== 'conjuro' || !b.conjuro?.nombre?.trim()) return;
      const c = b.conjuro;
      quiere.push({ nombre: c.nombre.trim(), nivel: c.nivel, adicional: true, ...(c.descripcion !== undefined ? { descripcion: c.descripcion } : {}), ...(c.base ? { base: c.base } : {}),
        fijo: { origen: 'objeto', ubicacion: 'otros', objeto: { id: it.id, nombre: it.nombre, modo: 'equipado' }, bono: i, ...(c.cargas ? { cargas: { ...c.cargas, usadas: 0 } } : {}) } });
    });
  }
  const clave = (c: ConjuroPersonaje) => `${c.fijo?.objeto?.id}|${c.fijo?.bono}`;
  const antes = JSON.stringify(x.conjuros);
  const tenia = new Map(x.conjuros.filter((c) => c.fijo?.bono !== undefined).map((c) => [clave(c), c]));
  // Quita los que ya no da ningún objeto.
  x.conjuros = x.conjuros.filter((c) => c.fijo?.bono === undefined || quiere.some((q) => clave(q) === clave(c)));
  for (const q of quiere) {
    const v = tenia.get(clave(q));
    if (!v) { x.conjuros.push(q); continue; }
    // Al cambiar el objeto se actualiza el conjuro, pero se guardan las cargas gastadas.
    const usadas = Math.min(v.fijo?.cargas?.usadas ?? 0, q.fijo!.cargas?.max ?? 0);
    Object.assign(v, { nombre: q.nombre, nivel: q.nivel, descripcion: q.descripcion, base: q.base });
    if (q.descripcion === undefined) delete v.descripcion;
    if (!q.base) delete v.base;
    v.fijo = { ...q.fijo!, ...(q.fijo!.cargas ? { cargas: { ...q.fijo!.cargas, usadas } } : {}) };
    if (!q.fijo!.cargas) delete v.fijo.cargas;
  }
  return JSON.stringify(x.conjuros) !== antes;
}
