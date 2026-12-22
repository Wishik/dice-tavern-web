import { createContext, useContext, useState } from 'react';
import { L, idioma } from './i18n';
import type { Atributo, DetalleEstado, ModoDuracion } from './types';
import { NOMBRE_ATRIBUTO } from './types';
import { Modal } from './ui';
import { DiceCtx } from './dice';

/** Estados (condiciones) de D&D 2024 con un resumen corto de su efecto. */
const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const ESTADOS: { id: string; icono: string; es: string; ru: string; efEs: string; efRu: string; dano?: string }[] = [
  { id: 'agarrado', icono: '✊', es: 'Agarrado', ru: 'Схваченный', efEs: 'Velocidad 0. Desventaja en ataques contra quien no sea quien te agarra. Te puede arrastrar (cada pie le cuesta 1 extra, salvo que seas Diminuto o 2+ tamaños menor).', efRu: 'Скорость 0. Помеха на атаки по всем, кроме того, кто схватил. Он может тащить тебя (каждый фут стоит ему 1 лишний, если ты не Крошечный и не меньше на 2+ размера).' },
  { id: 'apresado', icono: '⛓️', es: 'Apresado', ru: 'Опутанный', efEs: 'Velocidad 0. Ataques contra ti con ventaja y tus ataques con desventaja. Desventaja en TS de Destreza.', efRu: 'Скорость 0. Атаки по тебе с преимуществом, твои атаки с помехой. Помеха на спасброски ЛОВ.' },
  { id: 'ardiendo', icono: '🔥', dano: '1d4', es: 'Ardiendo', ru: 'Горящий', efEs: '1d4 de daño de fuego al principio de cada turno. Como acción puedes apagarlo derribándote y rodando. También se apaga si te empapas, sumerges o ahogas.', efRu: '1к4 урона огнём в начале каждого хода. Действием можно потушить: лечь (сбит с ног) и кататься по земле. Гаснет и если промокнуть, погрузиться в воду или задохнуться.' },
  { id: 'asfixiandose', icono: '🫁', es: 'Asfixiándose', ru: 'Задыхающийся', efEs: 'Aguantas la respiración 1 + mod. CON minutos (mín. 30 s). Sin aire, sumas 1 nivel de Agotamiento al final de cada turno. Al recuperar el aliento pierdes esos niveles.', efRu: 'Дыхание задерживается на 1 + мод. ТЕЛ минут (мин. 30 с). Без воздуха +1 уровень истощения в конце каждого хода. Когда снова дышишь, эти уровни уходят.' },
  { id: 'asustado', icono: '😱', es: 'Asustado', ru: 'Испуганный', efEs: 'Desventaja en pruebas de característica y ataques mientras veas la fuente del miedo. No puedes acercarte a ella voluntariamente.', efRu: 'Помеха на проверки характеристик и атаки, пока видишь источник страха. Нельзя добровольно к нему приближаться.' },
  { id: 'aturdido', icono: '💫', es: 'Aturdido', ru: 'Ошеломлённый', efEs: 'Incapacitado. Fallas las TS de Fuerza y Destreza. Ataques contra ti con ventaja.', efRu: 'Недееспособен. Автоматически проваливает спасброски СИЛ и ЛОВ. Атаки по нему с преимуществом.' },
  { id: 'cegado', icono: '🙈', es: 'Cegado', ru: 'Ослеплённый', efEs: 'No ves: fallas las pruebas que requieran la vista. Ataques contra ti con ventaja y tus ataques con desventaja.', efRu: 'Ничего не видит, проваливает проверки зрения. Атаки по нему с преимуществом, его атаки с помехой.' },
  { id: 'derribado', icono: '🔻', es: 'Derribado', ru: 'Сбит с ног', efEs: 'Puedes arrastrarte o gastar la mitad del movimiento para levantarte (no si tu velocidad es 0). Desventaja en tus ataques; cuerpo a cuerpo contra ti con ventaja, a distancia con desventaja.', efRu: 'Можно ползти или потратить половину перемещения, чтобы встать (нельзя при скорости 0). Помеха на свои атаки; ближние атаки по тебе с преимуществом, дальние с помехой.' },
  { id: 'deslumbrado', icono: '😵', es: 'Deslumbrado', ru: 'Ослеплённый светом', efEs: 'Desventaja en pruebas que requieran la vista. −2 a las tiradas de ataque y a la CA.', efRu: 'Помеха на проверки, требующие зрения. −2 к броскам атаки и к КД.' },
  { id: 'ensordecido', icono: '🙉', es: 'Ensordecido', ru: 'Оглохший', efEs: 'No oyes: fallas las pruebas que requieran el oído.', efRu: 'Ничего не слышит, проваливает проверки слуха.' },
  { id: 'envenenado', icono: '🤢', es: 'Envenenado', ru: 'Отравленный', efEs: 'Salvo que el efecto diga otra cosa: desventaja en tiradas de ataque y pruebas de característica.', efRu: 'Если эффект не говорит иное: помеха на броски атаки и проверки характеристик.' },
  { id: 'hechizado', icono: '💞', es: 'Hechizado', ru: 'Очарованный', efEs: 'No puedes atacar ni elegir como objetivo de efectos dañinos o mágicos a quien te hechizó. Tiene ventaja en pruebas sociales contigo.', efRu: 'Нельзя атаковать очаровавшего или выбирать его целью вредных и магических эффектов. Он получает преимущество на социальные проверки с тобой.' },
  { id: 'incapacitado', icono: '⛔', es: 'Incapacitado', ru: 'Недееспособный', efEs: 'Sin acciones, acciones adicionales ni reacciones. Velocidad 0. Pierdes la concentración. No puedes hablar. Desventaja en iniciativa.', efRu: 'Нет действий, бонусных действий и реакций. Скорость 0. Теряет концентрацию. Не может говорить. Помеха на инициативу.' },
  { id: 'inconsciente', icono: '💤', es: 'Inconsciente', ru: 'Без сознания', efEs: 'Derribado e incapacitado, sueltas lo que llevas. Ataques contra ti con ventaja; los cuerpo a cuerpo que aciertan son críticos. Fallas las TS de FUE y DES. No eres consciente del entorno.', efRu: 'Сбит с ног и недееспособен, роняет всё из рук. Атаки по нему с преимуществом, попадания вблизи критические. Проваливает спасброски СИЛ и ЛОВ. Не осознаёт окружение.' },
  { id: 'invisible', icono: '👻', es: 'Invisible', ru: 'Невидимый', efEs: 'Ventaja en iniciativa y en ataques contra quien no te vea. No te afectan efectos que requieran verte. Quien sepa dónde estás te ataca con desventaja.', efRu: 'Преимущество на инициативу и атаки по тем, кто тебя не видит. Эффекты, которым нужно тебя видеть, не действуют. Кто знает, где ты, атакует с помехой.' },
  { id: 'maltrecho', icono: '🤕', es: 'Maltrecho', ru: 'Израненный', efEs: 'Tiene menos del 50% de sus PG máximos.', efRu: 'Меньше 50% от максимума хитов.' },
  { id: 'moribundo', icono: '💀', es: 'Moribundo', ru: 'При смерти', efEs: 'Inconsciente. TS contra la muerte al inicio de cada turno: 3 éxitos te estabilizas, 3 fallos mueres. Un 20 te deja con 1 PG; un 1 cuenta como dos fallos.', efRu: 'Без сознания. Спасбросок от смерти в начале каждого хода: 3 успеха — стабилизация, 3 провала — смерть. 20 — сразу 1 хит; 1 — два провала.' },
  { id: 'paralizado', icono: '⚡', es: 'Paralizado', ru: 'Парализованный', efEs: 'Incapacitado. Fallas las TS de Fuerza y Destreza. Ataques contra ti con ventaja; los que aciertan son críticos.', efRu: 'Недееспособен. Проваливает спасброски СИЛ и ЛОВ. Атаки по нему с преимуществом, все попадания критические.' },
  { id: 'petrificado', icono: '🗿', es: 'Petrificado', ru: 'Окаменевший', efEs: 'Convertido en piedra (peso ×10), incapacitado, no envejeces. Ataques contra ti con ventaja. Fallas TS de FUE y DES. Resistencia a todo el daño, inmune a envenenado.', efRu: 'Превращён в камень (вес ×10), недееспособен, не стареет. Атаки по нему с преимуществом. Проваливает спасброски СИЛ и ЛОВ. Сопротивление всему урону, иммунитет к отравлению.' },
  { id: 'sangrando', icono: '🩸', dano: '1d4', es: 'Sangrando', ru: 'Кровотечение', efEs: '1d4 PG de daño al inicio de cada turno (o lo que diga el efecto). Termina con curación mágica o con Medicina CD 17 tuya o de un aliado a 5 pies (con útiles de sanador, sin tirada).', efRu: '1к4 урона в начале каждого хода (или сколько сказано в эффекте). Прекращается от магического лечения или проверки Медицины Сл 17 (своей или союзника в 5 фт; с набором целителя — без броска).' },
  { id: 'ralentizado', icono: '🐌', es: 'Ralentizado', ru: 'Замедленный', efEs: 'Todas tus velocidades bajan: resta X pies o a la mitad. Si hay varias reducciones, solo cuenta la mayor.', efRu: 'Все скорости снижаются: минус X футов или вдвое. Если снижений несколько, действует только самое большое.' },
  { id: 'muerto', icono: '⚰️', es: 'Muerto', ru: 'Мёртв', efEs: 'Sus PG han llegado a 0. Si se cura, el estado se quita solo.', efRu: 'Хиты упали до 0. Если его вылечить, статус снимется сам.' },
  { id: 'concentrado', icono: '🎯', es: 'Concentrado', ru: 'Концентрация', efEs: 'Mantiene un conjuro de concentración. Al recibir daño, salvación de CON (CD 10 o la mitad del daño).', efRu: 'Поддерживает заклинание с концентрацией. При уроне — спасбросок ТЕЛ (Сл 10 или половина урона).' },
  { id: 'bebida', icono: '🍺', es: 'Bebida', ru: 'Выпивка', efEs: 'Estado de bebida: lo pone el DM. Las bebidas se acumulan; cada una dura 1 hora y suma su Grado al contador de alcohol. Desde 3, TS de CON para Ebrio; desde 6, para Inconsciente.', efRu: 'Состояние выпивки: ставит мастер. Напитки складываются; каждый действует 1 час и добавляет свою крепость к счётчику алкоголя.' },
  { id: 'deshidratado', icono: '🏜️', es: 'Deshidratado', ru: 'Обезвожен', efEs: 'Lo pone el DM con su contador: +1 por cada día sin beber lo que necesita (20 dosis; 40 con calor extremo), −2 por cada día que sí. Máximo 1 + mod. de CON. Al máximo, cada descanso largo da 1 nivel de Agotamiento (se quitan al bajar del máximo). A 0 se quita.', efRu: 'Ставит мастер со счётчиком: +1 за день без воды, −2 за день с водой. Макс. 1 + мод. ТЕЛ. На максимуме каждый продолжительный отдых даёт 1 уровень истощения.' },
  { id: 'comida', icono: '🍖', es: 'Comida', ru: 'Питание', efEs: 'Estado de comida: lo pone el DM según lo que haya comido (de Desnutrido a Alimentado +++). Solo cuenta la mejor opción. Sus efectos se aplican al terminar un descanso largo.', efRu: 'Состояние питания: ставит мастер по тому, что съедено (от «Истощён голодом» до «Сыт +++»). Считается лучший вариант. Эффекты — после продолжительного отдыха.' },
];
export const nombreEstado = (id: string) => { const e = ESTADOS.find((x) => x.id === id); return e ? (idioma() === 'ru' ? e.ru : e.es) : id; };
export const iconoEstado = (id: string) => ESTADOS.find((x) => x.id === id)?.icono ?? '•';

