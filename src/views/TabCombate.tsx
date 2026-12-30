import { SeccionSalvaciones } from './TabHabilidades';
import { SeccionIniciativa } from './TabAtributos';
import { useEffect, useState } from 'react';
import { ModalDesglose } from './Desglose';
import { bonosEquipoEn, sumaEquipo, bonoPropioArma, clavesArma, dadosArmas, dadosPropioArma, notasEquipo, partesDanoObjetos } from '../bonosObjetos';
import { juntarSuelo, tirarAlSuelo } from '../alijos';
import { BolsillosCombate, ModalItem, textoBonos as textoBonosItem } from './TabInventario';
import { objetosBolsillo } from '../bolsillos';
import { duplicarDados } from '../usar';
import { CAP_CONTENEDOR, contenedorElegido, contenedoresDeArma, municionDentro, nombreMunicion, porId, caeAlSuelo } from '../municion';
import { ModalRellenar } from './Rellenar';
import { SeccionAlijos } from './Alijos';
import { useFicha } from './Ficha';
import { caidaArrojar, datosArrojar, puedeArrojar } from '../arrojar';
import { registrarUso } from '../tiradasPartida';
import { textoLiquido } from '../contenedores';
import { BotonAnadir, Etiqueta, Modal, Numero, Seccion, Texto } from '../ui';
import { useDados } from '../dice';
import { car, modificador, CARACTERISTICA_CONJUROS, gastarUnUso, textoBonos, bonosManoEn, claseTemporal, mediaDado, temporalesEn, conDados, textoMod, esArmaMonje, ataqueConjuros, avisosTirada, bonoArma, bonoMagicoArma, cdConjuros, uid, conSigno, parseFormula, usaMunicion } from '../rules';
import { ATRIBUTOS, NOMBRE_ATRIBUTO, type Atributo, type Item, type Personaje } from '../types';
import { L, T, RU_ATRIBUTOS, RU_CLASES, RU_NOMBRE_ATRIBUTO } from '../i18n';
import { tr } from '../ru';
import { td } from '../datosRu';
import { buscarClase } from '../avisos';
import { armasNaturales, dadoArtesMarciales, dadoMayor } from '../armasNaturales';
import { recursosPersonaje } from '../recursos';
import { partesBonosMano, partesPorTipo, tipoDeTexto, alternarPotenciador, apagarDeUnGolpe, aplicaArma, potenciadoresDisponibles, sumarDano, type Potenciador } from '../potenciadores';
import { armasConMaestria, textoMaestria } from '../elecciones';
import { baseCargada, cargarObjetos, normalizarTexto } from '../data';
import { ataquesPorRasgos } from '../multiclase';

type ArmaLlevada = { it: Item; donde: string; ref: (x: Personaje) => Item | null | undefined; extra?: string; natural?: boolean; /** En el cinturón (índice): solo se puede arrojar. */ cint?: number; /** Ya lanzada: solo queda tirar el daño. */ lanzada?: boolean };
/** Armas que llevas en las manos: con ellas atacas. Las del cinturón salen aparte, para equipártelas. */
function armasLlevadas(p: Personaje): ArmaLlevada[] {
  const out: ArmaLlevada[] = [];
  if (p.equipo.manoHabil?.tipo === 'arma') out.push({ it: p.equipo.manoHabil, donde: 'Mano hábil', ref: (x) => x.equipo.manoHabil });
  if (p.equipo.manoTorpe?.tipo === 'arma') out.push({ it: p.equipo.manoTorpe, donde: 'Mano torpe', ref: (x) => x.equipo.manoTorpe });
  return out;
}
/** Lo que llevas en las manos que no es arma ni escudo: arma improvisada (el daño lo decide el máster en la partida). */
const improvisadas = (p: Personaje) => ([['Mano hábil', p.equipo.manoHabil], ['Mano torpe', p.equipo.manoTorpe]] as const)
  .filter(([, it]) => it && it.tipo !== 'arma' && it.tipo !== 'escudo') as [string, Item][];

