import { ajustarMaltrecho } from '../personaje';
import type { Personaje as PersonajeM } from '../types';
import { cambiarCampana, campanaCache, recordarCampana } from '../campanaDatos';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ListaDefensas } from './Defensas';
import { defensasEstados, type Defensa } from '../defensas';
import { Ficha } from './Ficha';
import { MasMenos } from './TabMaster';
import { ATRIBUTOS, type EfectoCar } from '../types';
import { useDatos } from '../data';
import { L, idioma } from '../i18n';
import { Modal, Numero, Seccion } from '../ui';
import { avisosEstados, sinCausados } from '../estadosBase';
import { avisoFin, avisosCambio, estadosEfectivos, CausantesCtx, ChipsEstados, estadosPorVida, finTurno, iconoEstado, inicioTurno, muereAhora, pasarRonda, pasarTurno, tsMuerte, type AvisoTurno, type DetallesEstados } from '../estados';
type AvisoDM = AvisoTurno & { uid: string; clave: string };
import { escucharTiradas, useDados } from '../dice';
import { personajeActivo } from '../tiradasPartida';
import { detalleTirada } from '../tiradasPartida';
import { HistorialTiradas } from './Historial';
import { HABILIDADES } from '../rules';
import { AvisoCriaturaRecibida, BibliotecaCriaturas } from './CriaturasPropias';
import { cambiarJugador, guardarCombate, type Combate as CombateT, type CombateUno, type TiradaMaster, type Enemigo, type Miembro, type Partida } from '../partidas';

const VEL_ES: Record<string, [string, string]> = { walk: ['andando', 'шагом'], fly: ['volando', 'летая'], swim: ['nadando', 'плавая'], climb: ['trepando', 'лазая'], burrow: ['excavando', 'копая'] };
/** Velocidades de una criatura en pies («30 ft.» → 30). */
const velMonstruo = (m: Monstruo): Record<string, number> => Object.fromEntries(Object.entries(m.vel ?? {}).filter(([k]) => VEL_ES[k]).map(([k, v]) => [L(VEL_ES[k][0], VEL_ES[k][1]), parseInt(String(v), 10) || 0]));
export interface Monstruo {
  id: string; en: string; es: string; ru: string; tam: [string, string]; tipo: [string, string];
  ca: number; pg: number; dg: string; vel: Record<string, string>; car: number[]; vd: number; px: number; bc: number;
  sentidos: Record<string, string | number>; idiomas: string; res: string[]; inm: string[]; vul: string[]; inmEst: string[];
  rasgos: Accion[]; acciones: Accion[]; adicionales: Accion[]; reacciones: Accion[]; legendarias: Accion[];
  /** Ataques y efectos con tirada: bono de ataque o CD de salvación, y dados de daño (el primero es el normal). */
  atq?: { es: string; ru: string; bono?: number; cd?: number; sal?: number | null; dano: { d: string; t: [string, string] }[] }[];
  /** Solo en criaturas propias: bono de salvación por característica (null = sin competencia) y habilidades. */
  salv?: (number | null)[]; hab?: { id: string; v: number }[];
  /** Creada por el máster para esta partida. */
  propia?: boolean;
}