/** Detalles de cada estado activo: duración (modo + valor), causante, TS repetida, daño propio… */
export type { DetalleEstado };
export type DetallesEstados = Record<string, DetalleEstado>;
type SetEstados = (e: string[], agot: number, det: DetallesEstados) => void;

const danoBase = (id: string) => ESTADOS.find((x) => x.id === id)?.dano;
/** Fórmula de daño que hace el estado ahora (la personalizada si la hay). */
export const danoEstado = (id: string, det?: DetallesEstados) => det?.[id]?.dano || danoBase(id);
/** Modo de duración (los datos antiguos con `dur` y sin modo cuentan en asaltos). */
export const modoDe = (d?: DetalleEstado): ModoDuracion => d?.modo ?? (d?.dur ? 'asaltos' : 'inf');
const textoDur = (d?: DetalleEstado): string | null => {
  const m = modoDe(d);
  if (m === 'inf') return d?.nota || null;
  const n = d?.dur ?? 0;
  return m === 'turnos' ? L(`${n} t.`, `${n} х.`) : L(`${n} r.`, `${n} р.`);
};

export { DEPENDIENTES, dependientes, estadosEfectivos } from './estadosBase';
import { anadirBebida, BEBIDAS, contadorAlcohol, nombreBebida, NOMBRE_EFECTO_BEBIDA, quitarBebida, TEXTO_EFECTO_BEBIDA } from './estadosBase';
import { aplicarComida, cambiarContador, maxDeshidratado, maxDesnutrido, nombreComida, OPCIONES_COMIDA } from './estadosBase';
import { aplicarVeneno, dependientes, estadosEfectivos, pasarVenenos, VENENOS, velocidadesEfectivas } from './estadosBase';
import type { OpcionComida, VenenoActivo } from './types';
/** El DM quita a la fuerza un estado dependiente: se apunta en sus orígenes para que no vuelva. */
export function quitarDependiente(id: string, estados: string[], det: DetallesEstados): DetallesEstados {
  const origenes = dependientes(estados, det)[id] ?? [];
  const nd = { ...det };
  for (const o of origenes) nd[o] = { ...(nd[o] ?? {}), sinDep: [...(nd[o]?.sinDep ?? []), id] };
  return nd;
}

/** Ralentizado: pies que se restan a una velocidad (solo cuenta la reducción mayor). */
export function reduccionRalentizado(velocidad: number, det?: DetalleEstado): number {
  let max = 0;
  for (const r of det?.ralent ?? []) {
    const v = r.mitad ? velocidad - Math.floor(velocidad / 2 / 5) * 5 : (r.pies ?? 0);
    max = Math.max(max, Math.min(velocidad, v));
  }
  return max;
}