export function TabCombate() {
  const { p, upd, clases } = useFicha();
  // La base de armas del manual dice la categoría (sencilla, marcial…) para saber si eres competente.
  const [, setBaseLista] = useState(baseCargada());
  const [arrojar, setArrojar] = useState<{ it: Item; mano: 'manoHabil' | 'manoTorpe' } | null>(null);
  useEffect(() => { if (!baseCargada()) cargarObjetos().then(setBaseLista); }, []);
  const clase = buscarClase(clases, p.clase);
  const disponibles = potenciadoresDisponibles(p, clase, clases);
  const activos = new Set(p.potenciadores ?? []);
  const bonoAt = (l: Potenciador[]) => l.reduce((s, x) => s + (x.ataque ?? 0), 0);
  const extrasDano = (l: Potenciador[]) => l.map((x) => x.dano).filter(Boolean) as string[];
  const nombres = (l: Potenciador[]) => (l.length ? ` (${l.map((x) => L(x.es, x.ru)).join(', ')})` : '');
  const chips = (lista: Potenciador[]) => <ChipsPotenciadores lista={lista} activos={activos} alternar={(pt) => {
    // Se comprueba antes con una copia: upd() aplica el cambio más tarde.
    const falta = alternarPotenciador(structuredClone(p), pt, clase);
    if (!falta) upd((x) => { alternarPotenciador(x, pt, clase); });
    else {
      const r = recursosPersonaje(p, clase).find((y) => y.id === falta);
      alert(L(`No te quedan usos de ${r?.es ?? falta}.`, `Не осталось: ${r?.ru ?? falta}.`));
    }
  }} />;
  const { tirar, tirarD20, trasCerrar } = useDados();
  const cd = cdConjuros(p), at = ataqueConjuros(p);
  const objetos = armasLlevadas(p);
  const maestrias = armasConMaestria(p);
  const llevadas: ArmaLlevada[] = [...objetos, ...armasNaturales(p, buscarClase(clases, p.clase)).map((n) => ({ ...n, ref: () => null, natural: true }))];
  const auto = CARACTERISTICA_CONJUROS[p.clase];
  const ataquesRasgos = ataquesPorRasgos(p, buscarClase(clases, p.clase));
  // Objetos equipados que dan (o quitan) ataques por turno.
  const exHabil = sumaEquipo(p, 'ataques:habil'), exTorpe = sumaEquipo(p, 'ataques:torpe');
  const textoEx = (que: string) => bonosEquipoEn(p, que).map((b) => `${b.valor > 0 ? '+' : ''}${b.valor} ${b.origen}`).join(', ');
  // Bonus temporales a mano de cada arma (número o dado), como en Habilidades.
  const [rellenar, setRellenar] = useState<string | null>(null);
  const [equiparCint, setEquiparCint] = useState<number | null>(null);
  // Arrojar: tras el ataque, «¿Realizar tirada de daño?». No → el arma va al suelo; Sí → se tira el daño (aún equipada) y luego va al suelo.
  // Tras cada ataque: ¿Impacta, Falla o Crítico? (un 20 natural ya viene marcado como Crítico). Impacta/Crítico → daño; con arrojadizas, después cae al suelo.
  type VenenoImpacto = { nombre: string; cd?: number; efecto: string; dano?: string; quitar: () => void };
  const [resultadoAtaque, setResultadoAtaque] = useState<{ nombre: string; nat20: boolean; dano: ((crit: boolean) => void) | null; despues?: () => void; veneno?: VenenoImpacto } | null>(null);
  // Veneno con TS que actúa en el primer impacto: se enseña su CD y efecto (y su daño si falla) y se quita del arma.
  const [venenoActua, setVenenoActua] = useState<VenenoImpacto | null>(null);
  // Cada arma equipada se despliega para ver su ataque y daño (se recuerda en este dispositivo).
  const [abiertas, setAbiertasE] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('dicetavern.armasAbiertas') || '[]'); } catch { return []; } });
  const alternarAbierta = (id: string) => setAbiertasE((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; try { localStorage.setItem('dicetavern.armasAbiertas', JSON.stringify(n)); } catch { /* sin almacenamiento */ } return n; });
  const [bonoArmaAbierto, setBonoArmaAbierto] = useState<{ donde: string; titulo: string; base?: number; texto: (x: Personaje) => string } | null>(null);
  const manoNum = (x: Personaje, donde: string) => bonosManoEn(x, donde).reduce((s2, b) => s2 + (b.valor || 0), 0);
  const manoDados = (x: Personaje, donde: string) => bonosManoEn(x, donde).map((b) => b.dado).filter(Boolean) as string[];
  const colorMano = (donde: string, general: string) => claseTemporal([...bonosManoEn(p, donde).map((b) => (b.dado ? mediaDado(b.dado) : 0) + (b.valor || 0)), ...temporalesEn(p, general).filter((v) => v)]);
  // Mano torpe: al daño no se suma el modificador de característica (si es positivo), salvo que un rasgo o dote lo permita.
  const dosArmas = [...(p.dotes ?? []).map((d) => d.nombre), ...(p.rasgos ?? []).map((r) => r.nombre ?? '')].some((n) => /combate con dos armas|бой двумя оружиями/i.test(n));
  const modTorpe = (m: number) => (dosArmas ? m : Math.min(0, m));
  const textoBono = (donde: string) => (bonosManoEn(p, donde).length ? textoBonos(manoNum(p, donde), manoDados(p, donde)) : '＋');
  /** Arrojar: el arma sale de la mano (o del cinturón) y cae al suelo. */
  const lanzar = (it: Item) => {
    let fuera: Item | null = null;
    upd((x) => {
      for (const r of ['manoHabil', 'manoTorpe'] as const) { const y = x.equipo[r]; if (!fuera && y?.id === it.id) { fuera = { ...structuredClone(y), cantidad: 1 }; if (y.cantidad > 1) y.cantidad -= 1; else x.equipo[r] = null; } }
      if (!fuera) { const k = x.cinturon.items.findIndex((y) => y.id === it.id); if (k >= 0) { const y = x.cinturon.items[k]; fuera = { ...structuredClone(y), cantidad: 1 }; if (y.cantidad > 1) y.cantidad -= 1; else x.cinturon.items.splice(k, 1); } }
    });
    // El pilum se rompe al lanzarlo: desaparece.
    if (/pilum/i.test(`${it.nombre} ${it.subtipo ?? ''}`)) return;
    const caida: Item = { ...structuredClone(it), id: uid(), cantidad: 1, untado: undefined, tiradoPor: p.nombre || undefined };
    tirarAlSuelo(p.id, [caida]).then((ok) => { if (!ok) upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], [caida]); }); }).catch(() => upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], [caida]); }));
  };
  const tarjeta = ({ it, donde, ref, extra, natural, cint, lanzada }: ArmaLlevada) => {
        // Arrojadizas: en la mano se elige Atacar o Arrojar; desde el cinturón solo se arrojan. Al arrojarla, el arma va al suelo.
        const arrojadiza = !natural && /arrojadiza/i.test(it.detalles?.['Propiedades'] ?? '');
        const enCint = cint !== undefined;
        const arrojando = !lanzada && (enCint || (arrojadiza && (p.arrojar ?? []).includes(it.id)));
        const { ataque: ataqueArma, mod: modArma, atr, distancia, competente } = bonoArma(p, it, arrojando || (!!lanzada && /arrojadiza/i.test(it.detalles?.['Propiedades'] ?? '')));
        const municion = usaMunicion(it);
        // La munición está en un contenedor (el del hueco de munición o uno del cinturón, el que elijas); sus mejoras (+1…) cuentan.
        const conts = municion ? contenedoresDeArma(p, it) : [];
        const cont = municion ? contenedorElegido(p, it) : null;
        const sinMunicion = municion && !(cont?.municion ?? 0);
        const mun = municionDentro(cont);
        const ataqueBase = ataqueArma + (mun ? bonoMagicoArma(mun) + bonoPropioArma(mun, 'ataque') : 0);
        const mod = modArma + (mun ? bonoMagicoArma(mun) + bonoPropioArma(mun, 'dano') : 0);
        const extrasObj = partesDanoObjetos(p, natural ? [mun] : [it, mun], clavesArma('dano', distancia, arrojando || !!lanzada));
        const pots = disponibles.filter((pt) => aplicaArma(pt, it, atr, distancia));
        const act = pots.filter((pt) => activos.has(pt.id));
        const kAt = `atq:${it.id}`, kDa = `dano:${it.id}`;
        const ataque = ataqueBase + bonoAt(act) + manoNum(p, kAt);
        // Dados de objetos (+1d4 al ataque, +1d6 al daño…): los del arma, los de lo demás que llevas equipado y los puestos a mano.
        const dadosAt = [...(natural ? [] : dadosPropioArma(it, 'ataque')), ...(mun ? dadosPropioArma(mun, 'ataque') : []), ...dadosArmas(p, clavesArma('ataque', distancia, arrojando)), ...manoDados(p, kAt)];
        const numDano = manoNum(p, kDa);
        const dadosDano = [...extrasObj.map((x) => (/^-/.test(x.formula) ? x.formula : `+${x.formula}`)), ...manoDados(p, kDa)];
        const danoTxt = it.detalles?.['Daño'] ?? '';
        // Monje con arma de monje: usa el dado de artes marciales si es mayor que el del arma.
        const artes = !natural && esArmaMonje(it) ? dadoArtesMarciales(p, clase) : null;
        const dadoArma = danoTxt.match(/^\s*(\d+d\d+|\d+)/i)?.[1] ?? '';
        const dado = dadoArma ? dadoMayor(dadoArma, artes) : '';
        const tipo = danoTxt.replace(/^\s*(\d+d\d+|\d+)\s*/i, '');
        const versatilArma = (it.detalles?.['Propiedades'] ?? '').match(/vers[aá]til\s*\((\d+d\d+)\)/i)?.[1];
        const versatil = versatilArma && dadoMayor(versatilArma, artes) !== dado ? dadoMayor(versatilArma, artes) : undefined;
        const torpe = donde === 'Mano torpe';
        const modUso = torpe ? modTorpe(mod) : mod;
        // Veneno untado (en el arma, o en la munición del contenedor elegido) mientras dure.
        const untado = (municion ? cont?.untado : it.untado) ?? null;
        // Solo el Veneno básico suma daño en cada impacto; los demás piden su TS en el primer impacto.
        const untadoDano = untado && !untado.unaVez && untado.dano ? untado.dano : null;
        const quitarUntado = () => upd((x) => { const y = porId(x, municion ? cont!.id : it.id) ?? (['manoHabil', 'manoTorpe'] as const).map((r) => x.equipo[r]).find((z) => z?.id === it.id) ?? x.cinturon.items.find((z) => z.id === it.id); if (y) delete y.untado; });
        const venenoAlImpactar = untado?.unaVez ? { nombre: untado.nombre, cd: untado.cd, efecto: untado.efecto ?? '', dano: untado.dano, quitar: quitarUntado } : undefined;
        const formula = (d: string, m = modUso) => { const modD = m + numDano; return sumarDano(/d/.test(d) ? `${d}${modD ? conSigno(modD) : ''}` : `${Math.max(1, parseInt(d, 10) + modD)}`, [...(extra ? [extra] : []), ...(it.danoExtra ? [`+${it.danoExtra.split(' ')[0]}`] : []), ...dadosDano, ...extrasDano(act), ...(untadoDano ? [`+${untadoDano}`] : [])]); };
        // Daño por tipo: el del arma (con sus bonus) y aparte lo que es de otro tipo (1d6 fuego del arma, Golpe radiante, bonus a mano «Fuego»…).
        const tipoArma = /\so\s/i.test(tipo) ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : tipoDeTexto(tipo) || tipo.split(/[ ,]/)[0] || '';
        const partes = (d: string, m = modUso) => partesPorTipo(tipoArma, [
          { formula: /d/.test(d) ? `${d}${m ? conSigno(m) : ''}` : `${Math.max(1, parseInt(d, 10) + m)}` },
          ...(extra ? [{ formula: extra }] : []),
          ...(it.danoExtra ? [{ formula: it.danoExtra.split(' ')[0], tipo: tipoDeTexto(it.danoExtra.split(' ').slice(1).join(' ')) }] : []),
          ...extrasObj.map((x) => ({ formula: x.formula, tipo: x.tipo ? tipoDeTexto(x.tipo) || x.tipo : undefined })),
          ...partesBonosMano(bonosManoEn(p, kDa)),
          ...act.filter((x) => x.dano).map((x) => ({ formula: x.dano!, tipo: x.tipo })),
          ...(untadoDano ? [{ formula: untadoDano, tipo: untado!.tipo }] : []),
        ]);
        const tirarDano = (titulo: string, d: string, m = modUso, crit = false) => {
          const dob = (f: string) => (crit ? duplicarDados(f) : f);
          tirar(`${crit ? L('¡Crítico! ', 'Крит! ') : ''}${titulo}: ${td(it.nombre)}${nombres(act)}`, dob(formula(d, m)), 'normal', 'combate', partes(d, m).map((x) => ({ ...x, formula: dob(x.formula) })));
          upd((x) => { apagarDeUnGolpe(x, act); gastarUnUso(x, [kDa]); });
        };
        const manoArma = donde === 'Mano hábil' ? 'manoHabil' : donde === 'Mano torpe' ? 'manoTorpe' : null;
        const otraMano = manoArma ? p.equipo[manoArma === 'manoHabil' ? 'manoTorpe' : 'manoHabil'] : null;
        const abierta = !!lanzada || abiertas.includes(it.id);
        // Arma pesada (también a distancia: cuenta sostener su peso, decisión de Катя): sin FUE 13 no se ataca con ventaja y la normal pide confirmación.
        const limitePesada = !natural && /pesad/i.test(it.detalles?.['Propiedades'] ?? '') && car(p, 'FUE') < 13
          ? L('No tienes la fuerza recomendada (13+) para un arma pesada.', 'У тебя нет рекомендуемой силы (13+) для тяжёлого оружия.') : undefined;
        // Versátil: interruptor ✋ una mano / 🙌 dos manos en la propia línea de daño.
        const conVersatil = !!versatil && !natural && !enCint && !lanzada && !arrojando;
        const aDos = conVersatil && (p.versatilDos ?? []).includes(it.id);
        const dadoUso = aDos ? versatil! : dado;
        const modDano = aDos ? mod : modUso;
        function tirarDanoPrincipal(crit: boolean) {
          if (aDos) { if (otraMano && !confirm(L(`Llevas «${td(otraMano.nombre)}» en la otra mano. ¿Seguro que puedes atacar a dos manos?`, `В другой руке «${td(otraMano.nombre)}». Точно можешь бить двумя руками?`))) return; tirarDano(L('Daño a dos manos', 'Урон двумя руками'), versatil!, mod, crit); return; }
          tirarDano(natural ? L('Daño (mano hábil)', 'Урон (ведущая рука)') : L('Daño', 'Урон'), dado, modUso, crit);
        }
        return (
          <li key={it.id} className={`ataque auto ${abierta ? 'abierta' : 'cerrada'}`}>
            <button type="button" className="ataque-titulo plegable" onClick={() => !lanzada && alternarAbierta(it.id)} aria-expanded={abierta}><span className="flecha-plegar">{abierta ? '▾' : '▸'}</span><strong>{natural ? it.nombre : td(it.nombre)}</strong><small>{lanzada ? L('🎯 Lanzada · está en el suelo', '🎯 Брошено · лежит на полу') : natural ? donde : tr(donde)}{tipo ? ` · ${tipo}` : ''}{it.danoExtra ? ` + ${it.danoExtra}` : ''}{it.magico ? ` · +${it.magico}` : ''}{!competente ? L(' · ⚠️ sin competencia', ' · ⚠️ без владения') : ''}</small></button>
            {abierta && <>
            {natural && it.descripcion && <p className="nota pequena">{it.descripcion}</p>}
            {!natural && maestrias.some((n) => normalizarTexto(`${it.nombre} ${it.detalles?.['Tipo de arma'] ?? ''}`).includes(normalizarTexto(n))) && <p className="nota pequena maestria-arma">⭐ {L('Maestría', 'Мастерство')}{it.detalles?.['Maestría'] ? `: ${textoMaestria(it.detalles['Maestría'])}` : ''}</p>}
            {torpe && !dosArmas && mod > 0 && <p className="nota pequena">✋ {L('Mano torpe: al daño no se suma tu modificador de característica (salvo con el estilo «Combate con dos armas»).', 'Вторая рука: модификатор характеристики к урону не добавляется (кроме стиля «Бой двумя оружиями»).')}</p>}
            {artes && <p className="nota pequena">🥋 {dado !== dadoArma ? L(`Arma de monje: usa tu dado de artes marciales (${artes}) en vez de ${dadoArma}.`, `Оружие монаха: кость боевых искусств (${artes}) вместо ${dadoArma}.`) : L('Arma de monje: puedes usar FUE o DES.', 'Оружие монаха: можно бить от СИЛ или ЛОВ.')}</p>}
            <div className="tiradas-arma">
              {!lanzada && <div className="tirada-arma">
                {arrojadiza && !enCint
                  ? <button type="button" className={`tirada-nombre interruptor-ataque ${arrojando ? 'arrojar' : ''}`} title={L('Toca para cambiar entre atacar y arrojar', 'Нажми, чтобы переключить атаку и бросок')} onClick={() => upd((x) => { const l = (x.arrojar ?? []).filter((id) => id !== it.id); x.arrojar = arrojando ? l : [...l, it.id]; })}>
                      <span className={!arrojando ? 'on' : ''}>⚔️ {L('Atacar', 'Атака')}</span><span className={arrojando ? 'on' : ''}>🎯 {L('Arrojar', 'Бросок')}</span>
                    </button>
                  : <span className="tirada-nombre">{arrojando ? `🎯 ${L('Arrojar', 'Метнуть')}` : `🎲 ${L('Ataque', 'Атака')}`}</span>}
                <button type="button" className={`bonus-mano ${bonosManoEn(p, kAt).length ? 'con' : ''} ${colorMano(kAt, '_')}`} title={L('Bonus temporales al ataque', 'Временные бонусы к атаке')} onClick={() => setBonoArmaAbierto({ donde: kAt, titulo: `${L('Ataque', 'Атака')} · ${natural ? it.nombre : td(it.nombre)}`, base: ataqueBase + bonoAt(act), texto: (x) => String(textoMod(conDados(ataqueBase + bonoAt(act) + manoNum(x, kAt), [...dadosAt.slice(0, dadosAt.length - manoDados(p, kAt).length), ...manoDados(x, kAt)]))) })}>{textoBono(kAt)}</button>
                <button className={`lt-valor ${colorMano(kAt, 'ataque')}`} onClick={() => {
                  if (arrojando) {
                    // Los bonus del arma solo cuentan mientras está equipada: ataque → (al cerrar el resultado) «¿Tirada de daño?» → después cae al suelo.
                    tirarD20(`${L('Arrojar', 'Метнуть')}: ${td(it.nombre)}${nombres(act.filter((x) => x.ataque))}`, conDados(ataque, dadosAt), avisosTirada(p, 'ataque', atr), (_t, t) => {
                      upd((x) => gastarUnUso(x, [kAt]));
                      trasCerrar(() => setResultadoAtaque({
                        nombre: td(it.nombre), nat20: t.critico === 'exito',
                        dano: dado ? (crit) => { tirarDano(L('Daño', 'Урон'), dado, modUso, crit); trasCerrar(() => lanzar(it)); } : null, veneno: venenoAlImpactar,
                        despues: () => lanzar(it),
                      }));
                    }, 'combate', limitePesada);
                    return;
                  }
                  if (sinMunicion && !confirm(L('No tienes munición. ¿Seguro que quieres atacar?', 'Нет боеприпасов. Точно атаковать?'))) return;
                  if (municion && cont && !sinMunicion && mun) {
                    upd((x) => { const y = porId(x, cont.id); if (y) { y.municion = Math.max(0, (y.municion ?? 0) - 1); if (y.untado?.piezas) { y.untado.piezas -= 1; if (y.untado.piezas <= 0) delete y.untado; } } });
                    // Munición recuperable (flechas, virotes, dardos): con cierta probabilidad cae al suelo (de la partida, o al tuyo). La otra se destruye.
                    const caida: Item = { ...structuredClone(mun), id: uid(), cantidad: 1, tiradoPor: p.nombre || undefined };
                    if (caeAlSuelo(mun)) tirarAlSuelo(p.id, [caida]).then((ok) => { if (!ok) upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], [caida]); }); }).catch(() => upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], [caida]); }));
                  }
                  tirarD20(`${L('Ataque', 'Атака')}: ${td(it.nombre)}${nombres(act.filter((x) => x.ataque))}`, conDados(ataque, dadosAt), avisosTirada(p, 'ataque', atr), (_t, t) => {
                    upd((x) => gastarUnUso(x, [kAt]));
                  }, 'combate', limitePesada);
                }}>{textoMod(conDados(ataque, dadosAt))}</button>
              </div>}
              {dado && <div className="tirada-arma">
                {conVersatil
                  ? <button type="button" className="tirada-nombre interruptor-ataque" title={L('Toca para cambiar entre una y dos manos', 'Нажми: одна или две руки')} onClick={() => upd((x) => { const l = (x.versatilDos ?? []).filter((id) => id !== it.id); x.versatilDos = aDos ? l : [...l, it.id]; })}>
                      {L('Daño', 'Урон')}&nbsp;<span className={!aDos ? 'on' : ''}>✋</span><span className={aDos ? 'on' : ''}>🙌</span>
                    </button>
                  : <span className="tirada-nombre">🎲 {natural ? L('Daño (mano hábil)', 'Урон (ведущая рука)') : torpe ? L('Daño (mano torpe)', 'Урон (вторая рука)') : L('Daño', 'Урон')}</span>}
                <button type="button" className={`bonus-mano ${bonosManoEn(p, kDa).length ? 'con' : ''} ${colorMano(kDa, '_')}`} title={L('Bonus temporales al daño', 'Временные бонусы к урону')} onClick={() => setBonoArmaAbierto({ donde: kDa, titulo: `${L('Daño', 'Урон')} · ${natural ? it.nombre : td(it.nombre)}`, texto: (x) => { const m2 = modDano + manoNum(x, kDa); return textoMod(sumarDano(`${dadoUso}${m2 ? conSigno(m2) : ''}`, manoDados(x, kDa))) as string; } })}>{textoBono(kDa)}</button>
                <button className={`lt-valor ${colorMano(kDa, 'dano')}`} onClick={() => { tirarDanoPrincipal(false); if (venenoAlImpactar) { venenoAlImpactar.quitar(); trasCerrar(() => setVenenoActua(venenoAlImpactar)); } }}>{textoMod(formula(dadoUso, modDano))}</button>
              </div>}
              {dado && natural && <div className="tirada-arma">
                <span className="tirada-nombre">🎲 {L('Daño (mano torpe)', 'Урон (вторая рука)')}</span>
                <span />
                <button className={`lt-valor ${colorMano(kDa, 'dano')}`} onClick={() => tirarDano(L('Daño (mano torpe)', 'Урон (вторая рука)'), dado, modTorpe(mod))}>{textoMod(formula(dado, modTorpe(mod)))}</button>
              </div>}
            </div>
            {pots.length > 0 && chips(pots)}
            {untado && <p className="nota pequena untado">🧪 {untado.unaVez
              ? L(`${untado.nombre}: en el primer impacto, TS de Constitución CD ${untado.cd ?? '?'}${untado.efecto ? ` (si falla: ${untado.efecto})` : ''}${untado.piezas ? ` · ${untado.piezas} piezas untadas` : ' · 1 minuto'}`, `${untado.nombre}: при первом попадании спасбросок Тел СЛ ${untado.cd ?? '?'}`)
              : L(`${untado.nombre}: +${untado.dano} ${untado.tipo.toLowerCase()} en cada impacto${untado.piezas ? ` (quedan ${untado.piezas} piezas)` : ' (1 minuto)'}`, `${untado.nombre}: +${untado.dano}`)} <button className="btn enlace" onClick={quitarUntado}>✕ {L('Se ha acabado', 'Закончилось')}</button></p>}
            {municion && !arrojando && !lanzada && (
              <div className="ataque-fila">
                {cont ? <span className={sinMunicion ? 'error' : 'nota'}>🏹 {conts.length > 1
                  ? <select className="campo" value={cont.id} onChange={(e) => upd((x) => { x.contenedorArma = { ...(x.contenedorArma ?? {}), [it.id]: e.target.value }; })}>
                      {conts.map((c) => <option key={c.id} value={c.id}>{td(c.nombre)} ({p.equipo.carcaj?.id === c.id ? L('equipado', 'надет') : L('cinturón', 'пояс')}) · {c.municion ?? 0}/{CAP_CONTENEDOR}{c.municion ? ` ${td(nombreMunicion(c)).toLowerCase()}` : ''}</option>)}
                    </select>
                  : <>{td(cont.nombre)}{p.equipo.carcaj?.id === cont.id ? '' : L(' (cinturón)', ' (пояс)')}: {cont.municion ?? 0}/{CAP_CONTENEDOR}{cont.municion ? ` ${td(nombreMunicion(cont)).toLowerCase()}` : ''}</>}
                  {sinMunicion ? L(' · ¡sin munición!', ' · закончились!') : ''}</span>
                  : <span className="error">🏹 {L('No llevas un contenedor de munición para esta arma (en el hueco «Contenedor de munición» del equipo o en el cinturón).', 'Нет контейнера для боеприпасов этого оружия (в слоте снаряжения или на поясе).')}</span>}
                {cont && <button className="btn pequeno" onClick={() => setRellenar(cont.id)}>{L('Rellenar', 'Пополнить')}</button>}
              </div>
            )}
            </>}
          </li>
        );
  };
  return (
    <div className="tab">
      <SeccionIniciativa />
      <Seccion titulo="Ataques por turno">
        <div className="fila-2 alineada">
          <Etiqueta texto="Mano hábil"><Numero valor={Math.max(p.ataquesTurno.habil, ataquesRasgos) + exHabil} min={ataquesRasgos + exHabil} set={(n) => upd((x) => { x.ataquesTurno.habil = n - exHabil; })} /></Etiqueta>
          <Etiqueta texto="Mano torpe"><Numero valor={Math.max(p.ataquesTurno.torpe, 1) + exTorpe} min={Math.max(0, 1 + exTorpe)} set={(n) => upd((x) => { x.ataquesTurno.torpe = n - exTorpe; })} /></Etiqueta>
        </div>
        {(exHabil !== 0 || exTorpe !== 0) && <p className="nota pequena">🎒 {L('Incluye lo de tus objetos', 'Включая предметы')}: {[exHabil && `${L('mano hábil', 'ведущая')} ${textoEx('ataques:habil')}`, exTorpe && `${L('mano torpe', 'вторая')} ${textoEx('ataques:torpe')}`].filter(Boolean).join(' · ')}</p>}
        {ataquesRasgos > 1 && <p className="nota pequena">{L(`Tus rasgos te dan ${ataquesRasgos} ataques con la acción de atacar (Ataque adicional).`, `Умения дают ${ataquesRasgos} атаки за действие «Атака» (Дополнительная атака).`)}</p>}
      </Seccion>

      {notasEquipo(p).length > 0 && <Seccion titulo="Efectos de lo equipado">
        <ul className="lista-notas-equipo">{notasEquipo(p).map((n, i) => <li key={i}>📝 {n.texto} <small className="nota pequena">· {td(n.origen)}</small></li>)}</ul>
      </Seccion>}

      <Seccion titulo="Armas equipadas">
        {objetos.length === 0 && improvisadas(p).length === 0 && <p className="nota">{L('Equipa un arma en la mano hábil o torpe (Inventario, o desde el cinturón aquí abajo) y aparecerá aquí con su ataque y daño.', 'Возьми оружие в ведущую или вторую руку (Инвентарь или с пояса ниже) — оно появится здесь с атакой и уроном.')}</p>}
        <ul className="lista-ataques">
          {llevadas.map(tarjeta)}
        </ul>
        {improvisadas(p).length > 0 && <ul className="lista-ataques">
          {improvisadas(p).map(([donde, it]) => (
            <li key={it.id} className="ataque auto improvisada">
              <div className="ataque-titulo"><strong>{td(it.nombre)}</strong><small>{tr(donde)} · {L('Arma improvisada', 'Импровизированное оружие')}</small></div>
              {puedeArrojar(it, car(p, 'FUE')) && <div className="fila-botones"><button className="btn" onClick={() => setArrojar({ it, mano: donde === 'Mano hábil' ? 'manoHabil' : 'manoTorpe' })}>🫗 {L('Arrojar', 'Метнуть')}</button></div>}
            </li>
          ))}
        </ul>}
        {arrojar && <ModalArrojar it={arrojar.it} mano={arrojar.mano} onClose={() => setArrojar(null)} />}
        {llevadas.length > 0 && <p className="nota pequena">{L('Ataque = competencia + FUE (DES si es a distancia; la mejor si es sutil), o la característica que elijas en el arma (Inventario → el arma → «Ataque con»). Daño = dado del arma + el modificador de «Daño con». Cada disparo saca 1 de munición del contenedor elegido; si es recuperable (flechas, virotes, dardos) tiene entre un 10 y un 50 % (al azar) de caer al suelo para recogerla; si no, se destruye. En las arrojadizas, toca «Atacar / Arrojar» para cambiar: al arrojarlas van al suelo.', 'Атака = бонус мастерства + СИЛ (ЛОВ для дальнобойного; лучшая для фехтовального) или характеристика, выбранная в «Атака от». Урон = кость оружия + модификатор из «Урон от». Каждый выстрел берёт 1 боеприпас из выбранного контейнера; подбираемые (стрелы, болты, дротики) с шансом 10–50 % падают на пол, остальные уничтожаются. У метательного оружия есть «Атаковать / Метнуть»: брошенное падает на пол.')}</p>}
      </Seccion>
      {(p.cinturon.items.length > 0 || objetosBolsillo(p.equipo.ropa?.bolsillos?.[0]).length + objetosBolsillo(p.equipo.ropa?.bolsillos?.[1]).length > 0) && <Seccion titulo="Objetos del cinturón y bolsillos">
        <ul className="lista-cinturon-combate">
          {p.cinturon.items.map((it, i) => (
            <li key={it.id}>
              <span>{it.bolsa ? it.nombre : td(it.nombre)}{it.cantidad > 1 ? <span className="cant"> ×{it.cantidad}</span> : null}</span>
              {!it.bolsa && <button className="btn pequeno" onClick={() => setEquiparCint(i)}>{L('Equipar', 'Надеть')}</button>}
            </li>
          ))}
        </ul>
        <BolsillosCombate />
      </Seccion>}
      {equiparCint !== null && <ModalItem lugar={{ zona: 'cinturon', i: equiparCint }} soloEquipar onClose={() => setEquiparCint(null)} />}

      {rellenar && <ModalRellenar contId={rellenar} onClose={() => setRellenar(null)} />}
      {bonoArmaAbierto && <ModalDesglose dados unUso tiposDano={bonoArmaAbierto.donde.startsWith('dano:') ? L('Del arma', 'Как у оружия') : undefined} donde={bonoArmaAbierto.donde} titulo={bonoArmaAbierto.titulo} onClose={() => setBonoArmaAbierto(null)}
        textoTotal={bonoArmaAbierto.texto}
        calcular={(x) => ({ lineas: [...(bonoArmaAbierto.base !== undefined ? [{ texto: L('Sin bonus temporales', 'Без временных бонусов'), valor: bonoArmaAbierto.base }] : []), ...bonosManoEn(x, bonoArmaAbierto.donde).map((b) => ({ texto: b.origen, valor: b.valor || 0, id: b.id }))], total: (bonoArmaAbierto.base ?? 0) + manoNum(x, bonoArmaAbierto.donde) })} />}
      <Seccion titulo="Otros ataques">
        <ul className="lista-ataques">
          {p.ataques.map((a, i) => {
            const pots = disponibles.filter((pt) => !pt.armas);
            const act = pots.filter((pt) => activos.has(pt.id));
            const bonBase = parseInt(a.ataque.replace(/\s/g, ''), 10);
            const bon = bonBase + bonoAt(act);
            const danoTot = a.dano ? sumarDano(a.dano, extrasDano(act)) : '';
            const danoOk = !!parseFormula(a.dano);
            return (
              <li key={i} className="ataque">
                <Texto valor={a.nombre} set={(s) => upd((x) => { x.ataques[i].nombre = s; })} placeholder="Nombre (p. ej. Espada corta c/c)" />
                <div className="ataque-fila">
                  <label>{L('Ataque', 'Атака')}<span className="con-mas"><span>+</span><input className="campo" inputMode="numeric" value={isNaN(bonBase) ? '' : String(Math.abs(bonBase))} placeholder="0"
                    onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); upd((x) => { x.ataques[i].ataque = v ? `+${v}` : ''; }); }} /></span></label>
                  <button className="btn" disabled={isNaN(bon)} onClick={() => tirarD20(`${L('Ataque', 'Атака')}: ${a.nombre || L('arma', 'оружие')}${nombres(act.filter((x) => x.ataque))}`, bon, avisosTirada(p, 'ataque', null), undefined, 'combate')}>🎲 d20{act.some((x) => x.ataque) && !isNaN(bon) ? ` ${conSigno(bon)}` : ''}</button>
                </div>
                <div className="ataque-fila">
                  <label>{L('Daño', 'Урон')}<SelectorDano valor={a.dano} set={(v) => upd((x) => { x.ataques[i].dano = v; })} /></label>
                  <button className="btn" disabled={!danoOk} onClick={() => { tirar(`${L('Daño', 'Урон')}: ${a.nombre || L('arma', 'оружие')}${nombres(act)}`, danoTot, 'normal', 'combate', act.some((x) => x.tipo) ? partesPorTipo(tipoDeTexto(a.nombre), [{ formula: a.dano }, ...act.filter((x) => x.dano).map((x) => ({ formula: x.dano!, tipo: x.tipo }))]) : undefined); upd((x) => apagarDeUnGolpe(x, act)); }}>🎲 {act.some((x) => x.dano) ? danoTot : L('Daño', 'Урон')}</button>
                </div>
                {pots.length > 0 && chips(pots)}
                <div className="ataque-fila derecha">
                  <button className="btn icono peligro-suave" title={L('Quitar', 'Убрать')} onClick={() => upd((x) => { x.ataques.splice(i, 1); })}>✕ {L('Quitar', 'Убрать')}</button>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="fila-botones">
          <BotonAnadir onClick={() => upd((x) => { x.ataques.push({ nombre: '', ataque: '', dano: '1d6' }); })}>Añadir ataque</BotonAnadir>
        </div>
        <p className="nota">{L('Para ataques que no son de un arma que llevas (mordisco, arma improvisada…): pon tu bonificador y el dado de daño.', 'Для атак не тем оружием, что при тебе (укус, импровизированное оружие…): укажи бонус и кость урона.')}</p>
      </Seccion>

      <SeccionSalvaciones />
      <SeccionAlijos soloSuelo />
      {venenoActua && <Modal titulo={`🧪 ${td(venenoActua.nombre)}`} onClose={() => setVenenoActua(null)} pie={<button className="btn primario" onClick={() => setVenenoActua(null)}>{L('Hecho', 'Готово')}</button>}>
        <p>{L(`El veneno actúa en este impacto y se quita del arma. El objetivo hace una TS de Constitución CD ${venenoActua.cd ?? '?'} (la antitoxina le da ventaja).`, `Яд срабатывает: спасбросок Телосложения СЛ ${venenoActua.cd ?? '?'}.`)}</p>
        {venenoActua.efecto && <p><strong>{L('Si falla', 'При провале')}:</strong> {venenoActua.efecto}</p>}
        {venenoActua.dano && <button className="btn" onClick={() => tirar(`${venenoActua.nombre}: ${L('daño de veneno', 'урон ядом')}`, venenoActua.dano!, 'normal', 'combate', [{ formula: venenoActua.dano!, tipo: 'Veneno' }])}>🎲 {L(`Daño de veneno: ${venenoActua.dano}`, `Урон ядом: ${venenoActua.dano}`)}</button>}
      </Modal>}
      {resultadoAtaque && (() => {
        const r = resultadoAtaque;
        const cerrar = () => { setResultadoAtaque(null); r.despues?.(); };
        const conDano = (crit: boolean) => { setResultadoAtaque(null); if (r.veneno) { r.veneno.quitar(); setVenenoActua(r.veneno); } if (r.dano) r.dano(crit); else r.despues?.(); };
        // Solo al arrojar (el arma se va al suelo): sin preguntar si impacta (Катя, 18-dic).
        return <Modal titulo={`🎯 ${r.nombre}`} onClose={cerrar}>
          <p>{L('El arma cae al suelo. Si el DM te dice que impacta, tira ahora su daño (con sus mejoras).', 'Оружие падает на землю. Если мастер скажет, что попало, брось урон сейчас.')}</p>
          <div className="lista-opciones">
            {r.dano && <button className="btn primario" onClick={() => conDano(false)}>🎲 {L('Tirar el daño', 'Бросить урон')}</button>}
            <button className="btn" onClick={cerrar}>{L('Cerrar', 'Закрыть')}</button>
          </div>
        </Modal>;
      })()}
    </div>
  );
}

