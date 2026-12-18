// Lógica pura de estados (sin React), para usarla también desde rules.ts.
import type { DetalleEstado } from './types';
type DetallesEstados = Record<string, DetalleEstado>;

/** Estados que pone otro estado (Катя, A5). Al quitar el de origen se quitan; si además se pusieron aparte, se quedan. */
export const DEPENDIENTES: Record<string, string[]> = {
  paralizado: ['incapacitado'], aturdido: ['incapacitado'], petrificado: ['incapacitado'],
  inconsciente: ['derribado', 'incapacitado'], moribundo: ['inconsciente'],
};
/** Estados que salen solos por otros: id → estados de origen (los puestos a mano). No incluye los que ya están puestos aparte. */
export function dependientes(estados: string[], det: DetallesEstados = {}): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const origen of estados) {
    const sin = det[origen]?.sinDep ?? [];
    const pila = [...(DEPENDIENTES[origen] ?? [])];
    const vistos = new Set<string>();
    while (pila.length) {
      const d = pila.shift()!;
      if (vistos.has(d) || sin.includes(d)) continue;
      vistos.add(d);
      if (!estados.includes(d)) (out[d] ??= []).includes(origen) || out[d].push(origen);
      pila.push(...(DEPENDIENTES[d] ?? []));
    }
  }
  return out;
}
/** Todos los estados que tiene ahora (puestos + dependientes). */
export const estadosEfectivos = (estados: string[], det: DetallesEstados = {}) => [...estados, ...Object.keys(dependientes(estados, det))];

type Tipo = 'prueba' | 'salvacion' | 'habilidad' | 'ataque';
type L2 = (es: string, ru: string) => string;
/** Recordatorios de los estados al tirar (Катя: avisos activos; solo indican, nunca obligan). Los que empiezan por «Ventaja»/«Desventaja» marcan el modo sugerido. */
export function avisosEstados(L: L2, estados: string[], det: DetallesEstados, tipo: Tipo, atr: string | null, iniciativa = false, habilidad?: string): string[] {
  const ef = new Set([...estados, ...Object.keys(dependientes(estados, det))]);
  const out: string[] = [];
  const c = (id: string) => det[id]?.causa;
  const prueba = tipo === 'prueba' || tipo === 'habilidad';
  if (tipo === 'ataque') {
    if (ef.has('incapacitado')) out.push(L('Estás Incapacitado: no puedes hacer acciones (pregunta al DM).', 'Ты недееспособен: действия недоступны (спроси мастера).'));
    if (ef.has('agarrado')) out.push(L(`Desventaja: estás Agarrado${c('agarrado') ? ` por ${c('agarrado')}` : ''} (salvo si atacas a quien te agarra).`, `Помеха: ты схвачен${c('agarrado') ? ` (${c('agarrado')})` : ''} (кроме атак по тому, кто держит).`));
    if (ef.has('apresado')) out.push(L('Desventaja: estás Apresado.', 'Помеха: ты опутан.'));
    if (ef.has('cegado')) out.push(L('Desventaja: estás Cegado.', 'Помеха: ты ослеплён.'));
    if (ef.has('derribado')) out.push(L('Desventaja: estás Derribado.', 'Помеха: ты сбит с ног.'));
    if (ef.has('deslumbrado')) out.push(L('Estás Deslumbrado: −2 a la tirada de ataque.', 'Ослеплён светом: −2 к атаке.'));
    if (ef.has('invisible')) out.push(L('Ventaja: eres Invisible (contra quien no te vea).', 'Преимущество: ты невидим (против тех, кто тебя не видит).'));
  }
  if (tipo === 'ataque' || prueba) {
    if (ef.has('envenenado')) out.push(L('Desventaja: estás Envenenado.', 'Помеха: ты отравлен.'));
    if (ef.has('asustado')) out.push(L(`Desventaja si ves ${c('asustado') ? `a ${c('asustado')}` : 'la fuente del miedo'}: estás Asustado.`, `Помеха, если видишь ${c('asustado') ?? 'источник страха'}: ты испуган.`));
  }
  // Solo en las pruebas que dependen de la vista o del oído (la app no sabe más; Катя, 18-dic).
  if (prueba && !iniciativa && (habilidad === 'percepcion' || habilidad === 'investigacion')) {
    if (ef.has('cegado')) out.push(L('Cegado: fallas las pruebas que requieran la vista.', 'Ослеплён: проваливаешь проверки зрения.'));
    else if (ef.has('deslumbrado')) out.push(L('Desventaja si la prueba requiere la vista: estás Deslumbrado.', 'Помеха на проверки зрения: ты ослеплён светом.'));
    if (ef.has('ensordecido') && habilidad === 'percepcion') out.push(L('Ensordecido: fallas las pruebas que requieran el oído.', 'Оглох: проваливаешь проверки слуха.'));
  }
  if (iniciativa) {
    if (ef.has('incapacitado')) out.push(L('Desventaja: estás Incapacitado.', 'Помеха: ты недееспособен.'));
    if (ef.has('invisible')) out.push(L('Ventaja: eres Invisible.', 'Преимущество: ты невидим.'));
  }
  if (tipo === 'salvacion') {
    const falla = ['paralizado', 'aturdido', 'inconsciente', 'petrificado'].filter((id) => ef.has(id));
    const NOM: Record<string, [string, string]> = { paralizado: ['Paralizado', 'парализован'], aturdido: ['Aturdido', 'ошеломлён'], inconsciente: ['Inconsciente', 'без сознания'], petrificado: ['Petrificado', 'окаменел'] };
    if ((atr === 'FUE' || atr === 'DES') && falla.length) out.push(L(`Fallo automático (${falla.map((x) => NOM[x][0]).join(', ')}): no hace falta tirar.`, `Автоматический провал (${falla.map((x) => NOM[x][1]).join(', ')}): бросать не нужно.`));
    if (atr === 'DES' && ef.has('apresado')) out.push(L('Desventaja: estás Apresado.', 'Помеха: ты опутан.'));
  }
  return out;
}

