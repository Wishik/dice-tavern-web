import type { Item, Personaje } from './types';
import { L, T, RU_CLASES } from './i18n';
import { clasesDe } from './multiclase';
import { ARMAS_NINJA, ARTESANO, INSTRUMENTOS, ORDENES_CABALLERO, elegido } from './elecciones';
import { baseCargada, normalizarTexto } from './data';
import { mejorasEquipadas } from './bonosObjetos';

/** Competencias con armas, armaduras y herramientas: las automáticas salen de clase, multiclase, elecciones y dotes. */
export type TipoComp = 'armas' | 'armaduras' | 'herramientas' | 'otras';
export const TIPOS_COMP: { id: TipoComp; es: string; ru: string; icono: string }[] = [
  { id: 'armas', es: 'Armas', ru: 'Оружие', icono: '⚔️' },
  { id: 'armaduras', es: 'Armaduras', ru: 'Доспехи', icono: '🛡️' },
  { id: 'herramientas', es: 'Herramientas', ru: 'Инструменты', icono: '🛠️' },
  { id: 'otras', es: 'Otras', ru: 'Другое', icono: '✦' },
];
export interface CompPropia { id: string; tipo: TipoComp; nombre: string }
export interface CompAuto { clave: string; tipo: TipoComp; es: string; ru: string; origenes: string[] }

type Par = [string, string];
const SEN: Par = ['Armas sencillas', 'Простое оружие'];
const MAR: Par = ['Armas marciales', 'Воинское оружие'];
const LIG: Par = ['Armaduras ligeras', 'Лёгкие доспехи'];
const MED: Par = ['Armaduras medias', 'Средние доспехи'];
const PES: Par = ['Armaduras pesadas', 'Тяжёлые доспехи'];
const ESC: Par = ['Escudos', 'Щиты'];
const LADRON: Par = ['Herramientas de ladrón', 'Воровские инструменты'];

const CLASE: Record<string, { armas: Par[]; armaduras: Par[]; herramientas?: Par[] }> = {
  'Bárbaro': { armas: [SEN, MAR], armaduras: [LIG, MED, ESC] },
  'Bardo': { armas: [SEN], armaduras: [LIG] },
  'Brujo': { armas: [SEN], armaduras: [LIG] },
  'Clérigo': { armas: [SEN], armaduras: [LIG, MED, ESC] },
  'Druida': { armas: [SEN], armaduras: [LIG, ESC] },
  'Explorador': { armas: [SEN, MAR], armaduras: [LIG, MED, ESC] },
  'Guerrero': { armas: [SEN, MAR], armaduras: [LIG, MED, PES, ESC] },
  'Hechicero': { armas: [SEN], armaduras: [] },
  'Mago': { armas: [SEN], armaduras: [] },
  'Monje': { armas: [SEN, ['Armas marciales con la propiedad «ligera»', 'Воинское оружие со свойством «лёгкое»']], armaduras: [] },
  'Paladín': { armas: [SEN, MAR], armaduras: [LIG, MED, PES, ESC] },
  'Pícaro': { armas: [SEN, ['Armas marciales «ligeras» o «sutiles»', 'Воинское оружие «лёгкое» или «фехтовальное»']], armaduras: [LIG], herramientas: [LADRON] },
};
/** Al entrar por multiclase (PHB 2024). */
const MULTI: Record<string, { armas?: Par[]; armaduras?: Par[]; herramientas?: Par[] }> = {
  'Bárbaro': { armas: [MAR], armaduras: [ESC] },
  'Bardo': { armaduras: [LIG] },
  'Brujo': { armaduras: [LIG] },
  'Clérigo': { armaduras: [LIG, MED, ESC] },
  'Druida': { armaduras: [LIG, ESC] },
  'Explorador': { armas: [MAR], armaduras: [LIG, MED, ESC] },
  'Guerrero': { armas: [MAR], armaduras: [LIG, MED, ESC] },
  'Paladín': { armas: [MAR], armaduras: [LIG, MED, ESC] },
  'Pícaro': { armaduras: [LIG], herramientas: [LADRON] },
};
const DOTES: Record<string, { armas?: Par[]; armaduras?: Par[] }> = {
  'Matón de taberna': { armas: [['Armas improvisadas', 'Импровизированное оружие']] },
  'Entrenamiento con armas marciales': { armas: [MAR] },
  'Entrenamiento con armas exóticas': { armas: [['Armas exóticas', 'Экзотическое оружие']] },
  'Ligeramente acorazado': { armaduras: [LIG, ESC] },
  'Moderadamente acorazado': { armaduras: [MED] },
  'Muy acorazado': { armaduras: [PES] },
};

