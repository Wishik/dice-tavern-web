import type { BonoItem, Item, Personaje, RanuraEquipo } from './types';
import { ATRIBUTOS, NOMBRE_ATRIBUTO } from './types';

/**
 * Mejoras de los objetos equipados (un amuleto +1 a la CA, unas botas +2 a Sigilo…).
 * Solo cuentan mientras el objeto está puesto en algún hueco del equipo.
 * El ataque y el daño de un arma solo valen para esa arma (ver `bonoPropioArma`);
 * los de cualquier otro objeto valen para todas las armas.
 */
export interface BonoEquipo { donde: string; valor: number; origen: string; dado?: string; tipo?: string; filtro?: BonoItem['filtro'] }

/** Grupos de habilidades de la mesa. */
export const HAB_GRUPOS: Record<string, string[]> = {
  cognitivas: ['arcano', 'historia', 'investigacion', 'medicina', 'naturaleza', 'religion', 'supervivencia'],
  fisicas: ['acrobacias', 'atletismo', 'juegoManos', 'percepcion', 'sigilo'],
  sociales: ['engano', 'interpretacion', 'intimidacion', 'perspicacia', 'persuasion', 'animales'],
};
export const FISICAS = ['FUE', 'DES', 'CON'];
export const MENTALES = ['INT', 'SAB', 'CAR'];

