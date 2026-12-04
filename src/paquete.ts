import { codificar, decodificar } from './codigo';
import { L } from './i18n';
import type { Item, Montura, RecursoExtra } from './types';
import type { ConjuroBib, EntradaBib } from './bibliotecaCampana';
import type { Monstruo } from './views/Combate';

/**
 * Paquete de biblioteca: lo que se exporta e importa entre bibliotecas (la personal de un personaje y la de una campaña).
 * Código «DB1…». También se leen los códigos antiguos de objetos («DO1…») y de una criatura («DT1…»).
 */
export interface Paquete { objetos?: Item[]; criaturas?: Monstruo[]; conjuros?: ConjuroBib[]; dotes?: EntradaBib[]; rasgos?: EntradaBib[]; recursos?: RecursoExtra[]; monturas?: Montura[] }
export type TipoPaquete = keyof Paquete;
export const TIPOS_PAQUETE: { id: TipoPaquete; es: string; ru: string; icono: string }[] = [
  { id: 'objetos', es: 'Objetos', ru: 'Предметы', icono: '🎒' },
  { id: 'criaturas', es: 'Criaturas', ru: 'Существа', icono: '🐉' },
  { id: 'conjuros', es: 'Conjuros', ru: 'Заклинания', icono: '✨' },
  { id: 'dotes', es: 'Dotes', ru: 'Черты', icono: '⭐' },
  { id: 'rasgos', es: 'Rasgos', ru: 'Особенности', icono: '🧬' },
  { id: 'recursos', es: 'Recursos', ru: 'Ресурсы', icono: '🔋' },
  { id: 'monturas', es: 'Monturas', ru: 'Скакуны', icono: '🐎' },
];

/** Un elemento suelto de una biblioteca, para elegir qué se exporta. */
export interface ElementoPaquete { tipo: TipoPaquete; nombre: string; datos: unknown }

/** Copia sin lo que no viaja: ids, cantidades, foto (pesa mucho), lo que lleva encima una montura… */
function limpiar(tipo: TipoPaquete, x: unknown): unknown {
  if (tipo === 'objetos') { const { id: _i, cantidad: _c, robadoA: _r, tiradoPor: _t, municion: _m, borrado: _b, ...r } = x as Item; return r; }
  if (tipo === 'monturas') { const { id: _i, foto: _f, equipo: _e, carga: _c, ...r } = x as Montura; return r; }
  if (tipo === 'criaturas') { const { id: _i, ...r } = x as Monstruo; return r; }
  if (tipo === 'recursos') return x;
  const { id: _i, ...r } = x as { id?: string };
  return r;
}

export function aPaquete(l: ElementoPaquete[]): Paquete {
  const p: Paquete = {};
  for (const e of l) ((p[e.tipo] ??= []) as unknown[]).push(limpiar(e.tipo, e.datos));
  return p;
}
export const codigoPaquete = (l: ElementoPaquete[]) => codificar(aPaquete(l), 'DB');

export async function leerPaquete(texto: string): Promise<Paquete> {
  const t = texto.trim();
  let p: Paquete;
  if (t.startsWith('DO')) p = { objetos: await decodificar<Item[]>(t, 'DO') };
  else if (t.startsWith('DT') || t.includes('criatura=')) { const { deCodigo } = await import('./views/CriaturasPropias'); p = { criaturas: [await deCodigo(t)] }; }
  else p = await decodificar<Paquete>(t, 'DB');
  if (!p || typeof p !== 'object') throw new Error(L('Ese código no es válido.', 'Этот код неверный.'));
  // Solo lo que tiene nombre.
  const ok: Paquete = {};
  for (const { id } of TIPOS_PAQUETE) {
    const l = (p[id] ?? []) as { nombre?: string; es?: string }[];
    if (!Array.isArray(l)) continue;
    const buenos = l.filter((x) => x && typeof (x.nombre ?? x.es) === 'string' && (x.nombre ?? x.es)!.trim());
    if (buenos.length) (ok as Record<string, unknown>)[id] = buenos;
  }
  if (!Object.keys(ok).length) throw new Error(L('Ese código no tiene nada que importar.', 'В этом коде нечего импортировать.'));
  return ok;
}
export const cuantos = (p: Paquete) => TIPOS_PAQUETE.reduce((n, t) => n + (p[t.id]?.length ?? 0), 0);
export const nombreElemento = (x: { nombre?: string; es?: string }) => x.nombre ?? x.es ?? '';