export const claveComp = (tipo: TipoComp, nombre: string) => `${tipo}:${normalizarTexto(nombre)}`;

const parDe = (nombre: string): Par => {
  const op = [...INSTRUMENTOS, ...ARTESANO].find((x) => x.valor === nombre);
  return op ? [op.es, op.ru] : [nombre, nombre];
};

/** Competencias automáticas (sin repetir: si dos cosas dan lo mismo, se juntan los orígenes). */
export function competenciasAuto(p: Personaje): CompAuto[] {
  const mapa = new Map<string, CompAuto>();
  const add = (tipo: TipoComp, [es, ru]: Par, origen: string) => {
    const k = claveComp(tipo, es);
    const e = mapa.get(k);
    if (e) { if (!e.origenes.includes(origen)) e.origenes.push(origen); } else mapa.set(k, { clave: k, tipo, es, ru, origenes: [origen] });
  };
  const addTodo = (d: { armas?: Par[]; armaduras?: Par[]; herramientas?: Par[] } | undefined, origen: string) => {
    d?.armas?.forEach((x) => add('armas', x, origen));
    d?.armaduras?.forEach((x) => add('armaduras', x, origen));
    d?.herramientas?.forEach((x) => add('herramientas', x, origen));
  };
  const todas = clasesDe(p);
  todas.forEach((c, i) => {
    const org = T(RU_CLASES, c.clase);
    addTodo(i === 0 ? CLASE[c.clase] : MULTI[c.clase], org);
    if (c.clase === 'Clérigo' && p.elecciones?.['Clérigo:orden']?.[0] === 'Protector') addTodo({ armas: [MAR], armaduras: [PES] }, `${org} (${L('Protector', 'Защитник')})`);
    if (c.clase === 'Druida' && p.elecciones?.['Druida:orden']?.[0] === 'Guardián') addTodo({ armas: [MAR], armaduras: [MED] }, `${org} (${L('Guardián', 'Страж')})`);
    if (c.clase === 'Bardo' && c.subclase === 'Colegio del valor' && c.nivel >= 3) addTodo({ armas: [MAR], armaduras: [MED, ESC] }, `${org} (${L('Colegio del valor', 'Коллегия доблести')})`);
    for (const s of ['instrumentos', 'herramienta']) elegido(p, `${c.clase}:${s}`).forEach((n) => add('herramientas', parDe(n), org));
    // Subclases
    if (c.nivel >= 3 && c.subclase) {
      const os = `${org} (${c.subclase})`;
      const armas = (l: string[]) => l.forEach((n) => add('armas', [n, n], os));
      if (c.subclase === 'Asesino') { add('herramientas', ['Útiles de envenenador', 'Набор отравителя'], os); add('herramientas', ['Útiles para disfrazarse', 'Набор для грима'], os); }
      if (c.subclase === 'Tirador experto') add('armas', ['Todas las armas a distancia', 'Всё дальнобойное оружие'], os);
      if (c.subclase === 'Monje de la misericordia') add('herramientas', ['Útiles de herborista', 'Набор травника'], os);
      if (c.subclase === 'Monje de la sombra (Ninja)') armas(ARMAS_NINJA);
      const orden = elegido(p, `${c.clase}:sub:orden`)[0];
      if (c.subclase === 'Caballero de la orden' && orden) armas(ORDENES_CABALLERO[orden] ?? []);
      elegido(p, `${c.clase}:sub:herramienta`).forEach((n) => add('herramientas', parDe(n), os));
    }
  });
  // Las otras clases también «tienen» lo que ya sale de la principal (p. ej. Armas sencillas: Pícaro, Mago); solo se añade el origen.
  for (const c of todas.slice(1)) {
    const d = CLASE[c.clase]; if (!d) continue;
    const org = T(RU_CLASES, c.clase);
    for (const [tipo, lista] of [['armas', d.armas], ['armaduras', d.armaduras], ['herramientas', d.herramientas ?? []]] as const)
      for (const [es] of lista) { const e = mapa.get(claveComp(tipo, es)); if (e && !e.origenes.includes(org)) e.origenes.push(org); }
  }
  for (const d of p.dotes) addTodo(DOTES[d.nombre], d.nombre);
  elegido(p, 'dote:musico').forEach((n) => add('herramientas', parDe(n), 'Músico'));
  elegido(p, 'dote:fabricante').forEach((n) => add('herramientas', parDe(n), 'Fabricante'));
  // Objetos equipados con «Competencia con armas / armaduras / herramientas».
  for (const { it, b } of mejorasEquipadas(p)) {
    const t = b.donde === 'comp:armas' ? 'armas' : b.donde === 'comp:armaduras' ? 'armaduras' : b.donde === 'comp:herramientas' ? 'herramientas' : null;
    if (t && b.texto?.trim()) add(t, parDe(b.texto.trim()), `🎒 ${it.nombre}`);
  }
  return [...mapa.values()];
}