/** Resta 1 a las duraciones del modo dado y quita los que llegan a 0. `fin`: estados que terminan. Devuelve null si no cambia nada. */
function pasar(modo: ModoDuracion, estados: string[], det: DetallesEstados = {}): { estados: string[]; detalles: DetallesEstados; fin: string[] } | null {
  let cambia = false;
  const nd: DetallesEstados = {};
  const fin: string[] = [];
  let ne = estados;
  const efectivos = estadosEfectivos(estados, det);
  for (const [id, d] of Object.entries(det)) {
    if (!efectivos.includes(id)) { cambia = true; continue; }
    if (modoDe(d) === modo && d.dur && d.dur > 0) {
      cambia = true;
      if (d.dur - 1 <= 0) { ne = ne.filter((x) => x !== id); fin.push(id); continue; }
      nd[id] = { ...d, dur: d.dur - 1 };
    } else nd[id] = d;
  }
  // Venenos dentro de Envenenado: cada uno con su contador; sin ninguno, se quita Envenenado.
  const v = ne.includes('envenenado') ? pasarVenenos(modo, nd.envenenado) : null;
  if (v) {
    cambia = true; fin.push(...v.fin);
    if (v.vacio) { ne = ne.filter((x) => x !== 'envenenado'); delete nd.envenenado; fin.push('envenenado'); } else nd.envenenado = v.det;
  }
  return cambia ? { estados: ne, detalles: nd, fin } : null;
}
/** Pasa una ronda (asaltos). */
export const pasarRonda = (estados: string[], det: DetallesEstados = {}) => pasar('asaltos', estados, det);
/** Termina el turno de la criatura afectada (turnos). */
export const pasarTurno = (estados: string[], det: DetallesEstados = {}) => pasar('turnos', estados, det);
/** «Termina Asustado en Thorin». */
export const avisoFin = (id: string, quien: string) => L(`Termina ${nombreEstado(id)} en ${quien}`, `${nombreEstado(id)} заканчивается у ${quien}`);

/** Aviso para el DM al empezar o acabar un turno (Катя: los avisos pasivos solo los ve el DM). */
export interface AvisoTurno {
  estado: string; texto: string; cuando: 'inicio' | 'fin' | 'ahora';
  /** Botones: tirar daño, apagar, detener, TS repetida (supera/falla), TS contra la muerte. */
  acciones: ('dano' | 'apagar' | 'detener' | 'ts-supera' | 'ts-falla' | 'muerte-exito' | 'muerte-fallo' | 'muerte-20' | 'muerte-1')[];
  dano?: string;
}
const NOMBRE_CAR: Record<Atributo, string> = NOMBRE_ATRIBUTO;
const CEGADO_DM = (quien: string) => L(`${quien} está Cegado: los ataques contra él tienen ventaja y los suyos, desventaja.`, `${quien} ослеплён: атаки по нему с преимуществом, его атаки с помехой.`);
/** Al empezar el turno de una criatura: avisos y cambios (asfixia). */
export function inicioTurno(quien: string, estados: string[], det: DetallesEstados = {}, agotamiento = 0, modCon = 0, velocidades: Record<string, number> = {}): { avisos: AvisoTurno[]; detalles: DetallesEstados; agotamiento: number } {
  const avisos: AvisoTurno[] = [];
  let nd = det, agot = agotamiento;
  const ef = estadosEfectivos(estados, det);
  const deps = dependientes(estados, det);
  for (const id of ['ardiendo', 'sangrando'] as const) if (ef.includes(id)) {
    const f = danoEstado(id, det)!;
    avisos.push({ estado: id, cuando: 'inicio', dano: f, acciones: ['dano'],
      texto: id === 'ardiendo' ? L(`${quien} arde: ${f} de daño de fuego.`, `${quien} горит: ${f} урона огнём.`) : L(`${quien} sangra: ${f} de daño.`, `${quien} истекает кровью: ${f} урона.`) });
  }
  for (const v of ef.includes('envenenado') ? det.envenenado?.venenos ?? [] : []) if (v.dano)
    avisos.push({ estado: 'envenenado', cuando: 'inicio', dano: v.dano, acciones: ['dano'], texto: L(`${quien} sufre ${v.nombre}: ${v.dano} de daño de veneno.`, `${quien}: ${v.nombre}, ${v.dano} урона ядом.`) });
  if (ef.includes('cegado')) avisos.push({ estado: 'cegado', cuando: 'inicio', acciones: [], texto: CEGADO_DM(quien) });
  if (ef.includes('asustado')) {
    const c = det.asustado?.causa;
    avisos.push({ estado: 'asustado', cuando: 'inicio', acciones: [], texto: c
      ? L(`${quien} está Asustado: ¿ve a ${c}? Si lo ve, desventaja en pruebas y ataques. No puede acercarse a ${c}.`, `${quien} испуган: видит ли ${c}? Если да — помеха на проверки и атаки. Не может приближаться к ${c}.`)
      : L(`${quien} está Asustado: ¿ve la fuente del miedo? Si la ve, desventaja en pruebas y ataques.`, `${quien} испуган: видит ли источник страха? Если да — помеха на проверки и атаки.`) });
  }
  if (estados.includes('asfixiandose')) {
    const d = det.asfixiandose ?? {};
    // Aguanta la respiración 1 + mod. CON minutos, mínimo 5 asaltos (Катя, C); luego +1 agotamiento al inicio de cada turno.
    const aire = d.aire ?? Math.max(5, (1 + modCon) * 10);
    if (aire > 0) {
      nd = { ...nd, asfixiandose: { ...d, aire: aire - 1 } };
      avisos.push({ estado: 'asfixiandose', cuando: 'inicio', acciones: [], texto: aire - 1 > 0 ? L(`${quien} aguanta la respiración: le quedan ${aire - 1} asaltos de aire.`, `${quien} задерживает дыхание: осталось ${aire - 1} раундов.`) : L(`${quien} se queda sin aire: desde su próximo turno suma agotamiento.`, `${quien} без воздуха: со следующего хода получает истощение.`) });
    } else {
      agot = Math.min(6, agot + 1);
      nd = { ...nd, asfixiandose: { ...d, aire: 0, agot: (d.agot ?? 0) + 1 } };
      avisos.push({ estado: 'asfixiandose', cuando: 'inicio', acciones: [], texto: L(`${quien} se asfixia: +1 de agotamiento (ahora ${agot}).`, `${quien} задыхается: +1 истощение (теперь ${agot}).`) });
    }
  }
  if (ef.includes('moribundo')) {
    const d = det.moribundo ?? {};
    // Solo el aviso: el DM tira y lleva la cuenta (Катя, 18-dic).
    avisos.push({ estado: 'moribundo', cuando: 'inicio', acciones: [],
      texto: L(`${quien} está Moribundo: TS contra la muerte. 3 éxitos se estabiliza, 3 fallos muere; un 20 lo deja con 1 PG y un 1 cuenta como dos fallos.${d.exitos || d.fallos ? ` (Éxitos ${d.exitos ?? 0}/3, fallos ${d.fallos ?? 0}/3.)` : ''}`, `${quien} при смерти: спасбросок от смерти. 3 успеха — стабилизация, 3 провала — смерть; 20 — 1 хит, 1 — два провала.`) });
  }
  if (ef.includes('incapacitado')) {
    const por = deps.incapacitado;
    avisos.push({ estado: 'incapacitado', cuando: 'inicio', acciones: [], texto: L(`${quien} está Incapacitado${por ? ` (por ${por.map(nombreEstado).join(', ')})` : ''}: sin acciones, acciones adicionales ni reacciones.`, `${quien} недееспособен${por ? ` (из-за: ${por.map(nombreEstado).join(', ')})` : ''}: нет действий, бонусных действий и реакций.`) });
  }
  // Velocidad: si algún estado o el agotamiento la reducen, cada velocidad por separado (Катя, 18-dic).
  const v = velocidadesEfectivas(velocidades, estados, det, agot, L);
  if (v.cero.length) avisos.push({ estado: 'velocidad', cuando: 'inicio', acciones: [], texto: L(`La velocidad de ${quien} es 0 porque está ${v.cero.join(' y ')}.`, `Скорость ${quien} = 0: ${v.cero.join(', ')}.`) });
  else if (v.motivos.length) {
    const txt = v.lista.length ? v.lista.map((x) => `${x.nombre} ${x.base}→${x.final}`).join(', ') : L('velocidad 0', 'скорость 0');
    avisos.push({ estado: 'velocidad', cuando: 'inicio', acciones: [], texto: L(`Velocidad de ${quien}: ${txt} pies. ${v.motivos.join('; ')}.`, `Скорость ${quien}: ${txt} фт. ${v.motivos.join('; ')}.`) });
  }
  if (agot >= 6) avisos.push({ estado: 'agotamiento', cuando: 'inicio', acciones: [], texto: L(`${quien} tiene agotamiento 6: está muerto.`, `${quien}: истощение 6 — мёртв.`) });
  return { avisos, detalles: nd, agotamiento: agot };
}
/** Al acabar su turno: TS repetidas de los estados que la tienen. */
export function finTurno(quien: string, estados: string[], det: DetallesEstados = {}): AvisoTurno[] {
  const texto = (nombre: string, t: NonNullable<DetalleEstado['ts']>, causa?: string, nota?: string, veneno = false) => L(`${quien} debe repetir la TS de ${NOMBRE_CAR[t.atr]} CD ${t.cd}${t.desv ? ' con desventaja' : ''} contra ${nombre}${causa ? ` (de ${causa})` : ''}. ${nota && /TS/.test(nota) ? nota.charAt(0).toUpperCase() + nota.slice(1) + '.' : (veneno ? 'Si la supera, quítale el veneno.' : 'Si la supera, quítale el estado.')}`,
    `${quien} повторяет спасбросок ${t.atr} Сл ${t.cd}${t.desv ? ' с помехой' : ''} против «${nombre}». При успехе сними состояние.`);
  const out: AvisoTurno[] = estados.filter((id) => det[id]?.ts).map((id) => ({ estado: id, cuando: 'fin' as const, acciones: [], texto: texto(nombreEstado(id), det[id]!.ts!, det[id]!.causa, det[id]!.nota) }));
  if (estados.includes('envenenado')) for (const v of det.envenenado?.venenos ?? []) if (v.ts) out.push({ estado: 'envenenado', cuando: 'fin', acciones: [], texto: texto(v.nombre, v.ts, undefined, v.nota, true) });
  return out;
}
/** Resultado de una TS contra la muerte (Moribundo). Devuelve los estados y detalles nuevos y si recupera 1 PG. */
export function tsMuerte(r: 'exito' | 'fallo' | '20' | '1', estados: string[], det: DetallesEstados): { estados: string[]; detalles: DetallesEstados; pg1?: boolean; texto: string } {
  if (r === '20') return { estados, detalles: det, pg1: true, texto: L('¡20! Recupera 1 PG.', '20! Восстанавливает 1 хит.') };
  const d = det.moribundo ?? {};
  const exitos = (d.exitos ?? 0) + (r === 'exito' ? 1 : 0), fallos = (d.fallos ?? 0) + (r === 'fallo' ? 1 : r === '1' ? 2 : 0);
  const sin = { ...det }; delete sin.moribundo;
  if (fallos >= 3) return { estados: [...estados.filter((x) => x !== 'moribundo'), 'muerto'], detalles: sin, texto: L('3 fallos: muere.', '3 провала: умирает.') };
  // Estabilizado: sigue a 0 PG e Inconsciente, pero ya no hace TS.
  if (exitos >= 3) return { estados: [...estados.filter((x) => x !== 'moribundo' && x !== 'inconsciente'), 'inconsciente'], detalles: sin, texto: L('3 éxitos: se estabiliza (Inconsciente).', '3 успеха: стабилизирован (без сознания).') };
  return { estados, detalles: { ...det, moribundo: { ...d, exitos, fallos } }, texto: L(`Éxitos ${exitos}/3, fallos ${fallos}/3.`, `Успехи ${exitos}/3, провалы ${fallos}/3.`) };
}

