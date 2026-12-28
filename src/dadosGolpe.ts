import type { Personaje } from './types';
import { clasesDe } from './multiclase';

/** Dados de golpe por tipo (Катя 28-dic): cada clase da tantos dados de su tipo como niveles tiene (Pícaro 3 → 3d8, Mago 2 → 2d6). */
export interface GrupoDG { dado: string; total: number; usados: number; quedan: number }

const caras = (d: string) => parseInt(d.replace(/\D/g, ''), 10) || 0;

/** dadoDe(clase) → 'd8'… (de los datos de clase). Grupos del más grande al más pequeño. */
export function gruposDG(p: Personaje, dadoDe: (clase: string) => string | undefined): GrupoDG[] {
  const tot = new Map<string, number>();
  for (const c of clasesDe(p)) { const d = dadoDe(c.clase) ?? ''; tot.set(d, (tot.get(d) ?? 0) + c.nivel); }
  if (!tot.size) tot.set('', p.nivel);
  const orden = [...tot.entries()].sort((a, b) => caras(b[0]) - caras(a[0]));
  const usados = repartoUsados(orden.map(([dado, total]) => ({ dado, total })), p.dgUsados, p.dgPor);
  return orden.map(([dado, total]) => ({ dado, total, usados: usados[dado] ?? 0, quedan: total - (usados[dado] ?? 0) }));
}

/** Reparte el total gastado (dgUsados) entre los tipos según dgPor; si no cuadra (descanso largo, datos antiguos),
 *  al recuperar vuelven primero los dados grandes y lo que sobra se apunta primero en los pequeños. `grupos` del grande al pequeño. */
export function repartoUsados(grupos: { dado: string; total: number }[], dgUsados: number, dgPor?: Record<string, number>): Record<string, number> {
  const r: Record<string, number> = {};
  const max = grupos.reduce((s, g) => s + g.total, 0);
  const objetivo = Math.max(0, Math.min(max, dgUsados));
  for (const g of grupos) r[g.dado] = Math.max(0, Math.min(g.total, Math.round(dgPor?.[g.dado] ?? 0)));
  let suma = Object.values(r).reduce((s, n) => s + n, 0);
  for (const g of grupos) { if (suma <= objetivo) break; const q = Math.min(r[g.dado], suma - objetivo); r[g.dado] -= q; suma -= q; }
  for (const g of [...grupos].reverse()) { if (suma >= objetivo) break; const q = Math.min(g.total - r[g.dado], objetivo - suma); r[g.dado] += q; suma += q; }
  return r;
}

/** Fija los gastados de un tipo y actualiza el total. */
export function fijarUsados(x: Personaje, grupos: GrupoDG[], dado: string, usados: number) {
  const por: Record<string, number> = {};
  for (const g of grupos) por[g.dado] = g.dado === dado ? Math.max(0, Math.min(g.total, usados)) : g.usados;
  x.dgPor = por;
  x.dgUsados = Object.values(por).reduce((s, n) => s + n, 0);
}