/** Botones para tirar el ataque y el daño de un monstruo directamente desde el combate. */
function AtaquesMonstruo({ m, quien, avisos }: { m: Monstruo; quien: string; /** Recordatorios de sus estados al atacar. */ avisos?: string[] }) {
  const { tirar, tirarD20 } = useDados();
  const ru = idioma() === 'ru';
  if (!m.atq?.length) return null;
  return (
    <div className="ataques-monstruo">
      {m.atq.map((a, i) => {
        const nombre = ru ? a.ru : a.es;
        return (
          <div key={i} className="ataque-m">
            {a.bono !== undefined
              ? <button className="btn pequeno atq" onClick={() => tirarD20(`${quien}: ${nombre}`, a.bono!, avisos ?? [])}>🎯 {nombre} <strong>{signo(a.bono)}</strong></button>
              : <span className="atq-cd">✨ {nombre} · {L('CD', 'Сл')} {a.cd}{a.sal != null ? ` ${ATR()[a.sal]}` : ''}</span>}
            {a.dano.map((d, j) => (
              <button key={j} className={`btn pequeno dano ${j > 0 ? 'extra' : ''}`} title={j > 0 ? L('Daño adicional (según la descripción)', 'Доп. урон (см. описание)') : undefined}
                onClick={() => tirar(`${quien}: ${nombre} — ${L('daño', 'урон')}`, d.d)}>💥 {d.d} <small>{ru ? d.t[1] : d.t[0]}</small></button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
interface Accion { n: string; d: string }

const mod = (v: number) => Math.floor((v - 10) / 2);
const signo = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const nombreM = (m: Monstruo) => (idioma() === 'ru' ? m.ru : m.es);
const uid = () => Math.random().toString(36).slice(2, 10);
const d20 = () => 1 + Math.floor(Math.random() * 20);
const vdTexto = (v: number) => (v === 0.125 ? '1/8' : v === 0.25 ? '1/4' : v === 0.5 ? '1/2' : String(v));

const VEL: Record<string, [string, string]> = { walk: ['', ''], fly: ['volando', 'полёт'], swim: ['nadando', 'плавание'], climb: ['trepando', 'лазание'], burrow: ['excavando', 'копание'], hover: ['flota', 'парит'] };
const SENT: Record<string, [string, string]> = { darkvision: ['Visión en la oscuridad', 'Тёмное зрение'], blindsight: ['Vista ciega', 'Слепое зрение'], truesight: ['Visión verdadera', 'Истинное зрение'], tremorsense: ['Sentido de la vibración', 'Чувство вибрации'], passive_perception: ['Percepción pasiva', 'Пассивная внимательность'] };
const pies = (s: string | number) => String(s).replace(/ ?ft\.?/g, idioma() === 'ru' ? ' фт' : ' pies');
const ATR = () => (idioma() === 'ru' ? ['СИЛ', 'ЛОВ', 'ТЕЛ', 'ИНТ', 'МДР', 'ХАР'] : ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR']);

// Último estado del combate de cada partida en esta sesión (la partida se recarga cada poco y podría traer uno viejo).
const cacheCombate = new Map<string, CombateT>();

/** Fila del orden de iniciativa: un jugador o un grupo de enemigos. */
type Fila = { tipo: 'pj'; clave: string; ini: number | null; m: Miembro } | { tipo: 'grupo'; clave: string; ini: number | null; enemigos: Enemigo[] };
/** Sin iniciativa (o 0) = no está en el combate. */
const enCombate = (ini: number | null) => ini !== null && ini !== undefined;

/** Tiradas del máster en el combate de esta partida (las de los enemigos), lo más reciente primero. */
export const tiradasDelCombate = (partida: Partida) => (cacheCombate.get(partida.id) ?? partida.combate)?.tiradas ?? [];
/** Criaturas creadas para la partida (biblioteca de la campaña). */
export const criaturasDe = (partida: Partida): Monstruo[] => (cacheCombate.get(partida.id) ?? partida.combate)?.criaturas ?? [];
/** Cambia las criaturas de la partida desde fuera del panel de combate (biblioteca de la campaña) y lo guarda. */
export const cambiarCriaturas = (partida: Partida, f: (l: Monstruo[]) => Monstruo[]) => cambiarCombate(partida, (c) => ({ ...c, criaturas: f(c.criaturas ?? []) }));
/** Cambia lo guardado en la partida desde fuera del panel de combate y lo guarda (el panel lo recoge al volver). */
export async function cambiarCombate(partida: Partida, f: (c: CombateT) => CombateT) {
  const base: CombateT = cacheCombate.get(partida.id) ?? partida.combate ?? { ronda: 1, turno: null, enemigos: [] };
  const nuevo = f(base);
  cacheCombate.set(partida.id, nuevo);
  await guardarCombate(partida.id, nuevo);
}
export const combateDePartida = (partida: Partida): CombateT | null => cacheCombate.get(partida.id) ?? partida.combate ?? null;

const PRINCIPAL = 'principal';
/** Colores de bando (sin nombres: cada uno decide qué significa). */
export const COLORES = [
  { id: 'rojo', es: 'rojo', ru: 'красный', color: '#c0392b' },
  { id: 'naranja', es: 'naranja', ru: 'оранжевый', color: '#e67e22' },
  { id: 'amarillo', es: 'amarillo', ru: 'жёлтый', color: '#d4a20f' },
  { id: 'verde', es: 'verde', ru: 'зелёный', color: '#3f9a43' },
  { id: 'turquesa', es: 'turquesa', ru: 'бирюзовый', color: '#169a8c' },
  { id: 'azul', es: 'azul', ru: 'синий', color: '#2f6fb0' },
  { id: 'morado', es: 'morado', ru: 'фиолетовый', color: '#8344b0' },
  { id: 'rosa', es: 'rosa', ru: 'розовый', color: '#f38bc4' },
  { id: 'gris', es: 'gris', ru: 'серый', color: '#6f7b80' },
];
// Bandos de antes (con nombre) → su color.
const ANTIGUOS: Record<string, string> = { aliado: 'verde', A: 'rojo', B: 'naranja', C: 'morado', D: 'azul' };
const COLOR_CRIATURA = 'rojo';
const COLOR_JUGADOR = 'verde';
export const colorDe = (id: string | undefined, def = COLOR_CRIATURA) => { const x = ANTIGUOS[id ?? ''] ?? id ?? def; return COLORES.find((c) => c.id === x) ?? COLORES.find((c) => c.id === def)!; };
const estiloColor = (id: string) => ({ ['--c' as string]: colorDe(id).color });

/** Elegir color tocando una de las 9 muestras. */
function SelectorColor({ valor, set }: { valor: string; set: (c: string) => void }) {
  const v = colorDe(valor).id;
  return (
    <div className="selector-color" role="radiogroup" aria-label={L('Color', 'Цвет')}>
      {COLORES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={v === c.id} aria-label={L(c.es, c.ru)} title={L(c.es, c.ru)} className={v === c.id ? 'activo' : ''} style={{ ['--c' as string]: c.color }} onClick={() => set(c.id)} />
      ))}
    </div>
  );
}
/** Punto de color que al tocarlo abre las 9 muestras. */
function ChipColor({ valor, set }: { valor: string; set: (c: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <span className="chip-color">
      <button type="button" className="punto-color" style={estiloColor(valor)} aria-label={L(`Color: ${colorDe(valor).es}. Cambiar`, `Цвет: ${colorDe(valor).ru}. Изменить`)} onClick={() => setAbierto(!abierto)} />
      {abierto && <span className="paleta-flotante"><SelectorColor valor={valor} set={(c) => { set(c); setAbierto(false); }} /></span>}
    </span>
  );
}
const aLista = (c: CombateT): CombateUno[] => [{ id: PRINCIPAL, nombre: c.nombre, ronda: c.ronda, turno: c.turno, enemigos: c.enemigos, pjs: c.pjs, desde: c.desde, colores: c.colores }, ...(c.otros ?? [])];
const deLista = (l: CombateUno[], base: CombateT): CombateT => ({ ...base, ronda: l[0].ronda, turno: l[0].turno, enemigos: l[0].enemigos, nombre: l[0].nombre, pjs: l[0].pjs, desde: l[0].desde, colores: l[0].colores, otros: l.slice(1) });
/** En qué combate está un jugador (solo si el máster lo ha añadido). */
const combateDe = (l: CombateUno[], pj: string) => l.find((k) => k.pjs?.includes(pj))?.id ?? null;

/** Combates del máster (uno o varios a la vez, uno al lado de otro). */
export function PanelCombate({ partida, miembros, onRecargar, usuarioId }: { partida: Partida; miembros: Miembro[]; onRecargar: () => void; /** El máster (sus personajes no son «ajenos»). */ usuarioId?: string }) {
  const monstruos = useDatos<Monstruo[]>('monstruos');
  const [c, setC] = useState<CombateT>(() => cacheCombate.get(partida.id) ?? partida.combate ?? { ronda: 1, turno: null, enemigos: [] });
  useEffect(() => { cacheCombate.set(partida.id, c); }, [c, partida.id]);
  const [error, setError] = useState('');
  const primera = useRef(true);
  // Se guarda en la partida un momento después de cada cambio (solo el máster escribe aquí).
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    const t = setTimeout(() => guardarCombate(partida.id, c).then(() => setError('')).catch((e) => setError(e.message)), 600);
    return () => clearTimeout(t);
  }, [c, partida.id]);
  // Las tiradas que hace el máster aquí (ataques y daño de los enemigos…) van al historial de la partida.
  const verRef = useRef(PRINCIPAL);
  useEffect(() => escucharTiradas((t) => (t.tipo && personajeActivo()) ? undefined : setC((x) => ({ ...x, tiradas: [{ id: uid(), combate: verRef.current, quien: L('Máster', 'Мастер'), etiqueta: t.etiqueta, formula: t.formula, total: t.total, detalle: detalleTirada(t), modo: t.modo, critico: t.critico ?? null, creada: new Date().toISOString() }, ...(x.tiradas ?? [])].slice(0, 60) }))), []);

  const lista = aLista(c);
  const setLista = (f: (l: CombateUno[]) => CombateUno[]) => setC((x) => deLista(f(aLista(x)), x));
  const jugadores = miembros.filter((m) => m.pj && m.personaje);
  const jugador = async (m: Miembro, cambios: Record<string, unknown>) => {
    // Maltrecho va con la vida: si cambian los PG, se pone o se quita también en la hoja.
    if (cambios.pg && m.pj) { const y = { pg: cambios.pg as PersonajeM['pg'], estados: [...((cambios.estados as string[] | undefined) ?? m.pj.estados ?? [])] }; ajustarMaltrecho(y); cambios = { ...cambios, estados: y.estados }; }
    try { await cambiarJugador(m.personaje!, cambios); onRecargar(); } catch (e) { setError((e as Error).message); }
  };
  /** Pone a esos jugadores en `destino` (y los saca de cualquier otro combate); destino null = fuera de todos. */
  const mover = (pjs: string[], destino: string | null, colores?: Record<string, string>) => setLista((l) => l.map((k) => {
    const sin = (k.pjs ?? []).filter((x) => !pjs.includes(x));
    return { ...k, pjs: k.id === destino ? [...sin, ...pjs] : sin, colores: k.id === destino && colores ? { ...k.colores, ...colores } : k.colores };
  }));
  /** Pasa criaturas de un combate a otro tal como están (vida, estados, iniciativa…). */
  const moverCriaturas = (origen: string, ids: string[], destino: string) => setLista((l) => {
    const van = l.find((k) => k.id === origen)?.enemigos.filter((e) => ids.includes(e.id)) ?? [];
    return l.map((k) => (k.id === origen ? { ...k, enemigos: k.enemigos.filter((e) => !ids.includes(e.id)) } : k.id === destino ? { ...k, enemigos: [...k.enemigos, ...van] } : k));
  });
  // Criaturas propias de esta partida (van primero en la lista del «Encuentro»).
  const criaturas = useMemo(() => c.criaturas ?? [], [c.criaturas]);
  const setCriaturas = (f: (l: Monstruo[]) => Monstruo[]) => setC((x) => ({ ...x, criaturas: f(x.criaturas ?? []) }));
  const todosMonstruos = useMemo(() => (monstruos ? [...criaturas, ...monstruos] : null), [monstruos, criaturas]);
  const [biblio, setBiblio] = useState(false);
  const [ver, setVerE] = useState(PRINCIPAL);
  const setVer = (id: string) => { verRef.current = id; setVerE(id); };
  const activo = lista.find((k) => k.id === ver) ?? lista[0];
  verRef.current = activo.id;
  const [editando, setEditando] = useState(false);
  const borrar = (id: string, n: string) => { if (confirm(L(`¿Eliminar «${n}» de la lista?`, `Удалить «${n}» из списка?`))) { setLista((l) => l.filter((x) => x.id !== id)); if (ver === id) setVer(PRINCIPAL); } };
  const nuevo = () => { const id = uid(); setLista((l) => [...l, { id, nombre: `${L('Combate', 'Бой')} ${l.length + 1}`, ronda: 1, turno: null, enemigos: [], pjs: [] }]); setVer(id); };
  const nombres = lista.map((k, i) => ({ id: k.id, nombre: k.nombre || `${L('Combate', 'Бой')} ${i + 1}` }));

  return (
    <div className="panel-combate">
      {error && <p className="error">{error}</p>}
      <AvisoCriaturaRecibida onAnadir={(m) => setCriaturas((l) => [...l, m])} />
      <div className="pestanas-combate" role="tablist">
        {nombres.map((x) => x.id === activo.id && editando
          ? <input key={x.id} className="pestana-edit" autoFocus defaultValue={x.nombre} onBlur={(ev) => { const v = ev.target.value.trim(); setLista((l) => l.map((k) => (k.id === x.id ? { ...k, nombre: v || x.nombre } : k))); setEditando(false); }} onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); if (ev.key === 'Escape') setEditando(false); }} />
          : <span key={x.id} className={`pestana ${x.id === activo.id ? 'activo' : ''}`}>
              <button role="tab" onClick={() => (x.id === activo.id ? setEditando(true) : setVer(x.id))} title={x.id === activo.id ? L('Toca para cambiar el nombre', 'Нажми, чтобы переименовать') : undefined}>⚔️ {x.nombre}{x.id === activo.id ? ' ✎' : ''}</button>
              {x.id !== PRINCIPAL && <button className="cerrar-pestana" title={L('Eliminar este combate', 'Удалить этот бой')} aria-label={L('Eliminar este combate', 'Удалить этот бой')} onClick={() => borrar(x.id, x.nombre)}>✕</button>}
            </span>)}
        <button className="nueva" onClick={nuevo} title={L('Otro combate a la vez', 'Ещё один бой одновременно')}>＋</button>
      </div>
      <div className="combates">
        {[activo].map((k) => { const i = lista.indexOf(k); return (
          <UnCombate key={k.id} k={k} nombre={nombres[i].nombre} otros={nombres.filter((x) => x.id !== k.id)} monstruos={todosMonstruos} onBiblioteca={() => setBiblio(true)}
            jugadores={jugadores.filter((m) => combateDe(lista, m.personaje!) === k.id)}
            todos={jugadores.map((m) => ({ m, en: nombres.find((x) => x.id === combateDe(lista, m.personaje!))?.nombre ?? null }))}
            partidaId={partida.id} tiradasMaster={(c.tiradas ?? []).filter((t) => (t.combate ?? PRINCIPAL) === k.id)}
            set={(f) => setLista((l) => l.map((x) => (x.id === k.id ? f(x) : x)))}
            jugador={jugador} mover={mover} moverCriaturas={(ids, destino) => moverCriaturas(k.id, ids, destino)} onRecargar={onRecargar} usuarioId={usuarioId} />
        ); })}
      </div>
      {biblio && <BibliotecaCriaturas criaturas={criaturas} set={setCriaturas} monstruos={monstruos ?? []} onClose={() => setBiblio(false)} />}
    </div>
  );
}

/** Un combate: orden de iniciativa de sus jugadores y enemigos, vida y estados de cada uno. */
function UnCombate({ k, nombre, otros, monstruos, jugadores, todos, partidaId, tiradasMaster, set, jugador, mover, moverCriaturas, onRecargar, usuarioId, onBiblioteca }: {
  k: CombateUno; nombre: string; otros: { id: string; nombre: string }[]; monstruos: Monstruo[] | null; jugadores: Miembro[];
  todos: { m: Miembro; en: string | null }[]; partidaId: string; tiradasMaster: TiradaMaster[];
  set: (f: (k: CombateUno) => CombateUno) => void;
  jugador: (m: Miembro, cambios: Record<string, unknown>) => Promise<void>; mover: (pjs: string[], destino: string | null, colores?: Record<string, string>) => void;
  onRecargar: () => void; usuarioId?: string; onBiblioteca: () => void; moverCriaturas: (ids: string[], destino: string) => void;
}) {
  const [terminando, setTerminando] = useState(false);
  const colorPj = (pj: string) => colorDe(k.colores?.[pj], COLOR_JUGADOR).id;
  const [anadir, setAnadir] = useState(false);
  const [anadirPj, setAnadirPj] = useState(false);
  const [ficha, setFicha] = useState<{ m: Monstruo; quien: string } | null>(null);
  const { tirar, tirarD20 } = useDados();
  // Tarjetas fijas; vida, maná y opciones se editan en ventanas flotantes.
  const [editIni, setEditIni] = useState<string | null>(null);
  /** Avisos para el DM: estados que han terminado («Termina Asustado en Thorin»). */
  const [avisos, setAvisos] = useState<string[]>([]);
  /** Avisos pasivos del turno para el DM, con sus botones. */
  const [avisosDM, setAvisosDM] = useState<AvisoDM[]>([]);
  /** Los avisos nuevos salen también en una ventana flotante, para no pasarlos por alto (Катя, 18-dic). */
  const [flotante, setFlotante] = useState<{ icono: string; texto: string; dano?: string; quien?: string; estado?: string }[]>([]);
  // Concentrado de los jugadores: se mira la vida que llega (la quite el DM o el propio jugador en su hoja; Катя, 18-dic).
  const vidasPrev = useRef<Record<string, number>>({});
  const claveVidas = jugadores.map((m) => `${m.personaje}:${m.pj!.pg.actual + (m.pj!.pg.temp ?? 0)}`).join(',');
  useEffect(() => {
    const nuevos: AvisoDM[] = [];
    for (const m of jugadores) {
      const pj = m.pj!, v = pj.pg.actual + (pj.pg.temp ?? 0), antes = vidasPrev.current[m.personaje!];
      vidasPrev.current[m.personaje!] = v;
      if (antes === undefined || v >= antes) continue;
      const est = pj.estados ?? [], det = pj.estadosDetalle ?? {};
      for (const a of avisosCambio(pj.nombre || m.alias, { estados: est, det, vida: antes }, { estados: est, det, vida: v }))
        if (a.estado === 'concentrado') nuevos.push({ ...a, uid: 'pj:' + m.personaje, clave: m.personaje + a.estado + Math.random() });
    }
    if (nuevos.length) { setAvisosDM((l) => [...l, ...nuevos]); setFlotante((f) => [...f, ...nuevos.map((a) => ({ icono: iconoEstado(a.estado), texto: a.texto, estado: a.estado }))]); }
  }, [claveVidas]); // eslint-disable-line react-hooks/exhaustive-deps
  const iconoAviso = (estado: string) => (estado === 'velocidad' ? '🦶' : estado === 'agotamiento' ? '😩' : iconoEstado(estado));
  const aFlotante = (l: AvisoDM[], fin: string[] = []) => { if (l.length || fin.length) setFlotante((f) => [...f, ...l.map((a) => ({ icono: iconoAviso(a.estado), texto: a.texto, dano: a.dano, quien: todasUnidades.find((x) => x.u.id === a.uid)?.u.nombre, estado: a.estado })), ...fin.map((t) => ({ icono: '⏳', texto: t }))]); };
  const [destinoPestanas, setDestinoPestanas] = useState<HTMLDivElement | null>(null);
  const [ventana, setVentana] = useState<{ tipo: 'vida' | 'mana' | 'ficha'; id: string } | null>(null);
  useEffect(() => {
    if (!k.turno) return;
    // Solo se desplaza la lista (scrollIntoView movería también la parte fija de arriba).
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-clave="${CSS.escape(k.turno!)}"]`) as HTMLElement | null;
      const lista = el?.closest('.lista-combate-scroll') as HTMLElement | null;
      if (!el || !lista) return;
      const d = el.getBoundingClientRect().top - lista.getBoundingClientRect().top;
      lista.scrollTo({ top: lista.scrollTop + d - 6, behavior: 'smooth' });
    }, 50);
    return () => clearTimeout(t);
  }, [k.turno]);
  const filas: Fila[] = useMemo(() => {
    const grupos = new Map<string, Enemigo[]>();
    for (const e of k.enemigos) { const g = e.grupo ?? e.id; grupos.set(g, [...(grupos.get(g) ?? []), e]); }
    const f: Fila[] = [
      ...jugadores.map((m) => ({ tipo: 'pj' as const, clave: 'pj:' + m.personaje, ini: m.pj!.iniciativaActual, m })),
      ...[...grupos.entries()].map(([g, es]) => ({ tipo: 'grupo' as const, clave: 'g:' + g, ini: es[0].ini, enemigos: es })),
    ];
    return f.sort((a, b) => (b.ini ?? -100) - (a.ini ?? -100));
  }, [k.enemigos, jugadores]);
  // Los que aún no tienen iniciativa (🎲) salen al final y NO entran en los turnos, como si no estuvieran (Катя, 17-dic). Con 0 sí entran.
  const conIni = filas.filter((f) => enCombate(f.ini));
  const dentro = conIni;

  const setEnemigos = (f: (es: Enemigo[]) => Enemigo[]) => set((x) => ({ ...x, enemigos: f(x.enemigos) }));
  const cambiarEnemigo = (id: string, f: (e: Enemigo) => Enemigo) => setEnemigos((es) => es.map((e) => (e.id === id ? f(e) : e)));
  const cambiarGrupo = (clave: string, f: (e: Enemigo) => Enemigo) => setEnemigos((es) => es.map((e) => ('g:' + (e.grupo ?? e.id) === clave ? f(e) : e)));
  /** Quita de todos (criaturas y jugadores de este combate) los estados que causaban esos nombres. */
  const quitarCausados = (nombres: string[], es?: (l: Enemigo[]) => Enemigo[]) => {
    if (!nombres.length) return;
    setEnemigos((l) => (es ? es(l) : l).map((e) => { const r = sinCausados(e.estados, e.estadosDetalle ?? {}, nombres); return r ? { ...e, estados: r.estados, estadosDetalle: r.det } : e; }));
    for (const m of jugadores) { const r = sinCausados(m.pj!.estados, m.pj!.estadosDetalle ?? {}, nombres); if (r) jugador(m, { estados: r.estados, estadosDetalle: r.det }); }
  };
  // Quien muere (criatura) o queda moribundo/muerto (jugador) deja de causar estados (Катя, 18-dic).
  const caidos = [...k.enemigos.filter((e) => e.estados.includes('muerto')).map((e) => e.nombre),
    ...jugadores.filter((m) => m.pj!.estados.some((x) => x === 'moribundo' || x === 'muerto')).map((m) => m.pj!.nombre || m.alias)];
  const claveCaidos = caidos.length ? [...k.enemigos.filter((e) => sinCausados(e.estados, e.estadosDetalle ?? {}, caidos)).map((e) => e.id),
    ...jugadores.filter((m) => sinCausados(m.pj!.estados, m.pj!.estadosDetalle ?? {}, caidos)).map((m) => m.personaje)].join(',') : '';
  useEffect(() => { if (claveCaidos) quitarCausados(caidos); }, [claveCaidos]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Añade criaturas numerando las repetidas (Катя: «Águila 1», «Águila 2»), también la que ya estaba sin número. */
  const anadirNumerados = (nuevas: Enemigo[]) => {
    const base = (n: string) => n.replace(/\s+\d+$/, '');
    const renombres: [string, string][] = [];
    setEnemigos((l) => {
      const todas = [...l, ...nuevas.map((e) => ({ ...e, nombre: base(e.nombre) }))];
      const out = todas.map((e) => ({ ...e }));
      for (const b of new Set(nuevas.map((e) => base(e.nombre)))) {
        const mismas = out.filter((e) => base(e.nombre) === b);
        if (mismas.length < 2) continue;
        const usados = new Set(mismas.filter((e) => e.nombre !== b).map((e) => Number(e.nombre.slice(b.length).trim())));
        let n = 1;
        for (const e of mismas) if (e.nombre === b) { while (usados.has(n)) n++; usados.add(n); if (l.some((x) => x.id === e.id)) renombres.push([b, `${b} ${n}`]); e.nombre = `${b} ${n}`; }
      }
      // Si una ya existente pasa a llamarse «Águila 1», lo que causaba sigue apuntándola.
      return out.map((e) => { const d = { ...(e.estadosDetalle ?? {}) }; let c = false; for (const id of Object.keys(d)) { const r = renombres.find(([a]) => a === d[id].causa); if (r) { d[id] = { ...d[id], causa: r[1] }; c = true; } } return c ? { ...e, estadosDetalle: d } : e; });
    });
  };
  const tirarEnemigos = () => setEnemigos((es) => {
    const porGrupo = new Map<string, number>();
    return es.map((e) => {
      if (enCombate(e.ini)) return e;
      const g = e.grupo ?? e.id;
      if (!porGrupo.has(g)) porGrupo.set(g, d20() + e.bonoIni);
      return { ...e, ini: porGrupo.get(g)! };
    });
  });
  /** Tira la iniciativa de los personajes que aún no la tienen (d20 + su bonificador). */
  const tirarJugadores = () => { for (const m of jugadores) if (m.pj!.iniciativaActual === null) jugador(m, { iniciativaActual: d20() + m.pj!.bonoIni }); };
  const siguiente = () => {
    const vivas = dentro.filter((f) => f.tipo === 'pj' || f.enemigos.some((e) => e.pg > 0));
    if (!vivas.length) return;
    const i = vivas.findIndex((f) => f.clave === k.turno);
    const sig = i < 0 ? 0 : (i + 1) % vivas.length;
    const nuevaRonda = i >= 0 && sig === 0;
    // Sin turno = el combate no ha empezado (ronda 0): «Empezar combate» pone la ronda 1 y el turno del primero.
    // Al acabar su turno: TS repetidas y los estados en «Turnos» bajan 1. Ronda nueva: los de «Asaltos».
    // Al empezar el turno del siguiente: avisos pasivos para el DM (daño, asfixia, TS contra la muerte…).
    const acaba = i >= 0 ? vivas[i] : null, empieza = vivas[sig];
    // v1.5: si empieza un combate durante un descanso, el descanso se pausa solo.
    const camp = campanaCache(partidaId);
    if (!k.turno && camp?.descanso && !camp.descanso.pausa) {
      recordarCampana(partidaId, { ...camp, descanso: { ...camp.descanso, pausa: true } });
      cambiarCampana(partidaId, (c) => (c.descanso ? { ...c, descanso: { ...c.descanso, pausa: true } } : c)).catch(() => {});
    }
    const fin: string[] = [];
    const nuevos: AvisoDM[] = [];
    const procesar = (uid: string, nombreU: string, est0: string[], det0: DetallesEstados, agot0: number, modCon: number, vel: Record<string, number>, deTurno: boolean, empiezaYa: boolean) => {
      let est = est0, det = det0, agot = agot0;
      if (deTurno) nuevos.push(...finTurno(nombreU, est, det).map((a) => ({ ...a, uid, clave: uid + a.estado + Math.random() })));
      for (const [paso, toca] of [[pasarTurno, deTurno], [pasarRonda, nuevaRonda]] as const) {
        if (!toca) continue;
        const r = paso(est, det);
        if (r) { est = r.estados; det = r.detalles; fin.push(...r.fin.map((id) => avisoFin(id, nombreU))); }
      }
      if (deTurno) for (let j = nuevos.length - 1; j >= 0; j--) if (nuevos[j].uid === uid && nuevos[j].cuando === 'fin' && !est.includes(nuevos[j].estado)) nuevos.splice(j, 1);
      if (empiezaYa) {
        const r = inicioTurno(nombreU, est, det, agot, modCon, vel);
        det = r.detalles; agot = r.agotamiento;
        // Agotamiento 6 (asfixia…): muere.
        if (agot >= 6 && !est.includes('muerto')) { est = ['muerto']; det = {}; }
        nuevos.push(...r.avisos.map((a) => ({ ...a, uid, clave: uid + a.estado + Math.random() })));
      }
      return { est, det, agot, cambia: est !== est0 || det !== det0 || agot !== agot0 };
    };
    const nuevosE = k.enemigos.map((e) => {
      const deTurno = acaba?.tipo === 'grupo' && acaba.enemigos.some((x) => x.id === e.id);
      const empiezaYa = empieza.tipo === 'grupo' && empieza.enemigos.some((x) => x.id === e.id) && e.pg > 0;
      const mo = monstruos?.find((x) => x.id === e.monstruo);
      const r = procesar('e:' + e.id, e.nombre, e.estados, e.estadosDetalle ?? {}, e.agotamiento ?? 0, mo ? Math.floor((mo.car[2] - 10) / 2) : 0, mo ? velMonstruo(mo) : {}, deTurno, empiezaYa);
      return r.cambia ? { ...e, estados: r.est, estadosDetalle: r.det, agotamiento: r.agot, ...(muereAhora(e.estados, r.est) ? { pg: 0, temp: 0 } : {}) } : e;
    });
    set((x) => ({ ...x, turno: empieza.clave, ronda: !x.turno ? 1 : nuevaRonda ? x.ronda + 1 : x.ronda, enemigos: x.enemigos.map((e) => nuevosE.find((n) => n.id === e.id) ?? e) }));
    const cambios = jugadores.flatMap((m) => {
      const pj = m.pj!;
      const r = procesar('pj:' + m.personaje, pj.nombre || m.alias, pj.estados, pj.estadosDetalle ?? {}, pj.agotamiento, pj.modCon ?? 0, pj.velocidades ?? {},
        acaba?.tipo === 'pj' && acaba.m.personaje === m.personaje, empieza.tipo === 'pj' && empieza.m.personaje === m.personaje);
      return r.cambia ? [{ m, ...r }] : [];
    });
    if (cambios.length) Promise.all(cambios.map(({ m, est, det, agot }) => cambiarJugador(m.personaje!, { estados: est, estadosDetalle: det, agotamiento: agot, ...(muereAhora(m.pj!.estados, est) ? { pg: { ...m.pj!.pg, actual: 0, temp: 0 } } : {}) }))).then(onRecargar).catch(() => {});
    if (fin.length) setAvisos((a) => [...a, ...fin]);
    aFlotante(nuevos, fin);
    // Los avisos del turno anterior se cambian por los nuevos (los de «fin» de quien acaba y los de «inicio» de quien empieza).
    setAvisosDM((l) => [...l.filter((x) => x.cuando === 'ahora'), ...nuevos.filter((x) => x.cuando === 'fin'), ...nuevos.filter((x) => x.cuando === 'inicio')]);
  };
  /** Termina el combate quitando las criaturas (y sacando a los jugadores) de los colores elegidos. El resto se queda sin iniciativa. */
  const terminar = async (quitar: string[]) => {
    setTerminando(false);
    // Al terminar el combate se borran los avisos de estados (Катя, 18-dic).
    setAvisos([]); setAvisosDM([]); setFlotante([]);
    const fuera = jugadores.map((m) => m.personaje!).filter((pj) => quitar.includes(colorPj(pj)));
    set((x) => ({ ...x, ronda: 1, turno: null, desde: new Date().toISOString(),
      enemigos: x.enemigos.filter((e) => !quitar.includes(colorDe(e.bando).id)).map((e) => ({ ...e, ini: null })) }));
    if (fuera.length) mover(fuera, null);
    await Promise.all(jugadores.filter((m) => m.pj!.iniciativaActual !== null).map((m) => cambiarJugador(m.personaje!, { iniciativaActual: null }).catch(() => {})));
    onRecargar();
  };

  /** Datos de cada combatiente (un jugador o una criatura) para su tarjeta y sus ventanas. */
  const unidades = (f: Fila): Unidad[] => {
    if (f.tipo === 'pj') {
      const m = f.m, pj = m.pj!, id = m.personaje!;
      return [{ id: 'pj:' + id, nombre: pj.nombre || m.alias, ca: pj.ca, caMotivo: estadosEfectivos(pj.estados, pj.estadosDetalle ?? {}).includes('deslumbrado') ? L('−2 Deslumbrado', '−2 ослеплён светом') : undefined, pasiva: pj.pasiva, tamano: pj.tamano, pg: pj.pg.actual, max: pj.pg.max, temp: pj.pg.temp ?? 0,
        setVida: (pg, temp) => { const e = estadosPorVida(pj.estados, pg, false, pj.pg.max); avisarCambio('pj:' + id, pj.nombre || m.alias, pj.estados, pj.estadosDetalle ?? {}, pj.pg.actual + (pj.pg.temp ?? 0), e, pj.estadosDetalle ?? {}, pg + temp); jugador(m, { pg: { ...pj.pg, actual: pg, temp }, estados: e }); },
        setTemp: (n) => jugador(m, { pg: { ...pj.pg, temp: n } }),
        pm: pj.pm.max > 0 ? pj.pm.actual : undefined, pmMax: pj.pm.max, setMana: (n) => jugador(m, { pm: { ...pj.pm, actual: n } }),
        estados: pj.estados, agotamiento: pj.agotamiento, detalles: pj.estadosDetalle,
        setEstados: (e, a, d) => { avisarCambio('pj:' + id, pj.nombre || m.alias, pj.estados, pj.estadosDetalle ?? {}, 0, e, d ?? {}, 0); jugador(m, { estados: e, agotamiento: a, estadosDetalle: d, ...(muereAhora(pj.estados, e) ? { pg: { ...pj.pg, actual: 0, temp: 0 } } : {}) }); },
        defensas: pj.defensas ?? [], m,
        quitar: () => { mover([id], null); quitarCausados([pj.nombre || m.alias]); }, quitarTexto: L('Sacar de este combate', 'Убрать из этого боя'),
        color: colorPj(id), setColor: (c) => set((x) => ({ ...x, colores: { ...x.colores, [id]: c } })),
        moverA: otros.map((o) => ({ valor: o.id, texto: `→ ${o.nombre}` })), alMover: (v) => mover([id], v) }];
    }
    const varios = f.enemigos.length > 1;
    return f.enemigos.map((e) => {
      const mo = monstruos?.find((x) => x.id === e.monstruo);
      const pp = mo?.sentidos?.passive_perception;
      const desl = estadosEfectivos(e.estados, e.estadosDetalle ?? {}).includes('deslumbrado');
      return { id: 'e:' + e.id, nombre: e.nombre, ca: desl ? Math.max(0, e.ca - 2) : e.ca, caMotivo: desl ? L('−2 Deslumbrado', '−2 ослеплён светом') : undefined, pasiva: pp === undefined || pp === '' ? undefined : Number(pp), tamano: e.tamano ?? (mo ? (idioma() === 'ru' ? mo.tam[1] : mo.tam[0]) : undefined), pg: e.pg, max: e.pgMax, temp: e.temp ?? 0, caido: e.pg <= 0,
        setVida: (pg, temp) => { avisarCambio('e:' + e.id, e.nombre, e.estados, e.estadosDetalle ?? {}, e.pg + (e.temp ?? 0), estadosPorVida(e.estados, pg, true, e.pgMax), e.estadosDetalle ?? {}, pg + temp); cambiarEnemigo(e.id, (x) => ({ ...x, pg, temp, estados: estadosPorVida(x.estados, pg, true, x.pgMax) })); },
        setTemp: (n) => cambiarEnemigo(e.id, (x) => ({ ...x, temp: n })),
        estados: e.estados, agotamiento: e.agotamiento ?? 0, detalles: e.estadosDetalle,
        setEstados: (es, a, d) => { avisarCambio('e:' + e.id, e.nombre, e.estados, e.estadosDetalle ?? {}, 0, es, d ?? {}, 0); cambiarEnemigo(e.id, (x) => ({ ...x, estados: es, agotamiento: a, estadosDetalle: d, ...(muereAhora(x.estados, es) ? { pg: 0, temp: 0 } : {}) })) },
        defensas: [...(mo ? defensasMonstruo(mo) : []), ...defensasEstados(e.estados, e.estadosDetalle ?? {})], e, mo,
        quitar: () => quitarCausados([e.nombre], (es) => es.filter((x) => x.id !== e.id)), quitarTexto: L('Quitar del combate', 'Убрать из боя'),
        color: colorDe(e.bando).id, setColor: (c) => cambiarGrupo(f.clave, (x) => ({ ...x, bando: c })),
        moverA: [...otros.map((o) => ({ valor: o.id, texto: `→ ${o.nombre}${varios ? L(' (solo este)', ' (только этого)') : ''}` })),
          ...(varios ? otros.map((o) => ({ valor: o.id + '|g', texto: `→ ${o.nombre} ${L('(todo el grupo)', '(всю группу)')}` })) : [])],
        alMover: (v) => { const [destino, todo] = v.split('|'); moverCriaturas(todo ? f.enemigos.map((x) => x.id) : [e.id], destino); } } as Unidad;
    });
  };
  const avisarCambio = (uid: string, quien: string, eA: string[], dA: DetallesEstados, vA: number, eD: string[], dD: DetallesEstados, vD: number) => {
    // El daño a jugadores con Concentrado lo avisa el efecto de arriba (también cuando se lo quitan ellos).
    const n = avisosCambio(quien, { estados: eA, det: dA, vida: vA }, { estados: eD, det: dD, vida: vD }).filter((a) => !(uid.startsWith('pj:') && a.estado === 'concentrado' && vD < vA && estadosEfectivos(eD, dD).includes('concentrado')));
    if (n.length) { const m = n.map((a) => ({ ...a, uid, clave: uid + a.estado + Math.random() })); setAvisosDM((l) => [...l, ...m]); aFlotante(m); }
  };
  const todasUnidades = filas.flatMap((f) => unidades(f).map((u) => ({ u, f })));
  const enVentana = ventana && todasUnidades.find((x) => x.u.id === ventana.id);

  const tirarIniDe = (f: Fila) => f.tipo === 'pj'
    ? tirarD20(`${f.m.pj!.nombre || f.m.alias}: ${L('Iniciativa', 'Инициатива')}`, f.m.pj!.bonoIni, [], (t) => jugador(f.m, { iniciativaActual: t }))
    : tirarD20(`${f.enemigos[0].nombre}: ${L('Iniciativa', 'Инициатива')}`, f.enemigos[0].bonoIni, [], (t) => cambiarGrupo(f.clave, (e) => ({ ...e, ini: t })));
  const ponerIni = (f: Fila, n: number | null) => (f.tipo === 'pj' ? jugador(f.m, { iniciativaActual: n }) : cambiarGrupo(f.clave, (e) => ({ ...e, ini: n })));

  const tarjeta = (f: Fila) => {
    const us = unidades(f);
    const sinIni = f.tipo === 'pj' ? f.m.pj!.iniciativaActual === null || f.m.pj!.iniciativaActual === undefined : !enCombate(f.ini);
    return (
    <li key={f.clave} data-clave={f.clave} className={`fila-combate ${f.tipo} con-color fija ${k.turno === f.clave ? 'turno' : ''}`}
      style={estiloColor(f.tipo === 'grupo' ? colorDe(f.enemigos[0].bando).id : colorPj(f.m.personaje!))}>
      <div className="ini-caja">
        {sinIni
          ? <button className="ini-mini dado" onClick={() => tirarIniDe(f)} title={L('Tirar iniciativa', 'Бросить инициативу')} aria-label={L('Tirar iniciativa', 'Бросить инициативу')}>🎲</button>
          : editIni === f.clave
            ? <input className="ini-mini ini-edit" type="number" inputMode="numeric" autoFocus defaultValue={f.ini ?? 0}
                onBlur={(ev) => { const v = ev.target.value.trim(); ponerIni(f, v === '' ? null : parseInt(v, 10)); setEditIni(null); }}
                onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); if (ev.key === 'Escape') setEditIni(null); }} />
            : <button className="ini-mini" onClick={() => setEditIni(f.clave)} title={L('Cambiar la iniciativa (vacío = sin tirar)', 'Изменить инициативу (пусто = не брошена)')}>{f.ini}</button>}
      </div>
      <div className="combatiente">
        {us.map((u) => <TarjetaComb key={u.id} u={u} abrir={(tipo) => setVentana({ tipo, id: u.id })} />)}
      </div>
    </li>
  ); };

  const nombresComb = todasUnidades.map((x) => x.u.nombre);
  return (
    <CausantesCtx.Provider value={nombresComb}>
    <section className="un-combate">
      <div className="cabecera-combate">
        <div><span className="etq-pequena">{L('Ronda', 'Раунд')}</span> <strong className="ronda">{k.turno ? k.ronda : 0}</strong></div>
        <div className="fila-botones">
          <button className="btn primario" onClick={siguiente}>▶ {k.turno ? L('Siguiente turno', 'Следующий ход') : L('Empezar combate', 'Начать бой')}</button>
          <button className="btn" onClick={tirarEnemigos} disabled={!k.enemigos.some((e) => !enCombate(e.ini))}>🎲 {L('Iniciativa criaturas', 'Инициатива существ')}</button>
          <button className="btn" onClick={tirarJugadores} disabled={!jugadores.some((m) => m.pj!.iniciativaActual === null)}>🎲 {L('Iniciativa personajes', 'Инициатива персонажей')}</button>
        </div>
      </div>
      {avisosDM.length > 0 && (
        <div className="avisos-dm">
          {avisosDM.map((a) => {
            const u = todasUnidades.find((x) => x.u.id === a.uid)?.u;
            const quitarA = () => setAvisosDM((l) => l.filter((x) => x.clave !== a.clave));
            const sinEstado = (id: string, mas: string[] = []) => {
              if (!u) return;
              const d = { ...(u.detalles ?? {}) }; const menos = d[id]?.agot ?? 0; delete d[id];
              u.setEstados([...u.estados.filter((x) => x !== id && !mas.includes(x)), ...mas], Math.max(0, u.agotamiento - menos), d);
            };
            const muerte = (r: 'exito' | 'fallo' | '20' | '1') => {
              if (!u) return;
              const x = tsMuerte(r, u.estados, u.detalles ?? {});
              if (x.pg1) u.setVida(1, u.temp); else u.setEstados(x.estados, u.agotamiento, x.detalles);
              setAvisos((l) => [...l, `${u.nombre}: ${x.texto}`]); quitarA();
            };
            const B = (t: string, fn: () => void, cls = '') => <button key={t} type="button" className={`btn pequeno ${cls}`} onClick={fn}>{t}</button>;
            return (
              <div key={a.clave} className={`aviso-dm ${a.cuando}`}>
                <span className="aviso-dm-texto">{iconoAviso(a.estado)} {a.cuando === 'fin' ? L('Fin de turno', 'Конец хода') : a.cuando === 'ahora' ? L('Ahora', 'Сейчас') : L('Inicio de turno', 'Начало хода')} · {a.texto}</span>
                {u && <span className="aviso-dm-botones">
                  {a.acciones.map((ac) => ac === 'dano' ? B(`🎲 ${a.dano}`, () => tirar(`${u.nombre}: ${a.estado === 'ardiendo' ? L('Ardiendo', 'Горит') : L('Sangrando', 'Кровотечение')}`, a.dano!))
                    : ac === 'apagar' ? B(L('Apagar (queda Derribado)', 'Потушить (сбит с ног)'), () => { sinEstado('ardiendo', u.estados.includes('derribado') ? [] : ['derribado']); quitarA(); })
                    : ac === 'detener' ? B(L('Detener (Medicina CD 17)', 'Остановить (Медицина Сл 17)'), () => { sinEstado('sangrando'); quitarA(); })
                    : ac === 'ts-supera' ? B(L('La supera: quitar', 'Успех: снять'), () => { sinEstado(a.estado); quitarA(); }, 'primario')
                    : ac === 'ts-falla' ? B(L('Falla', 'Провал'), quitarA)
                    : ac === 'muerte-exito' ? B(L('Éxito', 'Успех'), () => muerte('exito'), 'primario')
                    : ac === 'muerte-fallo' ? B(L('Fallo', 'Провал'), () => muerte('fallo'))
                    : ac === 'muerte-20' ? B(L('20: 1 PG', '20: 1 хит'), () => muerte('20'))
                    : B(L('1: dos fallos', '1: два провала'), () => muerte('1')))}
                </span>}
                <button type="button" className="aviso-dm-cerrar" title={L('Quitar aviso', 'Убрать')} onClick={quitarA}>✕</button>
              </div>
            );
          })}
        </div>
      )}
      {avisos.length > 0 && (
        <div className="avisos-combate" role="status">
          {avisos.map((a, i) => <span key={i} className="aviso-fin">⏳ {a}</span>)}
          <button type="button" className="btn pequeno" onClick={() => setAvisos([])}>✕ {L('Vale', 'Ок')}</button>
        </div>
      )}
      <div className="cuerpo-combate">
      <div className="lado-combatientes">
      <div className="lista-combate-scroll">
      <ol className="orden-combate">{filas.map(tarjeta)}</ol>
      {!filas.length && <p className="vacio">{L('Aún no hay nadie en este combate. Añade jugadores y criaturas con el botón «Encuentro».', 'В этом бою пока никого. Добавь игроков и существ кнопкой «Встреча».')}</p>}
      <div className="fila-botones pie-combate">
        <button className="btn primario" onClick={() => setAnadirPj(true)}>⚔️ {L('Encuentro', 'Встреча')}</button>
        <button className="btn" onClick={onBiblioteca}>🐉 {L('Criaturas propias', 'Свои существа')}</button>
        <button className="btn peligro" onClick={() => setTerminando(true)}>{L('Terminar combate', 'Закончить бой')}</button>
      </div>
      </div>
      </div>
      <HistorialTiradas partida={partidaId} pjs={jugadores.map((m) => m.personaje!)} master={tiradasMaster} desde={k.desde} />
      </div>
      {anadirPj && <ModalAnadirJugadores todos={todos} enEste={jugadores.map((m) => m.personaje!)} colorDe={colorPj} nombre={nombre} pestanas={<PestanasEncuentro en="jugadores" ir={() => { setAnadirPj(false); setAnadir(true); }} />} onClose={() => setAnadirPj(false)}
        onAnadir={(ids, colores) => { if (ids.length) mover(ids, k.id); set((x) => ({ ...x, colores: { ...x.colores, ...colores } })); setAnadirPj(false); }} />}
      {terminando && <ModalTerminar nombre={nombre} enemigos={k.enemigos} pjs={jugadores.map((m) => ({ id: m.personaje!, nombre: m.pj!.nombre || m.alias, color: colorPj(m.personaje!) }))} onClose={() => setTerminando(false)} onTerminar={terminar} />}
      {anadir && monstruos && <ModalAnadirEnemigos monstruos={monstruos} pestanas={<PestanasEncuentro en="criaturas" ir={() => { setAnadir(false); setAnadirPj(true); }} />} onClose={() => setAnadir(false)} onAnadir={(es) => { anadirNumerados(es); setAnadir(false); }} onVer={(m) => setFicha({ m, quien: nombreM(m) })} />}
      {ventana && enVentana && (() => { const { u, f } = enVentana; const cerrar = () => setVentana(null);
        if (ventana.tipo === 'vida') return <Modal titulo={<>❤️ {L('Vida', 'Здоровье')} · {u.nombre}</>} onClose={cerrar}>
          <VidaFila pg={u.pg} max={u.max} temp={u.temp} set={u.setVida} />
          <h4 className="titulo-ventana-comb">🧿 {L('Resistencias y vulnerabilidades', 'Сопротивления и уязвимости')}</h4>
          <ListaDefensas lista={u.defensas} />
        </Modal>;
        if (ventana.tipo === 'mana') return <Modal titulo={<>🔷 {L('Maná', 'Мана')} · {u.nombre}</>} onClose={cerrar}>
          {u.pm !== undefined && u.setMana && <ManaFila pm={u.pm} max={u.pmMax ?? 0} set={u.setMana} />}
        </Modal>;
        const opciones = <FranjaColor u={u} cerrar={cerrar} />;
        if (u.m) return <Modal titulo={u.nombre} onClose={() => { cerrar(); onRecargar(); }} clase="ancha ventana-pj" fijo={<>{opciones}<div className="destino-pestanas" ref={setDestinoPestanas} /></>}>
          <Ficha key={u.m.personaje!} id={u.m.personaje!} ajeno={u.m.usuario !== usuarioId} soloPestanas destinoPestanas={destinoPestanas} volverTexto={L('Cerrar', 'Закрыть')} onVolver={() => { cerrar(); onRecargar(); }} />
        </Modal>;
        return <Modal titulo={u.nombre} onClose={cerrar} clase="ancha ventana-criatura" fijo={opciones}>
          <FichaCriatura u={u} tirar={tirar} set={(fn) => cambiarEnemigo(u.e!.id, fn)} />
        </Modal>;
      })()}
      {flotante.length > 0 && <Modal titulo={`🔔 ${L('Avisos', 'Уведомления')}`} onClose={() => setFlotante([])} pie={<button type="button" className="btn primario" onClick={() => setFlotante([])}>{L('Vale', 'Ок')}</button>}>
        <div className="avisos-flotantes">
          {flotante.map((a, i) => <div key={i} className="aviso-dm"><span className="aviso-dm-texto">{a.icono} {a.texto}</span>
            {a.dano && <span className="aviso-dm-botones"><button type="button" className="btn pequeno" onClick={() => tirar(`${a.quien ?? ''}: ${a.estado === 'ardiendo' ? L('Ardiendo', 'Горит') : a.estado === 'sangrando' ? L('Sangrando', 'Кровотечение') : L('Veneno', 'Яд')}`, a.dano!)}>🎲 {a.dano}</button></span>}</div>)}
        </div>
        <p className="nota pequena">{L('Siguen arriba del combate hasta que los quites.', 'Они остаются над боем, пока их не уберёшь.')}</p>
      </Modal>}
      {ficha && <Modal titulo={ficha.quien} onClose={() => setFicha(null)}><BloqueMonstruo m={ficha.m} quien={ficha.quien} tirar={tirar} /></Modal>}
    </section>
    </CausantesCtx.Provider>
  );
}

/** Vida con barra y botones de daño / curación. */
/** Vida con barra, PG temporales y botones de daño / curación. El daño gasta primero los temporales. */
type SetEst = (e: string[], a: number, d: Enemigo['estadosDetalle']) => void;
interface Unidad {
  id: string; nombre: string; ca: number; /** Motivo si un estado cambia la CA («−2 Deslumbrado»). */ caMotivo?: string; pasiva?: number; tamano?: string; pg: number; max: number; temp: number; caido?: boolean; setVida: (pg: number, temp: number) => void; /** Solo los PG temporales (sin tocar los estados). */ setTemp: (n: number) => void;
  pm?: number; pmMax?: number; setMana?: (n: number) => void;
  estados: string[]; agotamiento: number; detalles: Enemigo['estadosDetalle']; setEstados: SetEst;
  defensas: Defensa[]; quitar: () => void; quitarTexto: string;
  /** Jugador (su hoja se abre en ventana) o criatura (y su ficha del bestiario). */ m?: Miembro; e?: Enemigo; mo?: Monstruo;
  color: string; setColor: (c: string) => void; moverA: { valor: string; texto: string }[]; alMover: (v: string) => void;
}

const DANO_EN: Record<string, string> = { acid: 'Ácido', bludgeoning: 'Contundente', cold: 'Frío', fire: 'Fuego', force: 'Fuerza', lightning: 'Relámpago', necrotic: 'Necrótico', piercing: 'Perforante', poison: 'Veneno', psychic: 'Psíquico', radiant: 'Radiante', slashing: 'Cortante', thunder: 'Trueno' };
const ESTADO_EN: Record<string, string> = { blinded: 'Cegado', charmed: 'Hechizado', deafened: 'Ensordecido', exhaustion: 'Agotamiento', frightened: 'Asustado', grappled: 'Agarrado', incapacitated: 'Incapacitado', invisible: 'Invisible', paralyzed: 'Paralizado', petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Derribado', restrained: 'Apresado', stunned: 'Aturdido', unconscious: 'Inconsciente' };
const trDano = (t: string) => (idioma() === 'ru' ? t : DANO_EN[t.toLowerCase()] ?? t);
/** Resistencias, inmunidades y vulnerabilidades de una criatura del bestiario o propia. */
function defensasMonstruo(m: Monstruo): Defensa[] {
  const o = L('Criatura', 'Существо');
  return [
    ...(m.res ?? []).map((t) => ({ tipo: 'resistencia' as const, que: trDano(t), origen: o })),
    ...(m.inm ?? []).map((t) => ({ tipo: 'inmunidad' as const, que: trDano(t), origen: o })),
    ...(m.vul ?? []).map((t) => ({ tipo: 'vulnerabilidad' as const, que: trDano(t), origen: o })),
    ...((m as Monstruo & { inmEst?: string[] }).inmEst ?? []).map((t) => ({ tipo: 'inmunidad' as const, que: `${idioma() === 'ru' ? t : ESTADO_EN[t.toLowerCase()] ?? t} (${L('estado', 'состояние')})`, origen: o })),
  ];
}

/** Tarjeta fija de un combatiente: nombre ⓘ · CA · vida · maná · ✕ (en el ordenador en una línea, en el móvil en filas) y debajo sus estados. */
function TarjetaComb({ u, abrir }: { u: Unidad; abrir: (t: 'vida' | 'mana' | 'ficha') => void }) {
  const pct = (v: number, m: number) => `${m ? Math.max(0, Math.min(100, (100 * v) / m)) : 0}%`;
  const hayEstados = u.estados.length > 0 || u.agotamiento > 0;
  return (
    <div className={`tarjeta-comb ${u.caido ? 'caido' : ''}`}>
      <div className="tc-linea">
        <span className="tc-nombre">
          <button className="btn enlace nombre-comb" onClick={() => abrir('ficha')} title={u.m ? L('Abrir la hoja del personaje', 'Открыть лист персонажа') : L('Abrir la ficha de la criatura', 'Открыть карточку существа')}>{u.nombre}</button>
        </span>
        <span className="tc-cas"><span className="tc-ca" title={L('Clase de armadura', 'Класс доспеха')}>🛡 <span className="tc-etq">{L('CA', 'КД')}</span> <strong>{u.ca}</strong></span>
        {u.pasiva !== undefined && <span className="tc-ca tc-pasiva" title={L('Percepción pasiva', 'Пассивная внимательность')}>👁 <span className="tc-etq-fija">{L('P. pasiva', 'Пасс.')}</span> <strong>{u.pasiva}</strong></span>}
        {u.tamano && <span className="tc-ca tc-tamano" title={L('Tamaño', 'Размер')}>🧍 {u.tamano}</span>}</span>
        <button className="tc-vida" onClick={() => abrir('vida')} title={L('Quitar o curar vida', 'Урон или лечение')}>
          <span className="tc-txt">❤️ <span className="tc-etq">{L('Vida', 'Здоровье')}</span> <strong>{u.pg}</strong>/{u.max}{u.temp > 0 && <small className="temp-num"> +{u.temp}</small>}</span>
          <span className="barra-vida tc-barra con-temp"><span style={{ width: pct(u.pg, u.max) }} />{u.temp > 0 && <span className="temp" style={{ width: pct(u.temp, u.max) }} />}</span>
        </button>
        {u.pm !== undefined && <button className="tc-vida tc-mana" onClick={() => abrir('mana')} title={L('Gastar o devolver maná', 'Потратить или вернуть ману')}>
          <span className="tc-txt">🔷 <span className="tc-etq">{L('Maná', 'Мана')}</span> <strong>{u.pm}</strong>/{u.pmMax}</span>
          <span className="barra-vida tc-barra barra-mana"><span style={{ width: pct(u.pm, u.pmMax ?? 0) }} /></span>
        </button>}
        <button className="quitar-enemigo" title={u.quitarTexto} aria-label={u.quitarTexto} onClick={u.quitar}>✕</button>
      </div>
      {hayEstados && <div className="tc-estados"><ChipsEstados estados={u.estados} agotamiento={u.agotamiento} detalles={u.detalles} quien={u.nombre} modCon={u.m?.pj?.modCon ?? (u.mo ? Math.floor((u.mo.car[2] - 10) / 2) : 0)} temp={{ valor: u.temp, set: u.setTemp }} set={u.setEstados} /></div>}
    </div>
  );
}

function VidaFila({ pg, max, temp, set }: { pg: number; max: number; temp: number; set: (pg: number, temp: number) => void }) {
  const [n, setN] = useState(0);
  const [editTemp, setEditTemp] = useState(false);
  const danar = () => { const t = Math.min(temp, n); set(Math.max(0, pg - (n - t)), temp - t); setN(0); };
  return (
    <div className="vida-fila">
      <span className="vida-num">❤️ <Numero className="pg-editable" valor={pg} min={0} max={max} ancho={64} set={(x) => set(x, temp)} />/{max}</span>
      <div className="barra-vida mini con-temp">
        <div style={{ width: `${max ? Math.max(0, Math.min(100, (100 * pg) / max)) : 0}%` }} />
        {temp > 0 && <div className="temp" style={{ width: `${max ? Math.min(100, (100 * temp) / max) : 0}%` }} />}
      </div>
      <button className="btn peligro pequeno" disabled={!n} onClick={danar} title={L('Daño', 'Урон')}>−</button>
      <Numero valor={n} min={0} ancho={56} set={setN} />
      <button className="btn primario pequeno" disabled={!n} onClick={() => { set(Math.min(max, pg + n), temp); setN(0); }} title={L('Curar', 'Лечение')}>+</button>
      <span className="temp-fila">
        {editTemp
          ? <><span>🛡️ {L('PG temporales', 'Временные хиты')}:</span> <Numero valor={temp} min={0} ancho={56} set={(t) => set(pg, t)} /> <button className="btn enlace pequeno" onClick={() => setEditTemp(false)}>✓</button></>
          : <button className={`chip-temp ${temp > 0 ? 'hay' : ''}`} onClick={() => setEditTemp(true)}>{temp > 0 ? `+${temp} ${L('temp.', 'врем.')}` : `＋ ${L('PG temporales', 'Временные хиты')}`}</button>}
      </span>
    </div>
  );
}

/** Maná del jugador: gastar o recuperar. */
function ManaFila({ pm, max, set }: { pm: number; max: number; set: (n: number) => void }) {
  const [n, setN] = useState(0);
  return (
    <div className="vida-fila mana-fila">
      <span className="vida-num">🔷 <strong>{pm}</strong>/{max}</span>
      <div className="barra-vida mini barra-mana"><div style={{ width: `${max ? Math.max(0, Math.min(100, (100 * pm) / max)) : 0}%` }} /></div>
      <button className="btn peligro pequeno" disabled={!n} onClick={() => { set(Math.max(0, pm - n)); setN(0); }} title={L('Quitar maná', 'Убрать ману')}>−</button>
      <Numero valor={n} min={0} ancho={56} set={setN} />
      <button className="btn primario pequeno" disabled={!n} onClick={() => { set(Math.min(max, pm + n)); setN(0); }} title={L('Devolver maná', 'Вернуть ману')}>+</button>
    </div>
  );
}

/** Pestañas del «Encuentro»: jugadores o criaturas (aliados y enemigos). */
function PestanasEncuentro({ en, ir }: { en: 'jugadores' | 'criaturas'; ir: () => void }) {
  return (
    <div className="segmentado vista-partida">
      <button type="button" className={en === 'jugadores' ? 'activo' : ''} onClick={en === 'jugadores' ? undefined : ir}>👥 {L('Jugadores', 'Игроки')}</button>
      <button type="button" className={en === 'criaturas' ? 'activo' : ''} onClick={en === 'criaturas' ? undefined : ir}>🐉 {L('Criaturas', 'Существа')}</button>
    </div>
  );
}

/** Elegir qué jugadores entran en este combate (los que estén en otro se mueven aquí) y el color de bando de cada uno. */
function ModalAnadirJugadores({ todos, enEste, colorDe: colorIni, nombre, pestanas, onClose, onAnadir }: { todos: { m: Miembro; en: string | null }[]; enEste: string[]; colorDe: (pj: string) => string; nombre: string; pestanas: React.ReactNode; onClose: () => void; onAnadir: (ids: string[], colores: Record<string, string>) => void }) {
  const libres = todos.filter((x) => !enEste.includes(x.m.personaje!));
  const [sel, setSel] = useState<string[]>(() => libres.filter((x) => !x.en).map((x) => x.m.personaje!));
  const [colores, setColores] = useState<Record<string, string>>(() => Object.fromEntries(todos.map((x) => [x.m.personaje!, colorIni(x.m.personaje!)])));
  const cambiar = (id: string) => setSel((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const cambiados = todos.some((x) => colores[x.m.personaje!] !== colorIni(x.m.personaje!));
  return (
    <Modal titulo={L(`Encuentro: ${nombre}`, `Встреча: ${nombre}`)} onClose={onClose}
      pie={<>{libres.length > 0 && <button className="btn" onClick={() => setSel(sel.length === libres.length ? [] : libres.map((x) => x.m.personaje!))}>{sel.length === libres.length ? L('Ninguno', 'Никого') : L('Todos', 'Все')}</button>}
        <button className="btn primario" disabled={!sel.length && !cambiados} onClick={() => onAnadir(sel, colores)}>{sel.length ? `${L('Añadir', 'Добавить')} (${sel.length})` : L('Guardar colores', 'Сохранить цвета')}</button></>}>
      {pestanas}
      <p className="nota">{L('Toca el círculo para cambiar el color de bando (por ejemplo, si un jugador traiciona al grupo).', 'Нажми на кружок, чтобы сменить цвет стороны (например, если игрок предал отряд).')}</p>
      {todos.length === 0 ? <p className="nota">{L('Aún no hay jugadores con personaje en la partida.', 'В партии пока нет игроков с персонажами.')}</p> : (
        <ul className="lista-anadir-pj">
          {todos.map(({ m, en }) => {
            const ya = enEste.includes(m.personaje!);
            return (
              <li key={m.personaje} style={estiloColor(colores[m.personaje!])} className="con-color">
                <ChipColor valor={colores[m.personaje!]} set={(c) => setColores({ ...colores, [m.personaje!]: c })} />
                <label className="interruptor"><input type="checkbox" disabled={ya} checked={ya || sel.includes(m.personaje!)} onChange={() => cambiar(m.personaje!)} />
                  <span><strong>{m.pj!.nombre || m.alias}</strong> <small>@{m.alias} · ❤️ {m.pj!.pg.actual}/{m.pj!.pg.max}{ya ? ` · ${L('ya está en este combate', 'уже в этом бою')}` : en ? ` · ${L('ahora en', 'сейчас в')} «${en}»` : ''}</small></span></label>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

/** Al terminar: elegir qué colores salen del combate (sus criaturas se quitan y sus jugadores salen). */
function ModalTerminar({ nombre, enemigos, pjs, onClose, onTerminar }: { nombre: string; enemigos: Enemigo[]; pjs: { id: string; nombre: string; color: string }[]; onClose: () => void; onTerminar: (quitar: string[]) => void }) {
  const grupos = COLORES.map((c) => ({ c, cri: enemigos.filter((e) => colorDe(e.bando).id === c.id), pj: pjs.filter((p) => p.color === c.id) })).filter((g) => g.cri.length || g.pj.length);
  const [quitar, setQuitar] = useState<string[]>(() => grupos.filter((g) => g.cri.length && !g.pj.length).map((g) => g.c.id));
  const cambiar = (id: string) => setQuitar((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  return (
    <Modal titulo={L(`Terminar «${nombre}»`, `Закончить «${nombre}»`)} onClose={onClose}
      pie={<><button className="btn" onClick={onClose}>{L('Cancelar', 'Отмена')}</button><button className="btn peligro" onClick={() => onTerminar(quitar)}>{L('Terminar combate', 'Закончить бой')}</button></>}>
      <p>{L('¿Qué colores quitas del combate? Las criaturas marcadas se eliminan y los jugadores marcados salen del combate. Los demás se quedan, sin iniciativa.', 'Какие цвета убрать из боя? Отмеченные существа удаляются, отмеченные игроки выходят из боя. Остальные остаются, без инициативы.')}</p>
      {grupos.length === 0 ? <p className="nota">{L('No hay nadie en este combate.', 'В этом бою никого нет.')}</p> : (
        <ul className="lista-terminar">
          {grupos.map((g) => (
            <li key={g.c.id} className="con-color" style={estiloColor(g.c.id)}>
              <label className="interruptor"><input type="checkbox" checked={quitar.includes(g.c.id)} onChange={() => cambiar(g.c.id)} />
                <span className="punto-color fijo" />
                <span>{[...g.pj.map((p) => `👤 ${p.nombre}`), ...g.cri.map((e) => `${e.pg <= 0 ? '💀' : '🐾'} ${e.nombre}`)].join(' · ')}</span></label>
            </li>
          ))}
        </ul>
      )}
      <p className="nota">{L('Siempre se reinician la ronda, los turnos, la iniciativa y el historial de tiradas.', 'Раунд, ходы, инициатива и история бросков всегда сбрасываются.')}</p>
    </Modal>
  );
}

/** PG de una criatura según sus dados de golpe: media, tirados o máximos. */
export function pgSegun(dg: string | undefined, media: number, modo: 'media' | 'tirar' | 'max') {
  const m = (dg ?? '').replace(/\s/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m || modo === 'media') return media;
  const n = Number(m[1]), caras = Number(m[2]), b = Number(m[3] ?? 0);
  if (modo === 'max') return Math.max(1, n * caras + b);
  let t = b; for (let i = 0; i < n; i++) t += 1 + Math.floor(Math.random() * caras);
  return Math.max(1, t);
}

/** Tamaños posibles de una criatura («Mediano o pequeño» → Mediano, Pequeño). */
function tamanosDe(m: Monstruo): string[] {
  const t = idioma() === 'ru' ? m.tam[1] : m.tam[0];
  return t.split(/ o | или /).map((x) => x.trim()).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1));
}

function ModalAnadirEnemigos({ monstruos, pestanas, onClose, onAnadir, onVer }: { monstruos: Monstruo[]; pestanas: React.ReactNode; onClose: () => void; onAnadir: (es: Enemigo[]) => void; onVer: (m: Monstruo) => void }) {
  const [q, setQ] = useState('');
  const [color, setColor] = useState(COLOR_CRIATURA);
  const [sel, setSel] = useState<Monstruo | null>(null);
  const [cant, setCant] = useState(1);
  const [grupo, setGrupo] = useState(true);
  const [modoPg, setModoPg] = useState<'media' | 'tirar' | 'max'>('media');
  const [tamSel, setTamSel] = useState(0);
  const tams = sel ? tamanosDe(sel) : [];
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return monstruos.filter((m) => !t || [m.es, m.ru, m.en].some((s) => s.toLowerCase().includes(t)))
      .sort((a, b) => Number(!!b.propia) - Number(!!a.propia) || a.vd - b.vd || nombreM(a).localeCompare(nombreM(b)));
  }, [q, monstruos]);
  const crear = (base: Monstruo) => {
    const g = cant > 1 && grupo ? uid() : null;
    return Array.from({ length: cant }, (_, i) => {
      const pg = pgSegun(base.dg, base.pg, modoPg);
      return { id: uid(), monstruo: base.id, nombre: cant > 1 ? `${nombreM(base)} ${i + 1}` : nombreM(base), grupo: g, ini: null, bonoIni: mod(base.car[1]), pg, pgMax: pg, temp: 0, ca: base.ca, estados: [], bando: color, ...(tamanosDe(base).length > 1 ? { tamano: tamanosDe(base)[tamSel] ?? tamanosDe(base)[0] } : {}) } as Enemigo;
    });
  };
  return (
    <Modal titulo={L('Encuentro', 'Встреча')} onClose={onClose}
      pie={<>
        <span className="contador-enemigos">× <Numero valor={cant} min={1} max={30} ancho={56} set={setCant} /></span>
        <button className="btn primario" disabled={!sel} onClick={() => sel && onAnadir(crear(sel))}>{L('Añadir', 'Добавить')}</button>
      </>}>
      {pestanas}
      <p className="etq-pequena">{L('Color de bando', 'Цвет стороны')}</p>
      <SelectorColor valor={color} set={setColor} />
      <input className="campo" autoFocus placeholder={L('Buscar: goblin, lobo, dragón…', 'Поиск: гоблин, волк, дракон…')} value={q} onChange={(e) => { setQ(e.target.value); setSel(null); }} />
      <p className="nota">{L(`${lista.length} de ${monstruos.length} criaturas`, `${lista.length} из ${monstruos.length} существ`)}</p>
      <ul className="lista-monstruos">
        {lista.map((m) => (
          <li key={m.id} className={sel?.id === m.id ? 'sel' : ''}>
            <button type="button" onClick={() => { setSel(m); setTamSel(0); }}>
              <strong>{m.propia ? '⭐ ' : ''}{nombreM(m)}</strong>
              <small>{L('VD', 'ПО')} {vdTexto(m.vd)} · 🛡 {m.ca} · ❤️ {m.pg} · {idioma() === 'ru' ? m.tipo[1] : m.tipo[0]}{m.propia ? ` · ${L('de esta partida', 'из этой партии')}` : ''}</small>
            </button>
            <button type="button" className="btn enlace" onClick={() => onVer(m)}>ⓘ</button>
          </li>
        ))}
      </ul>
      {tams.length > 1 && <>
        <p className="etq-pequena">🧍 {L('Tamaño', 'Размер')}</p>
        <div className="segmentado modo-pg">
          {tams.map((t, i) => <button key={t} type="button" className={tamSel === i ? 'activo' : ''} onClick={() => setTamSel(i)}>{t}</button>)}
        </div>
      </>}
      <label className="interruptor"><input type="checkbox" checked={grupo} onChange={(e) => setGrupo(e.target.checked)} /> {L('Grupo: una sola iniciativa para todos', 'Группа: одна инициатива на всех')}</label>
      <p className="etq-pequena">{L('Puntos de golpe', 'Хиты')}</p>
      <div className="segmentado modo-pg">
        {([['media', L('Media', 'Среднее')], ['tirar', L('Tirar cada uno', 'Бросить каждому')], ['max', L('Máximos', 'Максимум')]] as const).map(([v, t]) => (
          <button key={v} type="button" className={modoPg === v ? 'activo' : ''} onClick={() => setModoPg(v)}>{t}</button>
        ))}
      </div>
      {sel && <p className="nota">{sel.dg ? `${nombreM(sel)}: ${sel.dg} → ${modoPg === 'media' ? sel.pg : modoPg === 'max' ? pgSegun(sel.dg, sel.pg, 'max') : L('al azar', 'случайно')}` : ''}</p>}
    </Modal>
  );
}

/** Ficha completa de un monstruo (los textos de acciones están en inglés, del SRD 5.2). */
export function BloqueMonstruo({ m, tirar, quien, avisos }: { m: Monstruo; tirar?: (etq: string, formula: string) => unknown; quien?: string; avisos?: string[] }) {
  const ru = idioma() === 'ru';
  const lista = (t: string, xs: Accion[]) => xs.length > 0 && (
    <section className="bm-seccion"><h4>{t}</h4>{xs.map((a, i) => <p key={i}><strong>{a.n}.</strong> {a.d}</p>)}</section>
  );
  return (
    <div className="bloque-monstruo">
      <p className="nota">{ru ? m.tam[1] : m.tam[0]} {ru ? m.tipo[1] : m.tipo[0]} · {m.en}</p>
      <div className="bm-linea">
        <span>🛡 {L('CA', 'КД')} <strong>{m.ca}</strong></span>
        <span>❤️ {L('PG', 'Хиты')} <strong>{m.pg}</strong> ({m.dg})</span>
        <span>{L('VD', 'ПО')} <strong>{vdTexto(m.vd)}</strong> ({m.px} {L('PX', 'опыта')})</span>
        <span>{L('Velocidad', 'Скорость')}: {Object.entries(m.vel).map(([k, v]) => `${(VEL[k]?.[ru ? 1 : 0] ?? k)} ${pies(v)}`.trim()).join(', ')}</span>
      </div>
      {m.atq && m.atq.length > 0 && (
        <section className="bm-seccion bm-ataques"><h4>⚔️ {L('Ataques (pulsa para tirar)', 'Атаки (нажми, чтобы бросить)')}</h4><AtaquesMonstruo m={m} quien={quien ?? nombreM(m)} avisos={avisos} /></section>
      )}
      <div className="bm-car">
        {m.car.map((v, i) => (
          <button key={i} type="button" onClick={() => tirar?.(`${ATR()[i]} — ${nombreM(m)}`, `1d20${signo(mod(v))}`)}>
            <small>{ATR()[i]}</small><strong>{v}</strong><span>{signo(mod(v))}</span>
          </button>
        ))}
      </div>
      {m.salv?.some((v) => v !== null) && (
        <div className="bm-tiradas"><span className="etq-pequena">{L('Salvaciones', 'Спасброски')}</span>
          {m.salv.map((v, i) => v === null ? null : <button key={i} type="button" className="btn pequeno" onClick={() => tirar?.(`${quien ?? nombreM(m)}: ${L('salvación', 'спасбросок')} ${ATR()[i]}`, `1d20${signo(v)}`)}>{ATR()[i]} {signo(v)}</button>)}
        </div>
      )}
      {m.hab && m.hab.length > 0 && (
        <div className="bm-tiradas"><span className="etq-pequena">{L('Habilidades', 'Навыки')}</span>
          {m.hab.map((h) => { const n = HABILIDADES.find((x) => x.id === h.id)?.nombre ?? h.id; return <button key={h.id} type="button" className="btn pequeno" onClick={() => tirar?.(`${quien ?? nombreM(m)}: ${n}`, `1d20${signo(h.v)}`)}>{n} {signo(h.v)}</button>; })}
        </div>
      )}
      <p className="nota">
        {Object.entries(m.sentidos).map(([k, v]) => `${SENT[k]?.[ru ? 1 : 0] ?? k} ${pies(v)}`).join(' · ')}
        {m.idiomas && <><br />{L('Idiomas', 'Языки')}: {m.idiomas}</>}
        {m.res.length > 0 && <><br />{L('Resistencias', 'Сопротивления')}: {m.res.join(', ')}</>}
        {m.inm.length > 0 && <><br />{L('Inmunidades', 'Иммунитеты')}: {m.inm.join(', ')}</>}
        {m.vul.length > 0 && <><br />{L('Vulnerabilidades', 'Уязвимости')}: {m.vul.join(', ')}</>}
        {m.inmEst.length > 0 && <><br />{L('Inmune a estados', 'Иммунитет к состояниям')}: {m.inmEst.join(', ')}</>}
      </p>
      {lista(L('Rasgos', 'Особенности'), m.rasgos)}
      {lista(L('Acciones', 'Действия'), m.acciones)}
      {lista(L('Acciones adicionales', 'Бонусные действия'), m.adicionales)}
      {lista(L('Reacciones', 'Реакции'), m.reacciones)}
      {lista(L('Acciones legendarias', 'Легендарные действия'), m.legendarias)}
    </div>
  );
}

/** Franja de arriba de la ventana de un combatiente, del color de su bando: al tocarla se elige el color (y se puede mover a otro combate). */
function FranjaColor({ u, cerrar }: { u: Unidad; cerrar: () => void }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <div className="franja-color" style={estiloColor(u.color)}>
      <button type="button" className="franja-color-boton" onClick={() => setAbierta(!abierta)} aria-expanded={abierta}>
        🎨 {L('Color', 'Цвет')}: {L(colorDe(u.color).es, colorDe(u.color).ru)} <span className="flecha">{abierta ? '▴' : '▾'}</span>
      </button>
      {abierta && <div className="franja-color-menu">
        <SelectorColor valor={u.color} set={(c) => { u.setColor(c); setAbierta(false); }} />
        {u.moverA.length > 0 && <select className="campo mover-pj" value="" onChange={(ev) => { const v = ev.target.value; if (v) { u.alMover(v); cerrar(); } }}>
          <option value="">➡️ {L('Mover a otro combate…', 'Перенести в другой бой…')}</option>
          {u.moverA.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
        </select>}
      </div>}
    </div>
  );
}

/** La criatura con los efectos del máster: características, salvaciones y habilidades cambiadas. */
function conEfectos(m: Monstruo, efs: EfectoCar[] = []): Monstruo {
  if (!efs.length) return m;
  const car = m.car.map((v, i) => Math.max(1, Math.min(30, v + efs.filter((e) => !e.hab && e.atributo === ATRIBUTOS[i]).reduce((s, e) => s + e.valor, 0))));
  const dMod = (i: number) => mod(car[i]) - mod(m.car[i]);
  const salv = m.salv?.map((v, i) => (v === null ? null : v + dMod(i)));
  const hab = (m.hab ?? []).map((h) => { const d = HABILIDADES.find((x) => x.id === h.id); const i = d ? ATRIBUTOS.indexOf(d.atributo) : -1; return { ...h, v: h.v + (i >= 0 ? dMod(i) : 0) }; });
  for (const e of efs.filter((x) => x.hab)) {
    const h = hab.find((x) => x.id === e.hab);
    if (h) h.v += e.valor;
    else hab.push({ id: e.hab!, v: mod(car[ATRIBUTOS.indexOf(e.atributo)]) + e.valor });
  }
  return { ...m, car, salv, hab };
}

/** Ventana de una criatura: lo mismo que la de un jugador (vida, estados, resistencias, efectos) y toda su ficha. */
function FichaCriatura({ u, tirar, set }: { u: Unidad; tirar: (etq: string, formula: string) => unknown; set: (f: (e: Enemigo) => Enemigo) => void }) {
  const [cant, setCant] = useState(0);
  const e = u.e!;
  const danar = (n: number) => { const t = Math.min(u.temp, n); u.setVida(Math.max(0, u.pg - (n - t)), u.temp - t); };
  return (
    <div className="tab ficha-criatura">
      <div className="fila-3-tarjetas">
        <Seccion titulo={L('PG (vida)', 'Хиты')} className="pg">
          <div className="pg-actual"><Numero className="valor-grande pg-editable" valor={u.pg} min={0} max={u.max} ancho={84} set={(n) => u.setVida(Math.min(n, u.max), u.temp)} /><span className="de">/ {u.max}</span></div>
          <div className="barra-vida"><div style={{ width: `${u.max ? Math.max(0, Math.min(100, (u.pg / u.max) * 100)) : 0}%` }} /></div>
          <MasMenos n={cant} setN={setCant} menos={() => danar(cant)} mas={() => u.setVida(Math.min(u.max, u.pg + cant), u.temp)} tMenos={L('Daño', 'Урон')} tMas={L('Curar', 'Лечение')} />
          <p className="nota">{L('Temporales', 'Временные')}: <Numero valor={u.temp} min={0} ancho={60} set={(n) => u.setVida(u.pg, n)} /></p>
        </Seccion>
        <Seccion titulo={L('Estados', 'Состояния')}>
          <ChipsEstados estados={u.estados} agotamiento={u.agotamiento} detalles={u.detalles} quien={u.nombre} modCon={u.m?.pj?.modCon ?? (u.mo ? Math.floor((u.mo.car[2] - 10) / 2) : 0)} temp={{ valor: u.temp, set: u.setTemp }} vacio set={u.setEstados} />
        </Seccion>
      </div>
      {u.mo
        ? <Seccion titulo={L('Ficha de la criatura', 'Карточка существа')}><BloqueMonstruo m={conEfectos(u.mo, e.efectos)} quien={u.nombre} tirar={tirar} avisos={avisosEstados(L, e.estados, e.estadosDetalle ?? {}, 'ataque', null)} /></Seccion>
        : <p className="nota">{L('Esta criatura no tiene ficha (se añadió a mano).', 'У этого существа нет карточки (добавлено вручную).')}</p>}
    </div>
  );
}