/** Nombres de los combatientes, para elegir quién causó un estado (solo dentro del combate). */
export const CausantesCtx = createContext<string[]>([]);

/** Fila de chips con los estados activos (y el agotamiento). Tocar abre el editor si hay set. */
/** Al llegar a 0 PG: los enemigos quedan «Muerto» y los jugadores «Moribundo»; al curarse se quita solo. */
/** ¿Se acaba de poner el estado «Muerto»? (entonces sus PG pasan a 0). */
export const muereAhora = (antes: string[], ahora: string[]) => ahora.includes('muerto') && !antes.includes('muerto');
export function estadosPorVida(estados: string[], pg: number, enemigo: boolean, max?: number): string[] {
  const id = enemigo ? 'muerto' : 'moribundo';
  let e = pg <= 0 ? (estados.includes(id) ? estados : [...estados.filter((x) => x !== 'inconsciente' || !enemigo), id]) : estados.filter((x) => x !== id);
  // Maltrecho: solo, por debajo de la mitad de los PG máximos (Катя, C).
  if (max) e = pg > 0 && pg < max / 2 ? (e.includes('maltrecho') ? e : [...e, 'maltrecho']) : e.filter((x) => x !== 'maltrecho');
  return limpiarEstados(e);
}
/** Reglas al poner estados: Muerto quita todos los demás; Incapacitado quita Concentrado. */
export function limpiarEstados(e: string[], det: DetallesEstados = {}): string[] {
  if (e.includes('muerto')) return ['muerto'];
  if (e.includes('envenenado') && e.includes('petrificado')) e = e.filter((x) => x !== 'envenenado');
  if (e.includes('concentrado') && estadosEfectivos(e, det).includes('incapacitado')) return e.filter((x) => x !== 'concentrado');
  return e;
}
/** Avisos al DM cuando cambia la vida o los estados de alguien (Concentrado al recibir daño, Inconsciente suelta lo que lleva). */
export function avisosCambio(quien: string, antes: { estados: string[]; det: DetallesEstados; vida: number }, despues: { estados: string[]; det: DetallesEstados; vida: number }): AvisoTurno[] {
  const out: AvisoTurno[] = [];
  const efA = estadosEfectivos(antes.estados, antes.det), efD = estadosEfectivos(despues.estados, despues.det);
  const dano = antes.vida - despues.vida;
  if (dano > 0 && efA.includes('concentrado') && efD.includes('concentrado'))
    out.push({ estado: 'concentrado', cuando: 'ahora', acciones: [], texto: L(`${quien} recibe ${dano} de daño estando Concentrado: TS de Constitución CD ${Math.max(10, Math.floor(dano / 2))}. Si falla, pierde la concentración.`, `${quien} получает ${dano} урона при концентрации: спасбросок ТЕЛ Сл ${Math.max(10, Math.floor(dano / 2))}. При провале концентрация теряется.`) });
  if (efA.includes('concentrado') && !efD.includes('concentrado') && efD.includes('incapacitado'))
    out.push({ estado: 'concentrado', cuando: 'ahora', acciones: [], texto: L(`${quien} queda Incapacitado: pierde la concentración.`, `${quien} недееспособен: концентрация потеряна.`) });
  if (!efA.includes('inconsciente') && efD.includes('inconsciente'))
    out.push({ estado: 'inconsciente', cuando: 'ahora', acciones: [], texto: L(`${quien} queda Inconsciente: suelta lo que lleva en las manos (déjalo en el Suelo).`, `${quien} без сознания: роняет всё из рук (положи на Землю).`) });
  if (!efA.includes('cegado') && efD.includes('cegado')) out.push({ estado: 'cegado', cuando: 'ahora', acciones: [], texto: CEGADO_DM(quien) });
  if (!efA.includes('deslumbrado') && efD.includes('deslumbrado')) out.push({ estado: 'deslumbrado', cuando: 'ahora', acciones: [], texto: L(`${quien} queda Deslumbrado: −2 a su CA (ya restado) y a sus ataques.`, `${quien} ослеплён светом: −2 к КД (учтено) и к атакам.`) });
  if (!efA.includes('petrificado') && efD.includes('petrificado'))
    out.push({ estado: 'petrificado', cuando: 'ahora', acciones: [], texto: L(`${quien} queda Petrificado: resistencia a todo el daño e inmune a Envenenado.`, `${quien} окаменел: сопротивление всему урону, иммунитет к отравлению.`) });
  return out;
}