/** Opciones del desplegable de mejoras, en orden (lista de la mesa). */
export function opcionesBono(habilidades: { id: string; nombre: string }[]): { id: string; es: string; ru: string; grupo: string }[] {
  return [
    { id: 'pgMax', es: 'PG máximos', ru: 'Макс. хиты', grupo: 'Recursos' },
    { id: 'pmMax', es: 'Maná máximo', ru: 'Макс. мана', grupo: 'Recursos' },
    { id: 'CA', es: 'Clase de armadura (CA)', ru: 'Класс доспеха (КД)', grupo: 'Combate' },
    { id: 'iniciativa', es: 'Iniciativa', ru: 'Инициатива', grupo: 'Combate' },
    { id: 'arma:bono', es: 'Bonificador del arma (solo esta arma)', ru: 'Бонус оружия (только это оружие)', grupo: 'Combate' },
    { id: 'arma:ataque', es: 'Ataque del arma (solo esta arma)', ru: 'Атака оружия (только это оружие)', grupo: 'Combate' },
    { id: 'arma:dano', es: 'Daño del arma (solo esta arma)', ru: 'Урон оружия (только это оружие)', grupo: 'Combate' },
    { id: 'ataque', es: 'Ataque con armas (todas)', ru: 'Атака оружием (всё)', grupo: 'Combate' },
    { id: 'dano', es: 'Daño con armas (todas)', ru: 'Урон оружием (всё)', grupo: 'Combate' },
    { id: 'ataque:cac', es: 'Ataque con armas cuerpo a cuerpo', ru: 'Атака оружием ближнего боя', grupo: 'Combate' },
    { id: 'dano:cac', es: 'Daño con armas cuerpo a cuerpo', ru: 'Урон оружием ближнего боя', grupo: 'Combate' },
    { id: 'ataque:dist', es: 'Ataque con armas a distancia', ru: 'Атака дальнобойным оружием', grupo: 'Combate' },
    { id: 'dano:dist', es: 'Daño con armas a distancia', ru: 'Урон дальнобойным оружием', grupo: 'Combate' },
    { id: 'ataque:arroj', es: 'Ataque con armas arrojadizas (al lanzar)', ru: 'Атака метательным оружием (бросок)', grupo: 'Combate' },
    { id: 'dano:arroj', es: 'Daño con armas arrojadizas (al lanzar)', ru: 'Урон метательным оружием (бросок)', grupo: 'Combate' },
    { id: 'conjBono', es: 'Bonificador de conjuros (ataque, daño, sanación y CD)', ru: 'Бонус заклинаний (атака, урон, лечение, СЛ)', grupo: 'Combate' },
    { id: 'ataqueConjuro', es: 'Ataque con conjuros', ru: 'Атака заклинаниями', grupo: 'Combate' },
    { id: 'danoConjuro', es: 'Daño con conjuros', ru: 'Урон заклинаний', grupo: 'Combate' },
    { id: 'curaConjuro', es: 'Sanación con conjuros', ru: 'Лечение заклинаниями', grupo: 'Combate' },
    { id: 'cdConjuro', es: 'CD con conjuros', ru: 'СЛ заклинаний', grupo: 'Combate' },
    { id: 'velocidad', es: 'Velocidad andando (pies; corriendo ×2)', ru: 'Скорость шагом (фт; бегом ×2)', grupo: 'Velocidad' },
    { id: 'vel:corriendo', es: 'Velocidad corriendo (pies)', ru: 'Скорость бегом (фт)', grupo: 'Velocidad' },
    { id: 'vel:trepando', es: 'Velocidad trepando (pies)', ru: 'Скорость лазания (фт)', grupo: 'Velocidad' },
    { id: 'vel:nadando', es: 'Velocidad nadando (pies)', ru: 'Скорость плавания (фт)', grupo: 'Velocidad' },
    { id: 'vel:volando', es: 'Velocidad volando (pies)', ru: 'Скорость полёта (фт)', grupo: 'Velocidad' },
    { id: 'car:fisicas', es: 'Características físicas (FUE, DES, CON)', ru: 'Физические характеристики (СИЛ, ЛОВ, ТЕЛ)', grupo: 'Características' },
    { id: 'car:mentales', es: 'Características mentales (INT, SAB, CAR)', ru: 'Ментальные характеристики (ИНТ, МДР, ХАР)', grupo: 'Características' },
    ...ATRIBUTOS.map((a) => ({ id: a, es: NOMBRE_ATRIBUTO[a], ru: a, grupo: 'Características' })),
    { id: 'salv:todas', es: 'Todas las salvaciones', ru: 'Все спасброски', grupo: 'Salvaciones' },
    { id: 'salv:fisicas', es: 'Salvaciones físicas (FUE, DES, CON)', ru: 'Физические спасброски', grupo: 'Salvaciones' },
    { id: 'salv:mentales', es: 'Salvaciones mentales (INT, SAB, CAR)', ru: 'Ментальные спасброски', grupo: 'Salvaciones' },
    ...ATRIBUTOS.map((a) => ({ id: `salv:${a}`, es: `Salvación de ${NOMBRE_ATRIBUTO[a]}`, ru: `Спасбросок ${a}`, grupo: 'Salvaciones' })),
    { id: 'hab:todas', es: 'Todas las habilidades', ru: 'Все навыки', grupo: 'Habilidades' },
    { id: 'hab:cognitivas', es: 'Habilidades cognitivas', ru: 'Когнитивные навыки', grupo: 'Habilidades' },
    { id: 'hab:fisicas', es: 'Habilidades físicas', ru: 'Физические навыки', grupo: 'Habilidades' },
    { id: 'hab:sociales', es: 'Habilidades sociales', ru: 'Социальные навыки', grupo: 'Habilidades' },
    ...habilidades.map((h) => ({ id: `hab:${h.id}`, es: h.nombre, ru: h.nombre, grupo: 'Habilidades' })),
    { id: 'comp:armas', es: 'Competencia con armas', ru: 'Владение оружием', grupo: 'Competencias' },
    { id: 'comp:armaduras', es: 'Competencia con armaduras y escudos', ru: 'Владение доспехами и щитами', grupo: 'Competencias' },
    { id: 'comp:herramientas', es: 'Competencia con herramientas', ru: 'Владение инструментами', grupo: 'Competencias' },
    { id: 'comp:hab:todas', es: 'Competencia en todas las habilidades', ru: 'Владение всеми навыками', grupo: 'Competencias' },
    { id: 'comp:hab:cognitivas', es: 'Competencia en habilidades cognitivas', ru: 'Владение когнитивными навыками', grupo: 'Competencias' },
    { id: 'comp:hab:fisicas', es: 'Competencia en habilidades físicas', ru: 'Владение физическими навыками', grupo: 'Competencias' },
    { id: 'comp:hab:sociales', es: 'Competencia en habilidades sociales', ru: 'Владение социальными навыками', grupo: 'Competencias' },
    ...habilidades.map((h) => ({ id: `comp:hab:${h.id}`, es: `Competencia en ${h.nombre}`, ru: `Владение: ${h.nombre}`, grupo: 'Competencias' })),
    { id: 'comp:salv:todas', es: 'Competencia en todas las salvaciones', ru: 'Владение всеми спасбросками', grupo: 'Competencias' },
    { id: 'comp:salv:fisicas', es: 'Competencia en salvaciones físicas (FUE, DES, CON)', ru: 'Владение физическими спасбросками', grupo: 'Competencias' },
    { id: 'comp:salv:mentales', es: 'Competencia en salvaciones mentales (INT, SAB, CAR)', ru: 'Владение ментальными спасбросками', grupo: 'Competencias' },
    ...ATRIBUTOS.map((a) => ({ id: `comp:salv:${a}`, es: `Competencia en la salvación de ${NOMBRE_ATRIBUTO[a]}`, ru: `Владение спасброском ${a}`, grupo: 'Competencias' })),
    ...habilidades.map((h) => ({ id: `pericia:hab:${h.id}`, es: `Pericia en ${h.nombre}`, ru: `Компетентность: ${h.nombre}`, grupo: 'Pericia' })),
    { id: 'ataques:habil', es: 'Ataques por turno (mano hábil)', ru: 'Атак за ход (ведущая рука)', grupo: 'Por turno' },
    { id: 'ataques:torpe', es: 'Ataques por turno (mano torpe)', ru: 'Атак за ход (вторая рука)', grupo: 'Por turno' },
    { id: 'conjTurno:estandar', es: 'Conjuros por turno (acción estándar)', ru: 'Заклинаний за ход (основное действие)', grupo: 'Por turno' },
    { id: 'conjTurno:adicional', es: 'Conjuros por turno (acción adicional)', ru: 'Заклинаний за ход (бонусное действие)', grupo: 'Por turno' },
    { id: 'conjuro', es: 'Concede un conjuro', ru: 'Даёт заклинание', grupo: 'Conjuros' },
    { id: 'nota', es: 'Nota (resistencia al fuego, no necesitas dormir…)', ru: 'Заметка (сопротивление огню…)', grupo: 'Otros' },
  ];
}

