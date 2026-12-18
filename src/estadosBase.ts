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
export function avisosEstados(L: L2, estados: string[], det: DetallesEstados, agotamiento: number, tipo: Tipo, atr: string | null, iniciativa = false): string[] {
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
  if (prueba && !iniciativa) {
    if (ef.has('cegado')) out.push(L('Cegado: fallas las pruebas que requieran la vista.', 'Ослеплён: проваливаешь проверки зрения.'));
    else if (ef.has('deslumbrado')) out.push(L('Desventaja si la prueba requiere la vista: estás Deslumbrado.', 'Помеха на проверки зрения: ты ослеплён светом.'));
    if (ef.has('ensordecido')) out.push(L('Ensordecido: fallas las pruebas que requieran el oído.', 'Оглох: проваливаешь проверки слуха.'));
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
  if (agotamiento > 0) out.push(L(`Agotamiento ${agotamiento}: −${agotamiento * 2} a la tirada.`, `Истощение ${agotamiento}: −${agotamiento * 2} к броску.`));
  return out;
}