/** Botones para encender Furia, Ataque furtivo… en un arma. Encendido = dorado. */
function ChipsPotenciadores({ lista, activos, alternar }: { lista: Potenciador[]; activos: Set<string>; alternar: (pt: Potenciador) => void }) {
  const [ver, setVer] = useState(false);
  const nota = (pt: Potenciador) => [L(pt.nota_es ?? '', pt.nota_ru ?? ''), pt.unaVez ? L('Se apaga sola tras tirar el daño.', 'Выключится сама после броска урона.') : ''].filter(Boolean).join(' ');
  // En el móvil no hay «title»: las condiciones se ven debajo (las encendidas siempre, todas con ⓘ).
  const notas = lista.filter((pt) => (ver || activos.has(pt.id)) && nota(pt));
  return (
    <>
      <div className="chips-potenciadores">
        {lista.map((pt) => {
          const on = activos.has(pt.id);
          const efecto = [pt.ataque ? `${conSigno(pt.ataque)} ${L('at.', 'ат.')}` : '', pt.dano ? `${pt.dano.replace(/^(?=\d)/, '+')} ${L('daño', 'урон')}` : ''].filter(Boolean).join(' · ');
          return (
            <button key={pt.id} type="button" className={`chip pot${on ? ' activo' : ''}`} title={nota(pt)} onClick={() => alternar(pt)}>
              {on ? '✓ ' : ''}{L(pt.es, pt.ru)}<small>{efecto}</small>
            </button>
          );
        })}
        <button type="button" className={`chip pot info${ver ? ' activo' : ''}`} aria-label={L('Condiciones', 'Условия')} onClick={() => setVer(!ver)}>ⓘ</button>
      </div>
      {notas.length > 0 && (
        <ul className="notas-potenciadores">
          {notas.map((pt) => <li key={pt.id}><strong>{L(pt.es, pt.ru)}:</strong> {nota(pt)}</li>)}
        </ul>
      )}
    </>
  );
}

