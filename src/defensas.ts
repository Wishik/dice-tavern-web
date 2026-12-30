import type { DetalleEstado, Personaje } from './types';
type DetallesEstados = Record<string, DetalleEstado>;
import { estadosEfectivos } from './estadosBase';
import { fijosRaza } from './ocultos';
import { bonoCompetencia } from './rules';
import { nivelTotal } from './multiclase';

/** Resistencias, inmunidades, vulnerabilidades y reducciones de daño del personaje. */
export type TipoDefensa = 'resistencia' | 'inmunidad' | 'vulnerabilidad' | 'reduccion' | 'otra';
export interface Defensa { tipo: TipoDefensa; /** Daño o efecto: «Fuego», «Daño físico no mágico», «Veneno (efectos)»… */ que: string; /** RD: cantidad. */ valor?: number; origen: string; /** Añadida a mano (se puede quitar). */ id?: string }
export interface DefensaManual { id: string; tipo: TipoDefensa; que: string; valor?: number; origen?: string }

export const TIPOS_DEFENSA: { id: TipoDefensa; es: string; ru: string; plural_es: string; plural_ru: string }[] = [
  { id: 'resistencia', es: 'Resistencia', ru: 'Сопротивление', plural_es: 'Resistencias', plural_ru: 'Сопротивления' },
  { id: 'inmunidad', es: 'Inmunidad', ru: 'Иммунитет', plural_es: 'Inmunidades', plural_ru: 'Иммунитеты' },
  { id: 'vulnerabilidad', es: 'Vulnerabilidad', ru: 'Уязвимость', plural_es: 'Vulnerabilidades', plural_ru: 'Уязвимости' },
  { id: 'reduccion', es: 'Reducción de daño (RD)', ru: 'Снижение урона (СУ)', plural_es: 'Reducción de daño', plural_ru: 'Снижение урона' },
  { id: 'otra', es: 'Otra', ru: 'Другое', plural_es: 'Otras', plural_ru: 'Другое' },
];

type D = Omit<Defensa, 'origen'>;
const r = (que: string): D => ({ tipo: 'resistencia', que });
const i = (que: string): D => ({ tipo: 'inmunidad', que });
const v = (que: string): D => ({ tipo: 'vulnerabilidad', que });
const FISICO_NM = 'Daño físico no mágico';

/** Rasgos (de raza y genéricos) que dan defensas, según el manual. */
const RASGOS: Record<string, D[] | ((p: Personaje) => D[])> = {
  'Resistencia celestial': [r('Radiante')],
  'Piel gruesa': [r('Frío')],
  'Resistencia psiónica': [r('Psíquico')],
  'Cuerpo quitinoso': [r('Ácido')],
  'Nacido en las picoescalofriantes': [r('Frío')],
  'Rata de alcantarilla': [r('Veneno')],
  'Resistencia del pantano': [r('Veneno')],
  'Anatomía silvana': [r('Daño físico'), v('Fuego')],
  'Afinidad tóxica': [i('Veneno'), i('Envenenado (estado)')],
  'Resistencia gélida': [r('Frío')],
  'Resistencia selvática': [r('Necrótico')],
  'Resistencia boscosa': [r('Veneno')],
  'Legado de Vol’Jin': [r('Psíquico')],
  'Legado de los Loa': [r('Radiante')],
  'Resistencia ancestral': [i('Dormir (efecto)')],
  'Propagador de plagas': [i('Efectos de las enfermedades')],
  'Resistencia arcana (cuenta como 2 rasgos)': (p) => [{ tipo: 'otra', que: `Resistencia a conjuros ${9 + bc(p)}` }],
  'Resistencia dracónida': (p) => { const t = tipoLinaje(p); return [r(t || 'Daño de tu linaje (elige linaje)')]; },
  'Herencia infernal': (p) => {
    const e = p.elecciones?.['raza:herencia']?.[0];
    if (!e) return [{ tipo: 'otra', que: 'Resistencia a Fuego o Necrótico y RD 5 al otro (elige en «Por elegir»)' }];
    const otro = e === 'Fuego' ? 'Necrótico' : 'Fuego';
    return [r(e), { tipo: 'reduccion', que: otro, valor: 5 }];
  },
  'Lycantropia': [r('Daño físico que no sea de armas de plata')],
  'Vampirismo': [i('Veneno'), i('Necrótico'), i('Enfermedades'), i(FISICO_NM), v('Radiante')],
  'No-Muerto': [i('Veneno'), i('Necrótico'), i('Enfermedades'), i('Sangrado'), r(FISICO_NM)],
};
const bc = (p: Personaje) => bonoCompetencia(nivelTotal(p));
const LINAJE_DANO: Record<string, string> = { Rojo: 'Fuego', Oro: 'Fuego', Oropel: 'Fuego', Blanco: 'Frío', Plata: 'Frío', Azul: 'Relámpago', Bronce: 'Relámpago', Cobre: 'Ácido', Negro: 'Ácido', Verde: 'Veneno' };
export const tipoLinaje = (p: Personaje) => LINAJE_DANO[p.elecciones?.['raza:linaje']?.[0] ?? ''] ?? '';

const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

/** Todas las defensas: las que salen de los rasgos y las añadidas a mano. */
export function defensasPersonaje(p: Personaje): Defensa[] {
  const out: Defensa[] = [];
  const rasgos = [...fijosRaza(p), ...(p.rasgosRaza ?? [])];
  for (const n of rasgos) {
    const k = Object.keys(RASGOS).find((x) => igual(x, n));
    if (!k) continue;
    const d = RASGOS[k];
    for (const x of typeof d === 'function' ? d(p) : d) out.push({ ...x, origen: k });
  }
  // Ropa acorazada puesta (Катя 30-dic): −2 al daño contundente, perforante o cortante no mágico.
  const ropa = p.equipo?.ropa;
  if (ropa?.acorazada) out.push({ tipo: 'reduccion', que: 'Contundente, perforante y cortante no mágico', valor: 2, origen: `${ropa.nombre} (acorazada)` });
  for (const m of p.defensas ?? []) out.push({ tipo: m.tipo, que: m.que, valor: m.valor, origen: m.origen || 'Añadida a mano', id: m.id });
  return [...out, ...defensasEstados(p.estados ?? [], p.estadosDetalle ?? {})];
}

/** Defensas que dan los estados (Катя, 18-dic): Petrificado = resistencia a todo el daño e inmune a Envenenado. */
export function defensasEstados(estados: string[], det: DetallesEstados = {}): Defensa[] {
  // Fuego enano (v1.5, estado propio): resistencia al frío hasta el siguiente descanso.
  const out: Defensa[] = estados.includes('fuegoEnano') ? [{ tipo: 'resistencia', que: 'Frío', origen: `Fuego enano${det.fuegoEnano?.fuente ? ` (${det.fuegoEnano.fuente})` : ''}` }] : [];
  if (!estadosEfectivos(estados, det).includes('petrificado')) return out;
  return [...out,
    { tipo: 'resistencia', que: 'Todo el daño', origen: 'Petrificado' },
    { tipo: 'inmunidad', que: 'Envenenado (y venenos)', origen: 'Petrificado' },
  ];
}

/** Agrupadas por tipo, en el orden de TIPOS_DEFENSA. */
export const defensasPorTipo = (l: Defensa[]) => TIPOS_DEFENSA.map((t) => ({ ...t, lista: l.filter((d) => d.tipo === t.id) })).filter((g) => g.lista.length);
export const textoDefensa = (d: Defensa) => (d.tipo === 'reduccion' && d.valor ? `${d.que} (RD ${d.valor})` : d.que);