/** ¿La mejora `b` (con su `donde`) toca a `donde`? Incluye los grupos (todas, físicas, mentales…). */
export function cubre(bDonde: string, donde: string): boolean {
  if (bDonde === donde) return true;
  if ((ATRIBUTOS as readonly string[]).includes(donde)) return bDonde === (FISICAS.includes(donde) ? 'car:fisicas' : 'car:mentales');
  if (donde.startsWith('salv:')) { const a = donde.slice(5); return bDonde === 'salv:todas' || bDonde === (FISICAS.includes(a) ? 'salv:fisicas' : 'salv:mentales'); }
  if (donde.startsWith('hab:') && !['hab:todas', 'hab:cognitivas', 'hab:fisicas', 'hab:sociales'].includes(donde)) {
    const h = donde.slice(4);
    return bDonde === 'hab:todas' || Object.entries(HAB_GRUPOS).some(([g, l]) => bDonde === `hab:${g}` && l.includes(h));
  }
  // El bonificador general de conjuros vale para ataque, daño, sanación y CD.
  if (['ataqueConjuro', 'danoConjuro', 'curaConjuro', 'cdConjuro'].includes(donde)) return bDonde === 'conjBono';
  return false;
}
/** Claves de mejoras de «todas las armas» que tocan a un ataque: generales + cuerpo a cuerpo, a distancia o al lanzar. */
export const clavesArma = (que: 'ataque' | 'dano', distancia: boolean, arrojando = false) => [que, `${que}:${arrojando ? 'arroj' : distancia ? 'dist' : 'cac'}`];

const RANURAS: RanuraEquipo[] = ['yelmo', 'amuleto', 'armadura', 'capa', 'brazalete', 'guantes', 'anillo1', 'anillo2', 'cinto', 'botas', 'carcaj', 'manoHabil', 'manoTorpe'];