const CARAS = [4, 6, 8, 10, 12, 20];
/** Daño como «NdX + B»: número de dados, tipo de dado y un + fijo con el bonificador. */
function SelectorDano({ valor, set }: { valor: string; set: (v: string) => void }) {
  const m = valor.replace(/\s+/g, '').toLowerCase().match(/^(\d*)d(\d+)(?:([+-])(\d+))?$/);
  if (valor && !m) {
    return (
      <span className="selector-dano libre">
        <input className="campo" value={valor} onChange={(e) => set(e.target.value)} />
        <button type="button" className="btn pequeno" onClick={() => set('1d6')}>{L('Usar selector', 'Выбрать из списка')}</button>
      </span>
    );
  }
  const n = m ? parseInt(m[1] || '1', 10) : 1;
  const caras = m ? parseInt(m[2], 10) : 6;
  const bono = m && m[4] ? (m[3] === '-' ? -1 : 1) * parseInt(m[4], 10) : 0;
  const armar = (nn: number, cc: number, bb: number) => set(`${nn}d${cc}${bb ? (bb > 0 ? `+${bb}` : `${bb}`) : ''}`);
  return (
    <span className="selector-dano">
      <select className="campo" value={n} onChange={(e) => armar(+e.target.value, caras, bono)}>{Array.from({ length: 12 }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}</option>)}</select>
      <select className="campo" value={caras} onChange={(e) => armar(n, +e.target.value, bono)}>{CARAS.map((c) => <option key={c} value={c}>d{c}</option>)}</select>
      <span className="mas-fijo">+</span>
      <input className="campo" inputMode="numeric" value={bono ? String(bono) : ''} placeholder="0"
        onChange={(e) => { const t = e.target.value.replace(/[^\d-]/g, ''); const b = parseInt(t, 10); armar(n, caras, isNaN(b) ? 0 : b); }} />
    </span>
  );
}