const ATRS: Atributo[] = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
const textoRalent = (d?: DetalleEstado) => (d?.ralent ?? []).map((r) => (r.mitad ? '½' : `−${r.pies ?? 0}`)).join(' / ');

export function ChipsEstados({ estados, agotamiento, detalles = {}, set, vacio, quien, modCon, temp }: { estados: string[]; agotamiento: number; detalles?: DetallesEstados; set?: SetEstados; vacio?: boolean; quien?: string; /** Para el máximo de Desnutrido (3 + mod. CON). */ modCon?: number; /** PG temporales (Vigorizado de la bebida). */ temp?: { valor: number; set: (n: number) => void } }) {
  const [abierto, setAbierto] = useState(false);
  const deps = dependientes(estados, detalles);
  const hay = estados.length > 0 || agotamiento > 0;
  if (!hay && !set && !vacio) return null;
  return (
    <>
      <div className={`chips-estados ${set ? 'editable' : ''}`} onClick={set ? () => setAbierto(true) : undefined} role={set ? 'button' : undefined}>
        {estados.map((e) => {
          const d = detalles[e];
          const dano = danoEstado(e, detalles); const dur = textoDur(d);
          const extra = [e === 'ralentizado' ? textoRalent(d) : '', e === 'envenenado' ? (d?.venenos ?? []).map((v) => v.nombre).join(', ') : '', d?.causa ? L(`por ${d.causa}`, `от ${d.causa}`) : '', d?.ts ? `TS ${d.ts.atr} ${d.ts.cd}` : '', d?.aire !== undefined ? L(`aire ${d.aire}`, `воздух ${d.aire}`) : '', e === 'moribundo' && (d?.exitos || d?.fallos) ? `✓${d.exitos ?? 0} ✗${d.fallos ?? 0}` : '', '', e === 'bebida' ? [d?.ebrio ? L('Ebrio', 'Пьян') : '', d?.incBebida ? L('Inconsciente', 'Без сознания') : ''].filter(Boolean).join(' · ') : ''].filter(Boolean).join(' · ');
          const nom = e === 'comida' ? nombreComida(d) + (d?.comida === 'nada' ? ` (${d.contador ?? 1}/${maxDesnutrido(modCon)})` : '') : e === 'deshidratado' ? `${nombreEstado(e)} (${d?.contador ?? 1}/${maxDeshidratado(modCon)})` : e === 'bebida' ? nombreBebida(d) : nombreEstado(e);
          return <span key={e} className={`chip-estado e-${e}`} title={[nom, d?.causa && L(`por ${d.causa}`, `от ${d.causa}`)].filter(Boolean).join(' ')}>{iconoEstado(e)} {nom}{dano ? ` ${dano}` : ''}{extra && <small className="dur">{extra}</small>}{dur ? <small className="dur">⏳{dur}</small> : null}</span>;
        })}
        {Object.entries(deps).map(([e, origenes]) => (
          <span key={e} className={`chip-estado e-${e} dependiente`} title={L('Lo pone otro estado', 'Его даёт другое состояние')}>{iconoEstado(e)} {nombreEstado(e)} <small className="dur">({L('por', 'из-за')} {origenes.map(nombreEstado).join(', ')})</small></span>
        ))}
        {agotamiento > 0 && <span className={`chip-estado e-agotamiento${agotamiento >= 6 ? ' muerto' : ''}`}>😩 {L('Agotamiento', 'Истощение')} {agotamiento}{agotamiento >= 6 ? L(' · ¡Muerto!', ' · мёртв!') : ''}</span>}
        {set && <span className="chip-estado vacio">＋ {L('Estado', 'Состояние')}</span>}
        {hay && set && <button type="button" className="chip-quitar-todos" title={L('Quitar todos los estados', 'Убрать все состояния')} onClick={(ev) => { ev.stopPropagation(); if (confirm(L('¿Quitar todos los estados?', 'Убрать все состояния?'))) set([], 0, {}); }}>✕ {L('Todos', 'Все')}</button>}
      </div>
      {abierto && set && <ModalEstados estados={estados} agotamiento={agotamiento} detalles={detalles} quien={quien} modCon={modCon} temp={temp} onClose={() => setAbierto(false)} set={set} />}
    </>
  );
}

/** Duración: Infinito, Turnos (de la criatura afectada), Asaltos (rondas) o Minutos (se pasan a asaltos o a Infinito con nota). */
function EditorDuracion({ d, cambiar }: { d: Pick<DetalleEstado, 'modo' | 'dur' | 'nota'>; cambiar: (c: Partial<DetalleEstado>) => void }) {
  const modo = modoDe(d);
  const [min, setMin] = useState('');
  const ponerMinutos = (n: number) => {
    if (!(n > 0)) return;
    // 1 minuto = 10 asaltos; hasta 2 minutos se pasa a asaltos; más, Infinito con la duración real de nota (Катя, A1).
    if (n <= 2) cambiar({ modo: 'asaltos', dur: n * 10, nota: undefined });
    else cambiar({ modo: 'inf', dur: undefined, nota: L(`${n} minutos`, `${n} мин.`) });
    setMin('');
  };
  return (
    <div className="ed-estado-fila">
      <span className="etq-dur">⏳ {L('Duración', 'Длительность')}</span>
      <span className="segmentado">
        <button type="button" className={modo === 'inf' ? 'sel' : ''} onClick={() => cambiar({ modo: 'inf', dur: undefined })}>∞</button>
        <button type="button" className={modo === 'turnos' ? 'sel' : ''} onClick={() => cambiar({ modo: 'turnos', dur: d.dur || 1, nota: undefined })}>{L('Turnos', 'Ходы')}</button>
        <button type="button" className={modo === 'asaltos' ? 'sel' : ''} onClick={() => cambiar({ modo: 'asaltos', dur: d.dur || 1, nota: undefined })}>{L('Asaltos', 'Раунды')}</button>
      </span>
      {modo !== 'inf' && (
        <span className="contador pequeno">
          <button type="button" onClick={() => cambiar({ dur: Math.max(1, (d.dur ?? 1) - 1) })}>−</button>
          <span>{d.dur ?? 1}</span>
          <button type="button" onClick={() => cambiar({ dur: (d.dur ?? 0) + 1 })}>+</button>
        </span>
      )}
      <span className="ed-minutos">
        <input className="campo mini" inputMode="numeric" placeholder={L('min', 'мин')} value={min} onChange={(ev) => setMin(ev.target.value.replace(/\D/g, ''))} onKeyDown={(ev) => { if (ev.key === 'Enter') ponerMinutos(Number(min)); }} />
        <button type="button" className="btn pequeno" disabled={!min} onClick={() => ponerMinutos(Number(min))}>{L('Minutos', 'Минуты')}</button>
      </span>
      {modo === 'inf' && <input className="campo nota-dur" placeholder={L('Duración real (nota): 1 hora…', 'Реальная длительность: 1 час…')} value={d.nota ?? ''} onChange={(ev) => cambiar({ nota: ev.target.value || undefined })} />}
    </div>
  );
}