/** Todas las mejoras de lo que llevas puesto (sin el ataque/daño propio de las armas). */
export function bonosEquipo(p: Personaje): BonoEquipo[] {
  const out: BonoEquipo[] = [];
  for (const r of RANURAS) {
    const it = p.equipo?.[r];
    if (!it?.bonos?.length) continue;
    // Solo cuenta en su casilla: en las manos, armas y escudos (un anillo en la mano no da nada).
    if ((r === 'manoHabil' || r === 'manoTorpe') && it.tipo !== 'arma' && it.tipo !== 'escudo') continue;
    for (const b of it.bonos) {
      if (!b.valor && !b.dado) continue;
      if (b.donde.startsWith('arma:') || b.donde === 'nota' || b.donde === 'pgMax' || b.donde === 'pmMax') continue;
      // Dado y número pueden ir juntos (+1d4 +2); el daño puede llevar su tipo.
      if (b.dado) out.push({ donde: b.donde, valor: 0, dado: b.dado, origen: it.nombre, tipo: b.tipo, filtro: b.filtro });
      if (b.valor) out.push({ donde: b.donde, valor: b.valor, origen: it.nombre, tipo: b.tipo, filtro: b.filtro });
    }
  }
  return out;
}

/** Mejoras sin número (competencias, conjuros…) de lo equipado, con su objeto. En las manos solo cuentan armas y escudos. */
export function mejorasEquipadas(p: Personaje): { it: Item; b: BonoItem; i: number }[] {
  const out: { it: Item; b: BonoItem; i: number }[] = [];
  for (const r of RANURAS) {
    const it = p.equipo?.[r];
    if (!it?.bonos?.length) continue;
    if ((r === 'manoHabil' || r === 'manoTorpe') && it.tipo !== 'arma' && it.tipo !== 'escudo') continue;
    it.bonos.forEach((b, i) => out.push({ it, b, i }));
  }
  return out;
}
/** Mejoras sin número: no se cuentan como número ni como dado. */
export const esMejoraSinNumero = (donde: string) => donde.startsWith('comp:') || donde.startsWith('pericia:') || donde === 'conjuro' || donde === 'nota';
/** Objetos equipados que dan competencia en la habilidad (ella sola, su grupo o todas). */
export const compObjetoHab = (p: Personaje, id: string) => mejorasEquipadas(p).filter(({ b }) => b.donde.startsWith('comp:hab:') && cubre(b.donde.slice(5), `hab:${id}`)).map(({ it }) => it.nombre);
/** Objetos equipados que dan pericia en la habilidad (siempre individual; también dan la competencia). */
export const periciaObjetoHab = (p: Personaje, id: string) => mejorasEquipadas(p).filter(({ b }) => b.donde === `pericia:hab:${id}`).map(({ it }) => it.nombre);
/** Objetos equipados que dan competencia en la salvación (ella sola, físicas/mentales o todas). */
export const compObjetoSalv = (p: Personaje, a: string) => mejorasEquipadas(p).filter(({ b }) => b.donde.startsWith('comp:salv:') && cubre(b.donde.slice(5), `salv:${a}`)).map(({ it }) => it.nombre);

/** Mejoras de lo equipado que tocan a `donde` («salv:FUE» incluye las de «Todas las salvaciones»). */
export function bonosEquipoEn(p: Personaje, donde: string): BonoEquipo[] {
  // El daño con tipo propio no se mezcla con el del arma: va aparte (ver `partesDanoObjetos`).
  return todosEn(p, donde).filter((b) => !b.dado && !(donde === 'dano' && b.tipo));
}
const todosEn = (p: Personaje, donde: string) => bonosEquipo(p).filter((b) => cubre(b.donde, donde));
/** Mejoras de lo equipado para varias claves a la vez (p. ej. ataque + ataque a distancia). */
export const todosEnVarias = (p: Personaje, claves: string[]) => bonosEquipo(p).filter((b) => claves.includes(b.donde));
/** Dados que suman los objetos equipados a una tirada (p. ej. ['1d4'] por un amuleto de +1d4 a las salvaciones). */
export const dadosEquipo = (p: Personaje, donde: string) => todosEn(p, donde).filter((b) => b.dado).map((b) => b.dado!);
/** Dados del propio arma para su ataque o su daño. */
export const dadosPropioArma = (it: Item, que: 'ataque' | 'dano') => (it.bonos ?? []).filter((b) => b.donde === `arma:${que}` && b.dado).map((b) => b.dado!);
/** Dados de las mejoras de todas las armas (generales, cuerpo a cuerpo, a distancia o al lanzar). */
export const dadosArmas = (p: Personaje, claves: string[]) => todosEnVarias(p, claves).filter((b) => b.dado).map((b) => b.dado!);
/** Número de las mejoras de todas las armas (el daño con su propio tipo va aparte). */
export const sumaArmas = (p: Personaje, claves: string[]) => todosEnVarias(p, claves).filter((b) => !b.dado && !(b.donde.startsWith('dano') && b.tipo)).reduce((s, b) => s + b.valor, 0);
/** Mejoras que solo pueden ser un número (no se tiran): CA, CD, velocidad y características. */
export const soloFijo = (donde: string) => donde.startsWith('ataques:') || donde.startsWith('conjTurno:') || ['CA', 'cdConjuro', 'velocidad', 'arma:bono', 'conjBono', 'pgMax', 'pmMax', 'car:fisicas', 'car:mentales', ...ATRIBUTOS].includes(donde) || donde.startsWith('vel:');
export const DADOS_BONO = ['1d4', '1d6', '1d8', '1d10', '1d12', '2d4', '2d6', '2d8', '1d20'];
export const sumaEquipo = (p: Personaje, donde: string) => bonosEquipoEn(p, donde).reduce((s, b) => s + b.valor, 0);