/**
 * Arrojar un recipiente o contenedor que llevas en la mano (Катя 30-dic): confirmación con alcance, zona, líquido, CA de casilla
 * y daño; tirada de DES sin competencia; el recipiente se rompe (frágil) o cae vacío al suelo, y lo de dentro de un contenedor, también.
 */
function ModalArrojar({ it, mano, onClose }: { it: Item; mano: 'manoHabil' | 'manoTorpe'; onClose: () => void }) {
  const { p, upd } = useFicha();
  const { tirar, tirarD20, trasCerrar } = useDados();
  const modFue = modificador(car(p, 'FUE')), modDes = modificador(car(p, 'DES'));
  const d = datosArrojar(it, modFue);
  const [blanco, setBlanco] = useState<'criatura' | 'casilla'>('criatura');
  const [res, setRes] = useState<{ total: number; blanco: 'criatura' | 'casilla' } | null>(null);
  const lleva = it.liquido ? textoLiquido(it) : it.contenido?.length ? L(`con ${it.contenido.length} ${it.contenido.length === 1 ? 'cosa' : 'cosas'} dentro`, 'с содержимым') : L('vacío', 'пусто');
  const destino = d.fragil ? L('Se romperá.', 'Разобьётся.') : L('Caerá vacío al Suelo.', 'Упадёт пустым на пол.');
  const infl = d.inflamable === 2 ? L('🔥 Altamente inflamable', '🔥 Очень огнеопасно') : d.inflamable === 1 ? L('🔥 Inflamable', '🔥 Огнеопасно') : '';
  const resumen = [td(it.nombre), d.liquido && td(d.liquido), L(`Alcance ${d.alcance} pies`, `Дальность ${d.alcance} фт`), L(`Cubre ${d.zonaTexto}`, `Зона: ${d.zonaTexto}`), blanco === 'casilla' && L(`CA de casilla ${d.caCasilla}`, `КД клетки ${d.caCasilla}`), blanco === 'casilla' || !d.dano ? L('Sin daño', 'Без урона') : L('1d4 contundente si acierta', '1d4 дробящего при попадании')].filter(Boolean).join(' · ');
  const lanzar = () => {
    tirarD20(`${L('Arrojar', 'Метнуть')}: ${td(it.nombre)} (${blanco === 'casilla' ? L('a una casilla', 'в клетку') : L('a una criatura', 'в существо')})`, modDes, [...avisosTirada(p, 'ataque', 'DES'), L('Arma improvisada: sin competencia', 'Импровизированное оружие: без бонуса мастерства')], (total) => {
      // El objeto sale de la mano: se rompe o cae vacío al suelo; lo de dentro de un contenedor, también al suelo.
      const caida = caidaArrojar(it, d, uid);
      upd((x) => { const y = x.equipo[mano]; if (!y || y.id !== it.id) return; if ((y.cantidad || 1) > 1) y.cantidad -= 1; else x.equipo[mano] = null; });
      if (caida.length) tirarAlSuelo(p.id, caida).then((ok) => { if (!ok) upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], caida); }); }).catch(() => upd((x) => { x.suelo = juntarSuelo(x.suelo ?? [], caida); }));
      const acierta = blanco === 'casilla' ? total >= d.caCasilla : null;
      registrarUso(`ha arrojado ${it.nombre} (${lleva}) ${blanco === 'casilla' ? `a una casilla: ${total} contra CA ${d.caCasilla}, ${acierta ? 'cae en la casilla elegida' : 'falla: cae en una casilla de al lado (la elige el DM)'}` : `a una criatura: ${total} contra su CA (lo decide el DM)`}; cubre ${d.zonaTexto}${d.inflamable ? `; ${d.inflamable === 2 ? 'altamente inflamable' : 'inflamable'}` : ''}${d.fragil ? '; se rompe' : '; cae al suelo'}`, total);
      trasCerrar(() => setRes({ total, blanco }));
    });
  };
  if (res) {
    const acierta = res.blanco === 'casilla' && res.total >= d.caCasilla;
    return (
      <Modal titulo={L(`Arrojar: ${td(it.nombre)}`, `Метнуть: ${td(it.nombre)}`)} onClose={onClose}>
        <p className="nota">{resumen}</p>
        {infl && <p className="aviso-carga"><strong>{infl}</strong></p>}
        {res.blanco === 'casilla' ? <p><strong>{res.total}</strong> {L(`contra CA ${d.caCasilla}:`, `против КД ${d.caCasilla}:`)} {acierta ? L('cae en la casilla elegida.', 'падает в выбранную клетку.') : L('falla, cae en una casilla de al lado (la elige el DM).', 'промах, падает в соседнюю клетку (решает мастер).')}</p>
          : <>
            <p><strong>{res.total}</strong> {L('contra la CA de la criatura (lo decide el DM).', 'против КД существа (решает мастер).')}</p>
            <p className="nota">{L(`Si acierta: ${d.zona === 'objetivo' ? 'le da a la criatura' : `cubre ${d.zonaTexto} centrada en la criatura`}. Si falla: ${d.zona === 'objetivo' ? 'no pasa nada' : 'cae en una casilla junto a la criatura (la elige el DM)'}.`, 'При попадании — зона на существе; при промахе — решает мастер.')}</p>
            {d.dano && <div className="lista-opciones"><button className="btn" onClick={() => tirar(`${L('Daño', 'Урон')}: ${td(it.nombre)} (${L('arrojado', 'брошено')})`, '1d4', 'normal', 'combate', [{ formula: '1d4', tipo: 'Contundente' }])}>🎲 {L('Si acierta: 1d4 contundente', 'При попадании: 1d4 дробящего')}</button></div>}
          </>}
        <p className="nota pequena">{d.fragil ? L('El recipiente se ha roto y el líquido se ha perdido.', 'Сосуд разбился.') : L('Ha caído al Suelo en la casilla de impacto', 'Упал на пол в клетке попадания')}{!d.fragil && d.contenido ? L(', con lo que llevaba dentro.', ', вместе с содержимым.') : !d.fragil ? '.' : ''} {L('Lo que pase en la zona (mojar, prender, resbalar) lo decide el DM.', 'Что происходит в зоне — решает мастер.')}</p>
      </Modal>
    );
  }
  return (
    <Modal titulo={L(`Arrojar: ${td(it.nombre)}`, `Метнуть: ${td(it.nombre)}`)} onClose={onClose}
      pie={<button className="btn primario" onClick={lanzar}>🫗 {L('Arrojar', 'Метнуть')}</button>}>
      <div className="lista-opciones">
        <button className={`btn${blanco === 'criatura' ? ' activo' : ''}`} aria-pressed={blanco === 'criatura'} onClick={() => setBlanco('criatura')}>🎯 {L('A una criatura', 'В существо')}</button>
        <button className={`btn${blanco === 'casilla' ? ' activo' : ''}`} aria-pressed={blanco === 'casilla'} onClick={() => setBlanco('casilla')}>⬛ {L('A una casilla', 'В клетку')}</button>
      </div>
      <p className="nota">{resumen}</p>
      {infl && <p className="aviso-carga"><strong>{infl}</strong></p>}
      <p>{L(`¿Seguro que quieres arrojar ${td(it.nombre)} (${lleva})? ${destino}`, `Точно метнуть ${td(it.nombre)} (${lleva})? ${destino}`)}{!d.fragil && d.contenido ? L(' Lo de dentro caerá al Suelo.', ' Содержимое упадёт на пол.') : ''}</p>
      <p className="nota pequena">{L(`Tirada: d20 ${textoMod(modDes)} (DES, sin competencia).`, `Бросок: d20 ${textoMod(modDes)} (ЛОВ, без мастерства).`)}</p>
    </Modal>
  );
}
