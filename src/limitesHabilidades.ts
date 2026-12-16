import type { Clase, Trasfondo } from './data';
import type { Personaje } from './types';
import { HABILIDADES, idHabilidad } from './rules';
import { fijosRaza } from './ocultos';
import { HABILIDADES_MULTICLASE, clasesDe, conSubclase, dotesDeClases } from './multiclase';
import { bonosActivos } from './bonos';

/** Una fuente que da competencias o pericias en habilidades «a elegir» (las fijas de raza ya se suman solas en bonos.ts). */
export interface FuenteHabilidad { es: string; ru: string; comp: number; pericia: number; /** Vale como competencia o, si ya la tienes, como pericia. */ flexible?: boolean }

export interface Limites { comp: number; pericia: number; fuentes: FuenteHabilidad[] }

const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

/** Dotes que tocan habilidades. */
const DOTES: Record<string, Omit<FuenteHabilidad, 'es' | 'ru'>> = {
  'Habilidoso': { comp: 3, pericia: 0 },
  'Experto en habilidades': { comp: 1, pericia: 1 },
  'Mente aguda': { comp: 1, pericia: 0, flexible: true },
  'Observador': { comp: 1, pericia: 0, flexible: true },
  'Don de la habilidad': { comp: HABILIDADES.length, pericia: 1 },
};

/** Rasgos de raza con habilidades a elegir. */
const RASGOS: Record<string, Omit<FuenteHabilidad, 'es' | 'ru'>> = {
  'Hábil': { comp: 2, pericia: 0 },
  'Saber del cazador': { comp: 2, pericia: 0 },
  'Instinto ancestral': { comp: 1, pericia: 0, flexible: true },
  'Conocimiento astral': { comp: 1, pericia: 0 },
};

/** Subclases que dan competencias en habilidades (nivel 3). */
const SUBCLASES: Record<string, number> = {
  'Colegio del conocimiento': 3,
  'Errante feérico': 1,
  'Maestro del combate': 1,
};

/** Pericias por nivel de clase: [nivel, cantidad]. */
const PERICIAS: Record<string, [number, number, string][]> = {
  'Bardo': [[2, 2, 'Pericia'], [9, 2, 'Pericia']],
  'Explorador': [[2, 1, 'Explorador hábil'], [9, 2, 'Pericia']],
  'Mago': [[2, 1, 'Académico']],
  'Pícaro': [[1, 2, 'Pericia'], [6, 2, 'Pericia']],
};

export function habilidadesTrasfondo(p: Personaje, trasfondos: Trasfondo[] | null): string[] {
  const t = trasfondos?.find((x) => x.nombre === p.trasfondoEstilo);
  if (t?.personalizado) return p.habTrasfondo ?? [];
  return (t?.habilidades ?? []).map((h) => idHabilidad(h)).filter(Boolean) as string[];
}

/** Cuántas competencias y pericias en habilidades le tocan al personaje, y de dónde salen. */
export function limitesHabilidades(p: Personaje, clase: Clase | null | undefined, trasfondos: Trasfondo[] | null): Limites {
  const f: FuenteHabilidad[] = [];
  if (clase) f.push({ es: p.clase, ru: p.clase, comp: clase.atributos.habilidadesN, pericia: 0 });
  const tras = habilidadesTrasfondo(p, trasfondos);
  const personalizado = !!trasfondos?.find((x) => x.nombre === p.trasfondoEstilo)?.personalizado;
  if (tras.length || personalizado) f.push({ es: 'Trasfondo', ru: 'Предыстория', comp: personalizado ? 2 : tras.length, pericia: 0 });
  clasesDe(p).forEach((c, i) => {
    // Las otras clases (multiclase) solo dan las habilidades que marca la regla de multiclase.
    if (i > 0 && HABILIDADES_MULTICLASE[c.clase]) f.push({ es: `${c.clase} (multiclase)`, ru: `${c.clase} (мультикласс)`, comp: HABILIDADES_MULTICLASE[c.clase], pericia: 0 });
    if (c.clase === 'Bárbaro' && c.nivel >= 3) f.push({ es: 'Conocimiento primigenio', ru: 'Conocimiento primigenio', comp: 1, pericia: 0 });
    if (c.nivel >= 3) for (const [s, n] of Object.entries(SUBCLASES)) if (igual(s, c.subclase ?? '')) f.push({ es: s, ru: s, comp: n, pericia: 0 });
    for (const [nivel, n, nombre] of PERICIAS[c.clase] ?? []) if (c.nivel >= nivel) f.push({ es: `${nombre} (niv. ${nivel})`, ru: `${nombre} (ур. ${nivel})`, comp: 0, pericia: n });
  });

  const rasgos = new Set([...(fijosRaza(p)), ...(p.rasgosRaza ?? [])]);
  // El humano elige entre una dote extra o dos habilidades: si ya tiene más dotes de las que le tocan, eligió la dote.
  const dotesNormales = (p.trasfondoEstilo ? 1 : 0) + dotesDeClases(p, clase);
  const humanoConDote = p.raza === 'Humanos' && (p.dotes ?? []).length > dotesNormales;
  for (const [r, v] of Object.entries(RASGOS)) if (rasgos.has(r) && !(r === 'Hábil' && humanoConDote)) f.push({ es: r, ru: r, ...v });
  for (const d of p.dotes ?? []) { const k = Object.keys(DOTES).find((x) => igual(x, d.nombre)); if (k) f.push({ es: k, ru: k, ...DOTES[k] }); }

  // Conocimiento del Arquero Arcano: Arcano y Naturaleza; por cada una que ya tuvieras, otra habilidad a tu elección.
  if (conSubclase(p, 'Guerrero', 'Arquero arcano')) {
    const otras = new Set(bonosActivos(p).filter((b) => b.origen !== 'Conocimiento del Arquero Arcano').flatMap((b) => b.b.competencia ?? []));
    const repetidas = ['arcano', 'naturaleza'].filter((h) => otras.has(h) || p.habilidades[h]?.comp).length;
    if (repetidas) f.push({ es: 'Arquero arcano (ya las tenías)', ru: 'Arquero arcano (уже были)', comp: repetidas, pericia: 0 });
  }
  const comp = Math.min(HABILIDADES.length, f.reduce((s, x) => s + x.comp, 0));
  const pericia = f.reduce((s, x) => s + x.pericia + (x.flexible ? x.comp : 0), 0);
  return { comp, pericia, fuentes: f };
}

/**
 * Qué casillas marcadas pasan del límite (se pintan en rojo). Cuentan como «de más» las últimas que se marcaron;
 * las que no tienen orden (fichas antiguas) se consideran antes: trasfondo, luego las de la clase, luego el resto.
 */
export function sobrantes(marcadas: string[], limite: number, orden: string[] | undefined, prioridad: string[]): Set<string> {
  if (marcadas.length <= limite) return new Set();
  const pos = (h: string) => { const i = (orden ?? []).indexOf(h); return i < 0 ? -1000 + (prioridad.includes(h) ? prioridad.indexOf(h) : prioridad.length + HABILIDADES.findIndex((x) => x.id === h)) : i; };
  const lista = [...marcadas].sort((a, b) => pos(a) - pos(b));
  return new Set(lista.slice(limite));
}

/** Apunta el orden en que se marcan las casillas (para saber cuáles son las de más). */
export function anotarOrden(orden: string[] | undefined, id: string, marcada: boolean): string[] {
  const o = (orden ?? []).filter((x) => x !== id);
  return marcada ? [...o, id] : o;
}