/** Velocidades tras los estados (Катя: los penalizadores van a TODAS las velocidades; una puede quedar a 0 y otra no).
 * Agotamiento −5 pies por nivel; Ralentizado, la reducción mayor; Agarrado, Apresado e Incapacitado (o lo que lo ponga), 0. */
export function velocidadesEfectivas(base: Record<string, number>, estados: string[], det: DetallesEstados, agotamiento: number, L: L2): { lista: { nombre: string; base: number; final: number }[]; motivos: string[] } {
  const ef = new Set([...estados, ...Object.keys(dependientes(estados, det))]);
  const motivos: string[] = [];
  const cero = ['agarrado', 'apresado', 'incapacitado'].filter((x) => ef.has(x));
  const NOM: Record<string, string> = { agarrado: L('Agarrado', 'Схвачен'), apresado: L('Apresado', 'Опутан'), incapacitado: L('Incapacitado', 'Недееспособен') };
  if (cero.length) motivos.push(`${cero.map((x) => NOM[x]).join(', ')}: 0`);
  if (agotamiento > 0) motivos.push(L(`Agotamiento ${agotamiento}: −${agotamiento * 5} pies`, `Истощение ${agotamiento}: −${agotamiento * 5} фт`));
  const ral = ef.has('ralentizado') ? det.ralentizado : undefined;
  if (ral?.ralent?.length) motivos.push(L(`Ralentizado: ${ral.ralent.map((r) => (r.mitad ? 'a la mitad' : `−${r.pies ?? 0} pies`)).join(' / ')} (la mayor)`, `Замедлен: ${ral.ralent.map((r) => (r.mitad ? 'вдвое' : `−${r.pies ?? 0} фт`)).join(' / ')}`));
  const lista = Object.entries(base).filter(([, v]) => v > 0).map(([nombre, v]) => {
    if (cero.length) return { nombre, base: v, final: 0 };
    let f = v;
    if (ral?.ralent?.length) f -= Math.max(...ral.ralent.map((r) => Math.min(v, r.mitad ? v - Math.floor(v / 2 / 5) * 5 : (r.pies ?? 0))));
    f -= agotamiento * 5;
    return { nombre, base: v, final: Math.max(0, f) };
  });
  return { lista, motivos };
}