/** Texto que ponía el antiguo botón «Rellenar desde la clase» (si sigue igual, ya no hace falta mostrarlo). */
export const textoAntiguoClase = (a: { armas: string; armaduras: string; herramientas: string }) =>
  [`Armas: ${a.armas}`, `Armaduras: ${a.armaduras}`, a.herramientas && `Herramientas: ${a.herramientas}`].filter(Boolean).join('\n');

/** Categoría de un arma en minúsculas sin tildes («arma marcial cuerpo a cuerpo»): la guardada o la de la base del manual. */
function categoriaDe(it: Item): string {
  const c = it.detalles?.['Categoría'];
  if (c) return normalizarTexto(c);
  const nombre = it.detalles?.['Tipo de arma'] ?? it.nombre;
  const buscar = (n: string) => baseCargada()?.find((o) => o.tipo === 'arma' && normalizarTexto(o.nombre) === normalizarTexto(n));
  // Objetos de la base antigua: «Katana (Espada larga)» → «Katana».
  const b = buscar(nombre) ?? buscar(nombre.replace(/\s*\(.*\)\s*$/, ''));
  return normalizarTexto(b?.categoria ?? '');
}

/** ¿Esta competencia de armas (texto: «Armas marciales», «Armas sencillas a distancia», «Espadón»…) cubre el arma? */
export function compCubreArma(comp: string, it: Item): boolean {
  const n = normalizarTexto(comp);
  const props = normalizarTexto(it.detalles?.['Propiedades'] ?? '');
  const esArma = it.tipo === 'arma';
  if (/improvisad/.test(n)) return !esArma;
  if (!esArma) return false;
  const cat = categoriaDe(it);
  const distancia = /distancia/.test(cat) || /municion/.test(props);
  if (/todas las armas a distancia/.test(n)) return distancia;
  const grupo = /sencill/.test(n) ? 'sencill' : /marcial/.test(n) ? 'marcial' : /exotic/.test(n) ? 'exotic' : null;
  if (grupo && /^armas?\b/.test(n)) {
    if (!cat.includes(grupo)) return false;
    if (/cuerpo a cuerpo/.test(n) && distancia) return false;
    if (/a distancia/.test(n) && !distancia) return false;
    // «con la propiedad ligera», «ligeras o sutiles»…
    const pide = [/liger/.test(n) && 'liger', /sutil/.test(n) && 'sutil'].filter(Boolean) as string[];
    return !pide.length || pide.some((x) => props.includes(x));
  }
  // Un arma suelta: por su nombre o el del arma base.
  const nombres = [it.nombre, it.detalles?.['Tipo de arma'] ?? ''].filter(Boolean).map(normalizarTexto);
  const sing = (s: string) => s.replace(/(es|s)$/, '');
  return nombres.some((x) => x === n || sing(x) === sing(n));
}

/** ¿Eres competente con esta arma? (clase, multiclase, dotes, subclase, objetos equipados y las que añadiste a mano). */
export function competenteConArma(p: Personaje, it: Item): boolean {
  // Armas naturales (garras, mordisco, golpe sin armas…): siempre competente.
  if (it.detalles?.['Categoría'] === 'Natural') return true;
  const ocultas = p.compOcultas ?? [];
  const textos = [
    ...competenciasAuto(p).filter((c) => c.tipo === 'armas' && !ocultas.includes(c.clave)).map((c) => c.es),
    ...(p.compPropias ?? []).filter((c) => c.tipo === 'armas' || c.tipo === 'otras').map((c) => c.nombre),
  ];
  return textos.some((t) => compCubreArma(t, it));
}