/** Ataque o daño que da el propio arma con sus mejoras (además de su +N mágico). */
export const bonoPropioArma = (it: Item, que: 'ataque' | 'dano') => (it.bonos ?? []).filter((b) => (b.donde === `arma:${que}` && !b.dado && !(que === 'dano' && b.tipo)) || b.donde === 'arma:bono').reduce((s, b) => s + (b.valor || 0), 0);
/**
 * Daño extra de objetos que va aparte del modificador: los dados (+1d4) y los números con su propio tipo (+2 fuego).
 * De la propia arma, de la munición que dispara y de lo demás que llevas equipado. Sin tipo = el del arma.
 */
export function partesDanoObjetos(p: Personaje, propios: (Item | null | undefined)[], claves: string[] = ['dano']): { formula: string; tipo?: string }[] {
  const out: { formula: string; tipo?: string }[] = [];
  for (const it of propios) for (const b of it?.bonos ?? []) {
    if (b.donde !== 'arma:dano') continue;
    if (b.dado) out.push({ formula: b.dado, tipo: b.tipo });
    if (b.valor && b.tipo) out.push({ formula: String(b.valor), tipo: b.tipo });
  }
  for (const b of todosEnVarias(p, claves)) {
    if (b.dado) out.push({ formula: b.dado, tipo: b.tipo });
    else if (b.tipo && b.valor) out.push({ formula: String(b.valor), tipo: b.tipo });
  }
  return out;
}

/** PG o maná máximos que dan los objetos equipados: número + % del máximo base (redondeado a la baja). */
export function extraMaximo(p: Personaje, que: 'pgMax' | 'pmMax', base: number): { texto: string; valor: number }[] {
  const out: { texto: string; valor: number }[] = [];
  for (const r of RANURAS) {
    const it = p.equipo?.[r];
    if (!it?.bonos?.length) continue;
    if ((r === 'manoHabil' || r === 'manoTorpe') && it.tipo !== 'arma' && it.tipo !== 'escudo') continue;
    for (const b of it.bonos) {
      if (b.donde !== que) continue;
      const v = (porcBono(b) ? Math.floor((base * porcBono(b)) / 100) : 0) + fijoBono(b);
      if (v) out.push({ texto: it.nombre, valor: v });
    }
  }
  return out;
}
/** % de un bonus (PG/maná máximos); los antiguos guardaban el % en `valor` con `pct`. */
export const porcBono = (b: BonoItem) => b.porc ?? (b.pct ? b.valor : 0);
/** Parte fija de un bonus (sin el %). */
export const fijoBono = (b: BonoItem) => (b.pct && b.porc === undefined ? 0 : b.valor);
/** Notas de lo equipado (resistencias, «no necesitas dormir»…). */
export function notasEquipo(p: Personaje): { texto: string; origen: string }[] {
  const out: { texto: string; origen: string }[] = [];
  for (const r of RANURAS) {
    const it = p.equipo?.[r];
    if ((r === 'manoHabil' || r === 'manoTorpe') && it && it.tipo !== 'arma' && it.tipo !== 'escudo') continue;
    for (const b of it?.bonos ?? []) if (b.donde === 'nota' && b.texto?.trim()) out.push({ texto: b.texto.trim(), origen: it!.nombre });
  }
  return out;
}