/** Estados con su propio panel: sin duración, causante ni TS repetida. */
const SIN_EXTRAS = ['comida', 'bebida', 'deshidratado'];

function ModalEstados({ estados, agotamiento, detalles, set: set0, onClose, quien, modCon = 0, temp }: { estados: string[]; agotamiento: number; detalles: DetallesEstados; set: SetEstados; onClose: () => void; quien?: string; modCon?: number; temp?: { valor: number; set: (n: number) => void } }) {
  // Agotamiento 6 = Muerto (que quita los demás estados; quien llama pone los PG a 0).
  const set: SetEstados = (e, a, d) => {
    if (a >= 6) return set0(['muerto'], a, {});
    // Petrificado: inmune a Envenenado (Катя, 18-dic).
    if (e.includes('envenenado') && !estados.includes('envenenado') && estadosEfectivos(e, d).includes('petrificado')) { alert(L('Está Petrificado: es inmune a Envenenado y a los venenos.', 'Окаменел: иммунитет к отравлению и ядам.')); return; }
    set0(limpiarEstados(e, d), a, d);
  };
  const [buscar, setBuscar] = useState('');
  const [avisosBebida, setAvisosBebida] = useState<string[]>([]);
  const ru = idioma() === 'ru';
  const dados = useContext(DiceCtx);
  const causantes = useContext(CausantesCtx).filter((n) => n !== quien);
  const deps = dependientes(estados, detalles);
  const cambiar = (id: string) => {
    if (estados.includes(id)) { const d = { ...detalles }; const menos = d[id]?.agot ?? 0; delete d[id]; set(estados.filter((x) => x !== id), Math.max(0, agotamiento - menos), d); }
    else if (deps[id]) {
      if (confirm(L(`${nombreEstado(id)} lo pone ${deps[id].map(nombreEstado).join(', ')}. ¿Quitarlo igualmente?`, `${nombreEstado(id)} даёт ${deps[id].map(nombreEstado).join(', ')}. Всё равно убрать?`))) set(estados, agotamiento, quitarDependiente(id, estados, detalles));
    }
    else set([...estados, id], agotamiento, { ...detalles, [id]: { modo: 'inf', ...(id === 'ralentizado' ? { ralent: [{ pies: 10 }] } : {}), ...(id === 'deshidratado' ? { contador: 1 } : {}) } });
  };
  const detalle = (id: string, cambio: Partial<DetalleEstado>) => {
    const d: DetalleEstado = { ...(detalles[id] ?? {}), ...cambio };
    for (const k of Object.keys(d) as (keyof DetalleEstado)[]) if (d[k] === undefined) delete d[k];
    if (modoDe(d) === 'inf') delete d.dur;
    set(estados, agotamiento, { ...detalles, [id]: d });
  };
  return (
    <Modal titulo={L('Estados', 'Состояния')} onClose={onClose}
      pie={<>{(estados.length > 0 || agotamiento > 0) && <button type="button" className="btn peligro" onClick={() => set([], 0, {})}>{L('Quitar todos', 'Убрать все')}</button>}<button type="button" className="btn primario" onClick={onClose}>{L('Listo', 'Готово')}</button></>}>
      <input className="campo buscar-estados" type="search" placeholder={L('🔍 Buscar estado…', '🔍 Найти состояние…')} value={buscar} onChange={(ev) => setBuscar(ev.target.value)} />
      <ul className="lista-estados">
        {ESTADOS.filter((e) => !buscar.trim() || sinAcentos(`${e.es} ${e.ru}`).includes(sinAcentos(buscar.trim()))).map((e) => {
          const activo = estados.includes(e.id);
          const porOtro = !activo && deps[e.id];
          const det = detalles[e.id] ?? {};
          const propio = det.dano !== undefined;
          const formula = danoEstado(e.id, detalles) ?? '';
          return (
            <li key={e.id} className={activo ? 'activo' : porOtro ? 'activo dependiente' : ''}>
              <button type="button" onClick={() => cambiar(e.id)}>
                <span className="icono-estado">{e.icono}</span>
                <span><strong>{activo && e.id === 'comida' ? nombreComida(det) : activo && e.id === 'bebida' ? nombreBebida(det) : ru ? e.ru : e.es}{porOtro && <em className="por-otro"> ({L('por', 'из-за')} {porOtro.map(nombreEstado).join(', ')})</em>}</strong><small>{ru ? e.efRu : e.efEs}</small></span>
                <span className="marca">{activo ? '✓' : porOtro ? '🔒' : ''}</span>
              </button>
              {activo && (
                <div className="extra-estado">
                  {!SIN_EXTRAS.includes(e.id) && <EditorDuracion d={det} cambiar={(c) => detalle(e.id, c)} />}
                  {causantes.length > 0 && !SIN_EXTRAS.includes(e.id) && (
                    <div className="ed-estado-fila">
                      <span className="etq-dur">👤 {L('Causante', 'Источник')}</span>
                      <select className="campo" value={det.causa ?? ''} onChange={(ev) => detalle(e.id, { causa: ev.target.value || undefined })}>
                        <option value="">{L('Ninguno', 'Нет')}</option>
                        {[...new Set([...causantes, ...(det.causa ? [det.causa] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  )}
                  {!SIN_EXTRAS.includes(e.id) && <div className="ed-estado-fila">
                    <label className="check-linea"><input type="checkbox" checked={!!det.ts} onChange={(ev) => detalle(e.id, { ts: ev.target.checked ? { atr: 'SAB', cd: 13 } : undefined })} /> 🎲 {L('Repite TS al final de sus turnos', 'Повторяет спасбросок в конце своих ходов')}</label>
                    {det.ts && <>
                      <select className="campo" value={det.ts.atr} onChange={(ev) => detalle(e.id, { ts: { ...det.ts!, atr: ev.target.value as Atributo } })}>
                        {ATRS.map((a) => <option key={a} value={a}>{NOMBRE_ATRIBUTO[a]}</option>)}
                      </select>
                      <span className="etq-dur">CD</span>
                      <input className="campo mini" inputMode="numeric" value={det.ts.cd} onChange={(ev) => detalle(e.id, { ts: { ...det.ts!, cd: Number(ev.target.value.replace(/\D/g, '')) || 0 } })} />
                      <label className="check-linea"><input type="checkbox" checked={!!det.ts.desv} onChange={(ev) => detalle(e.id, { ts: { ...det.ts!, desv: ev.target.checked || undefined } })} /> {L('con desventaja', 'с помехой')}</label>
                    </>}
                  </div>}
                  {e.id === 'bebida' && (() => {
                    const ponerBebida = (nd: DetalleEstado | null, pgFin = 0) => {
                      const d = { ...detalles };
                      if (nd) d.bebida = nd; else delete d.bebida;
                      set(nd ? estados : estados.filter((x) => x !== 'bebida'), agotamiento, d);
                      // Vigorizado: al acabar se pierden los PG temporales que queden de esa bebida.
                      if (pgFin && temp && temp.valor > 0 && temp.valor <= pgFin) temp.set(0);
                    };
                    const c = contadorAlcohol(det);
                    return (
                      <div className="bebida-estado">
                        <div className="ed-estado-fila">
                          <span className="etq-dur">🍺 {L('Bebe', 'Пьёт')}</span>
                          <select className="campo" value="" onChange={(ev) => {
                            const b = BEBIDAS.find((x) => x.nombre === ev.target.value); if (!b) return;
                            const pg = b.pg ? (dados?.tirar(`${quien ? quien + ': ' : ''}${b.nombre} (${L('PG temporales', 'временные ПЗ')})`, b.pg)?.total ?? 0) : 0;
                            const r = anadirBebida(det, b.nombre, pg || undefined);
                            ponerBebida(r.det);
                            if (pg && temp) temp.set(Math.max(temp.valor, pg));
                            setAvisosBebida(r.avisos);
                          }}>
                            <option value="">{L('＋ Añadir bebida…', '＋ Добавить напиток…')}</option>
                            {BEBIDAS.map((b) => <option key={b.nombre} value={b.nombre}>{b.nombre} · {L('Grado', 'Крепость')} {b.grado}{b.efectos.length ? ` · ${b.efectos.map((x) => NOMBRE_EFECTO_BEBIDA[x]).join(', ')}` : ''}</option>)}
                          </select>
                        </div>
                        {avisosBebida.map((a) => <p key={a} className="aviso-suave">🎲 {a}</p>)}
                        <div className="ed-estado-fila">
                          <strong>{L(`Contador de alcohol: ${c}`, `Счётчик алкоголя: ${c}`)}</strong>
                        </div>
                        {(det.bebidas ?? []).map((b) => (
                          <div key={b.id} className="ed-estado-fila bebida-activa">
                            <span>{b.nombre} · {L('Grado', 'Крепость')} {b.grado}{b.pg ? ` · +${b.pg} PG temp.` : ''}</span>
                            {b.efectos.map((x) => <span key={x} className="chip-efecto" title={TEXTO_EFECTO_BEBIDA[x]}>{NOMBRE_EFECTO_BEBIDA[x]} <small>· {x === 'protegido' ? L('24 horas', '24 часа') : L('1 hora', '1 час')}</small> <button type="button" title={L('Quitar este efecto', 'Убрать эффект')} onClick={() => ponerBebida(quitarBebida(det, b.id, x), x === 'vigorizado' ? b.pg : 0)}>✕</button></span>)}
                            <button type="button" className="btn pequeno" title={L('Quitar esta bebida', 'Убрать напиток')} onClick={() => ponerBebida(quitarBebida(det, b.id), b.pg)}>✕</button>
                          </div>
                        ))}
                        <div className="ed-estado-fila">
                          <label className="check-linea"><input type="checkbox" disabled={c < 3 && !det.ebrio} checked={!!det.ebrio} onChange={(ev) => ponerBebida({ ...det, ebrio: ev.target.checked || undefined })} /> 🥴 {L('Ebrio (falló la TS): Envenenado por Alcohol', 'Пьян (провал спасброска): отравлен алкоголем')}</label>
                          <label className="check-linea"><input type="checkbox" disabled={c < 6 && !det.incBebida} checked={!!det.incBebida} onChange={(ev) => ponerBebida({ ...det, incBebida: ev.target.checked || undefined })} /> 💤 {L('Inconsciente por la bebida', 'Без сознания от выпивки')}</label>
                        </div>
                        <small className="nota">{L('Cada bebida dura 1 hora: cuando pase, quítala con su ✕ (su Grado se resta del contador). Ebrio se quita bajo 3 e Inconsciente bajo 6; hasta entonces no se le puede despertar.', 'Каждый напиток действует 1 час: потом убери его ✕. «Пьян» снимается ниже 3, «без сознания» — ниже 6.')}</small>
                      </div>
                    );
                  })()}
                  {e.id === 'deshidratado' && (() => {
                    const max = maxDeshidratado(modCon);
                    const poner = (n: number) => {
                      const r = cambiarContador(det, n, max);
                      const d = { ...detalles };
                      if (r.det) d.deshidratado = r.det; else delete d.deshidratado;
                      set(r.det ? estados : estados.filter((x) => x !== 'deshidratado'), Math.max(0, agotamiento - r.agotMenos), d);
                    };
                    return (
                      <div className="comida-estado">
                        <div className="ed-estado-fila">
                          <span className="etq-dur">{L('Contador', 'Счётчик')}</span>
                          <span className="contador">
                            <button type="button" onClick={() => poner((det.contador ?? 1) - 1)}>−</button>
                            <span>{det.contador ?? 1}/{max}</span>
                            <button type="button" onClick={() => poner((det.contador ?? 1) + 1)}>+</button>
                          </span>
                        </div>
                        <div className="ed-estado-fila">
                          <button type="button" className="btn pequeno" onClick={() => poner((det.contador ?? 1) + 1)}>{L('+1 · un día sin beber', '+1 · день без воды')}</button>
                          <button type="button" className="btn pequeno" onClick={() => poner((det.contador ?? 1) - 2)}>{L('−2 · un día bien hidratado', '−2 · день с водой')}</button>
                        </div>
                        <small className="nota">{L(`Máximo ${max} (1 + mod. de CON). A 0 se quita. Si termina un descanso largo al máximo, gana 1 nivel de Agotamiento (se quitan en cuanto el contador baja del máximo).`, `Макс. ${max}. На максимуме каждый продолжительный отдых даёт 1 уровень истощения.`)}{det.agot ? L(` Agotamiento por Deshidratado: ${det.agot}.`, ` Истощение от обезвоживания: ${det.agot}.`) : ''}</small>
                      </div>
                    );
                  })()}
                  {e.id === 'comida' && (() => {
                    const ponerComida = (r: { det: DetalleEstado | null; agotMenos: number }) => {
                      const d = { ...detalles };
                      if (r.det) d.comida = r.det; else delete d.comida;
                      set(r.det ? estados : estados.filter((x) => x !== 'comida'), Math.max(0, agotamiento - r.agotMenos), d);
                    };
                    const max = maxDesnutrido(modCon);
                    return (
                      <div className="comida-estado">
                        <div className="ed-estado-fila">
                          <span className="etq-dur">🍽️ {L('Ha comido', 'Съел')}</span>
                          <select className="campo" value="" onChange={(ev) => { if (ev.target.value) ponerComida(aplicarComida(det, ev.target.value as OpcionComida, modCon)); }}>
                            <option value="">{det.comida ? L('Cambiar…', 'Изменить…') : L('Elige…', 'Выбери…')}</option>
                            {OPCIONES_COMIDA.map((o) => <option key={o.id} value={o.id}>{o.es} → {o.estado}</option>)}
                          </select>
                        </div>
                        {det.comida === 'nada' ? <>
                          <div className="ed-estado-fila">
                            <span className="etq-dur">{L('Contador', 'Счётчик')}</span>
                            <span className="contador">
                              <button type="button" onClick={() => ponerComida(cambiarContador(det, (det.contador ?? 1) - 1, max))}>−</button>
                              <span>{det.contador ?? 1}/{max}</span>
                              <button type="button" onClick={() => ponerComida(cambiarContador(det, (det.contador ?? 1) + 1, max))}>+</button>
                            </span>
                          </div>
                          <small className="nota">{L(`+1 por cada día sin comer; comer lo baja (no da los efectos de Alimentado). Máximo ${max} (3 + mod. de CON). A 0 se quita. Si termina un descanso largo al máximo, gana 1 nivel de Agotamiento (se quitan en cuanto el contador baja del máximo).`, `+1 за каждый день без еды; еда снижает. Макс. ${max}. На максимуме каждый продолжительный отдых даёт 1 уровень истощения.`)}{det.agot ? L(` Agotamiento por Desnutrido: ${det.agot}.`, ` Истощение от голода: ${det.agot}.`) : ''}</small>
                        </> : det.comida ? <small className="nota">{(() => { const o = OPCIONES_COMIDA.find((x) => x.id === det.comida)!; return [o.dg ? L(`${o.dg > 0 ? '+' : ''}${o.dg} dado${Math.abs(o.dg) > 1 ? 's' : ''} de golpe en el siguiente descanso largo`, `${o.dg > 0 ? '+' : ''}${o.dg} к. хитов при отдыхе`) : L('Sin efecto', 'Без эффекта'), o.ventaja ? L('ventaja en la siguiente TS contra el Agotamiento hasta entonces', 'преимущество на спасбросок против истощения') : ''].filter(Boolean).join('; ') + L('. Se quita al terminar el descanso largo.', '. Снимается после продолжительного отдыха.'); })()}</small>
                          : <small className="nota">{L('Elige lo que ha comido.', 'Выбери, что съедено.')}</small>}
                      </div>
                    );
                  })()}
                  {e.id === 'envenenado' && (
                    <div className="venenos-activos">
                      <div className="ed-estado-fila">
                        <span className="etq-dur">🧪 {L('Envenenado por', 'Отравлен')}</span>
                        <select className="campo" value="" onChange={(ev) => { const r = aplicarVeneno(ev.target.value, estados, detalles); set(r.estados, agotamiento, r.det); }}>
                          <option value="">{(det.venenos ?? []).length ? L('＋ Añadir otro veneno…', '＋ Ещё яд…') : L('Genérico (elige un veneno…)', 'Обычный (выбери яд…)')}</option>
                          {VENENOS.map((v) => <option key={v.nombre} value={v.nombre}>{v.nombre}{v.estados?.length ? ` (${v.estados.map(nombreEstado).join(', ')})` : ''}</option>)}
                        </select>
                      </div>
                      {(det.venenos ?? []).map((v, i) => {
                        const cambiarV = (c: Partial<VenenoActivo> | null) => detalle(e.id, { venenos: (det.venenos ?? []).flatMap((x, j) => (j !== i ? [x] : c ? [{ ...x, ...c, ...(c.modo === 'inf' ? { dur: undefined } : {}) }] : [])) });
                        return (
                          <div key={v.nombre} className="veneno-activo">
                            <div className="ed-estado-fila"><strong>{v.nombre}</strong>{v.deps?.length ? <small> → {v.deps.map(nombreEstado).join(', ')}</small> : null}{v.dano ? <small> · {v.dano} {L('por turno', 'за ход')}</small> : null}{v.ts ? <small> · TS {v.ts.atr} {v.ts.cd}{v.ts.desv ? L(' con desventaja', ' с помехой') : ''}</small> : null}
                              <button type="button" className="btn pequeno" title={L('Quitar este veneno', 'Убрать этот яд')} onClick={() => cambiarV(null)}>✕</button></div>
                            <EditorDuracion d={v} cambiar={(c) => cambiarV(c as Partial<VenenoActivo>)} />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {e.id === 'ralentizado' && (
                    <div className="ed-estado-fila ralent">
                      {(det.ralent ?? []).map((r, i) => {
                        const cambiarR = (nr: { pies?: number; mitad?: boolean } | null) => detalle(e.id, { ralent: (det.ralent ?? []).flatMap((x, j) => (j !== i ? [x] : nr ? [nr] : [])) });
                        return (
                          <span key={i} className="ralent-fila">
                            <span className="segmentado">
                              <button type="button" className={!r.mitad ? 'sel' : ''} onClick={() => cambiarR({ pies: r.pies ?? 10 })}>{L('Restar', 'Минус')}</button>
                              <button type="button" className={r.mitad ? 'sel' : ''} onClick={() => cambiarR({ mitad: true })}>{L('A la mitad', 'Вдвое')}</button>
                            </span>
                            {!r.mitad && <><input className="campo mini" inputMode="numeric" value={r.pies ?? 0} onChange={(ev) => cambiarR({ pies: Number(ev.target.value.replace(/\D/g, '')) || 0 })} /> {L('pies', 'фт')}</>}
                            <button type="button" className="btn pequeno" title={L('Quitar esta reducción', 'Убрать')} onClick={() => cambiarR(null)}>✕</button>
                          </span>
                        );
                      })}
                      <button type="button" className="btn pequeno" onClick={() => detalle(e.id, { ralent: [...(det.ralent ?? []), { pies: 10 }] })}>＋ {L('Otra reducción', 'Ещё снижение')}</button>
                      <small className="nota">{L('Solo cuenta la reducción mayor, en todas las velocidades.', 'Действует только самое большое снижение, на все скорости.')}</small>
                    </div>
                  )}
                  {e.dano && (
                    <div className="dano-estado">
                      <span className="segmentado">
                        <button type="button" className={!propio ? 'sel' : ''} onClick={() => detalle(e.id, { dano: undefined })}>{L('Normal', 'Обычный')} ({e.dano})</button>
                        <button type="button" className={propio ? 'sel' : ''} onClick={() => detalle(e.id, { dano: det.dano ?? e.dano })}>{L('Personalizado', 'Свой')}</button>
                      </span>
                      {propio && <input className="campo formula" value={det.dano} placeholder="2d6+1" onChange={(ev) => detalle(e.id, { dano: ev.target.value })} />}
                      {dados && <button type="button" className="btn pequeno" disabled={!formula} onClick={() => dados.tirar(`${quien ? quien + ': ' : ''}${ru ? e.ru : e.es}`, formula)}>🎲 {formula}</button>}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {(!buscar.trim() || sinAcentos(L('Agotamiento', 'Истощение')).includes(sinAcentos(buscar.trim()))) && <li className={agotamiento > 0 ? 'activo' : ''}>
          <div className="fila-agotamiento">
            <span className="icono-estado">😩</span>
            <span><strong>{L('Agotamiento', 'Истощение')}</strong><small>{L('Agotado o cansado. Cada nivel: −2 a las tiradas de d20 y −5 pies de velocidad. A nivel 6, mueres. Un descanso largo quita 1 nivel.', 'Каждый уровень: −2 к броскам к20 и −5 фт скорости. На 6-м уровне — смерть. Продолжительный отдых снимает 1 уровень.')}</small></span>
            <span className="contador">
              <button type="button" onClick={() => set(estados, Math.max(0, agotamiento - 1), detalles)}>−</button>
              <span>{agotamiento}</span>
              <button type="button" onClick={() => set(estados, Math.min(6, agotamiento + 1), detalles)}>+</button>
            </span>
          </div>
        </li>}
      </ul>
    </Modal>
  );
}

/** Avisos al DM que nacen fuera del panel de combate (p. ej. al quitar vida desde la hoja del jugador). El combate los escucha. */
const oyentesDM = new Set<(uid: string, a: AvisoTurno) => void>();
export const escucharAvisosDM = (f: (uid: string, a: AvisoTurno) => void) => { oyentesDM.add(f); return () => { oyentesDM.delete(f); }; };
/** Tras cambiar la vida de un personaje desde su hoja: si estaba Concentrado y ha recibido daño, avisa al DM con la CD. */
export function avisarDanoConcentrado(x: { id: string; nombre: string; estados: string[]; estadosDetalle?: DetallesEstados; pg: { actual: number; temp?: number } }, vidaAntes: number) {
  const ahora = x.pg.actual + (x.pg.temp ?? 0);
  const est = x.estados ?? [], det = x.estadosDetalle ?? {};
  for (const a of avisosCambio(x.nombre, { estados: est, det, vida: vidaAntes }, { estados: est, det, vida: ahora })) if (a.estado === 'concentrado') oyentesDM.forEach((f) => f('pj:' + x.id, a));
}
