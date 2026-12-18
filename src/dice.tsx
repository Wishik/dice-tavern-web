import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { conSigno, parseFormula, textoMod } from './rules';
import { L } from './i18n';
import { registrarTirada } from './tiradasPartida';

export type Modo = 'normal' | 'ventaja' | 'desventaja';
/** Tiradas que el máster ve en el historial de la partida: combate, salvaciones y habilidades. */
export type TipoTirada = 'combate' | 'salvacion' | 'habilidad';
export interface Tirada {
  id: number;
  etiqueta: string;
  formula: string;
  dados: { caras: number; valor: number; descartado?: boolean }[];
  mod: number;
  total: number;
  modo: Modo;
  critico?: 'exito' | 'fallo';
  hora: number;
  tipo?: TipoTirada;
  /** Daño separado por tipo (Perforante 7, Fuego 4…), si la tirada lo trae. */
  porTipo?: { tipo: string; total: number }[];
}
/** Parte de una tirada de daño con su tipo. */
export interface ParteDano { formula: string; tipo: string }

/** Quien quiera enterarse de cada tirada (el combate del máster apunta las de los enemigos). */
const oyentes = new Set<(t: Tirada) => void>();
export const escucharTiradas = (f: (t: Tirada) => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

interface Ctx {
  /** Con `partes`, cada parte se tira por separado y el resultado enseña el daño por tipo (la fórmula es la suma). */
  tirar: (etiqueta: string, formula: string, modo?: Modo, tipo?: TipoTirada, partes?: ParteDano[]) => Tirada | null;
  /** `avisos`: motivos de ventaja/desventaja que se muestran antes de tirar. */
  tirarD20: (etiqueta: string, mod: number | string, avisos?: string[], alTirar?: (total: number, t: Tirada) => void, tipo?: TipoTirada, /** Motivo por el que no se puede tirar con ventaja (y la normal pide confirmación), p. ej. arma pesada sin FUE 13. */ limite?: string) => void;
  historial: Tirada[];
  limpiar: () => void;
  /** Hace `f` cuando se cierre el resultado de la tirada que se está viendo. */
  trasCerrar: (f: () => void) => void;
}
export const DiceCtx = createContext<Ctx | null>(null);
/** Penalizador a todas las tiradas de d20 del personaje que se está viendo (agotamiento: −2 por nivel). Lo pone la Ficha. */
export const PenalD20Ctx = createContext<{ n: number; motivo: string }>({ n: 0, motivo: '' });
export const useDados = () => {
  const c = useContext(DiceCtx)!;
  const pen = useContext(PenalD20Ctx);
  if (!pen.n) return c;
  return { ...c, tirarD20: ((etiqueta, mod, avisos = [], ...rest) => c.tirarD20(etiqueta, typeof mod === 'number' ? mod - pen.n : `${mod}-${pen.n}`, [...avisos, pen.motivo], ...rest)) as Ctx['tirarD20'] };
};

const d = (caras: number) => 1 + Math.floor(Math.random() * caras);
let contador = 0;

export function DiceProvider({ children }: { children: ReactNode }) {
  const [historial, setHistorial] = useState<Tirada[]>([]);
  const [actual, setActual] = useState<Tirada | null>(null);
  const alCerrar = useRef<(() => void) | null>(null);
  const trasCerrar = useCallback((f: () => void) => { alCerrar.current = f; }, []);
  const [pendiente, setPendiente] = useState<{ etiqueta: string; mod: number | string; avisos: string[]; alTirar?: (total: number, t: Tirada) => void; tipo?: TipoTirada; limite?: string } | null>(null);

  const tirar = useCallback((etiqueta: string, formula: string, modo: Modo = 'normal', tipo?: TipoTirada, partes?: ParteDano[]) => {
    const lista = partes?.length ? partes.map((x) => ({ ...x, f: parseFormula(x.formula) })) : [{ formula, tipo: '', f: parseFormula(formula) }];
    if (lista.some((x) => !x.f)) return null;
    const dados: Tirada['dados'] = [];
    let modTotal = 0;
    const porTipoMapa = new Map<string, number>();
    for (const parte of lista) {
      const f = parte.f!;
      let suma = f.mod;
      for (const g of f.dados) {
        const n = Math.abs(g.n);
        if (g.caras === 20 && n === 1 && modo !== 'normal') {
          const a = d(20), b = d(20);
          const keepA = modo === 'ventaja' ? a >= b : a <= b;
          dados.push({ caras: 20, valor: a, descartado: !keepA }, { caras: 20, valor: b, descartado: keepA });
          suma += keepA ? a : b;
        } else for (let i = 0; i < n; i++) { const v = d(g.caras) * Math.sign(g.n); dados.push({ caras: g.caras, valor: v }); suma += v; }
      }
      modTotal += f.mod;
      porTipoMapa.set(parte.tipo, (porTipoMapa.get(parte.tipo) ?? 0) + suma);
    }
    const f = { mod: modTotal, dados: lista.flatMap((x) => x.f!.dados) };
    const total = dados.filter((x) => !x.descartado).reduce((s, x) => s + x.valor, 0) + f.mod;
    const porTipo = partes?.length && partes.some((x) => x.tipo) ? [...porTipoMapa].map(([t, n]) => ({ tipo: t || L('Sin tipo', 'Без типа'), total: n })) : undefined;
    const d20 = dados.find((x) => x.caras === 20 && !x.descartado);
    const t: Tirada = { id: ++contador, etiqueta, formula, dados, mod: f.mod, total, modo, hora: Date.now(), tipo, porTipo,
      critico: d20 && f.dados.length === 1 ? (d20.valor === 20 ? 'exito' : d20.valor === 1 ? 'fallo' : undefined) : undefined };
    setHistorial((h) => [t, ...h].slice(0, 50));
    setActual(t);
    if (tipo) registrarTirada(t);
    oyentes.forEach((o) => o(t));
    return t;
  }, []);

  const tirarD20 = useCallback((etiqueta: string, mod: number | string, avisos: string[] = [], alTirar?: (total: number, t: Tirada) => void, tipo?: TipoTirada, limite?: string) => setPendiente({ etiqueta, mod, avisos, alTirar, tipo, limite }), []);
  const hayV = !!pendiente?.avisos.some((a) => /^(ventaja|преимущество)/i.test(a));
  const hayD = !!pendiente?.avisos.some((a) => /^(desventaja|помеха)/i.test(a));
  const anulan = hayV && hayD;
  // Fallo automático por un estado (Paralizado…): no se tira, solo se avisa (Катя, 18-dic).
  const falloAuto = pendiente?.avisos.find((a) => /^(fallo automático|автоматический провал)/i.test(a));

  return (
    <DiceCtx.Provider value={{ tirar, tirarD20, historial, limpiar: () => setHistorial([]), trasCerrar }}>
      {children}
      {pendiente && (
        <div className="modal-fondo" onClick={() => setPendiente(null)}>
          <div className="modal elegir-modo" onClick={(e) => e.stopPropagation()}>
            <h3>{pendiente.etiqueta}</h3>
            <p className="formula-grande">1d20 {textoMod(pendiente.mod)}</p>
            {pendiente.avisos.map((a, i) => <p key={i} className="aviso-tirada">⚠️ {a}</p>)}
            {anulan && <p className="aviso-tirada">⚖️ {L('Hay ventaja y desventaja a la vez: se anulan y la tirada sería normal. Puedes elegir cualquiera.', 'Есть и преимущество, и помеха: они отменяются, бросок обычный. Можно выбрать любой.')}</p>}
            {pendiente.limite && <p className="aviso-tirada">⚠️ {pendiente.limite} {L('No puedes atacar con ventaja.', 'Атаковать с преимуществом нельзя.')}</p>}
            {falloAuto ? <div className="fila-botones"><button className="btn primario" onClick={() => setPendiente(null)}>{L('Vale', 'Ок')}</button></div> :
            <div className="fila-botones">
              {(['desventaja', 'normal', 'ventaja'] as Modo[]).map((m) => (
                <button key={m} disabled={m === 'ventaja' && !!pendiente.limite} className={`btn modo-${m}${m === 'normal' ? ' primario' : ''}${(m === 'normal' ? anulan : !anulan && (m === 'ventaja' ? hayV : hayD)) ? ' sugerido' : ''}`}
                  onClick={() => { if (m === 'normal' && pendiente.limite && !confirm(L(`¿Deseas atacar normalmente? ${pendiente.limite}`, `Атаковать обычно? ${pendiente.limite}`))) return; const t = tirar(pendiente.etiqueta, `1d20${typeof pendiente.mod === 'number' ? conSigno(pendiente.mod) : pendiente.mod}`, m, pendiente.tipo); if (t) pendiente.alTirar?.(t.total, t); setPendiente(null); }}>
                  {m === 'normal' ? L('Normal', 'Обычно') : m === 'ventaja' ? L('Ventaja', 'Преимущество') : L('Desventaja', 'Помеха')}
                </button>
              ))}
            </div>}
          </div>
        </div>
      )}
      {actual && <ResultadoTirada t={actual} onClose={() => { setActual(null); const f = alCerrar.current; alCerrar.current = null; f?.(); }} />}
    </DiceCtx.Provider>
  );
}

function ResultadoTirada({ t, onClose }: { t: Tirada; onClose: () => void }) {
  const [rodando, setRodando] = useState(true);
  const [mostrado, setMostrado] = useState(0);
  const timer = useRef<number>();
  useEffect(() => {
    setRodando(true);
    const max = Math.max(...t.dados.map((x) => x.caras), 6);
    const iv = window.setInterval(() => setMostrado(d(max)), 55);
    timer.current = window.setTimeout(() => { clearInterval(iv); setRodando(false); }, 650);
    return () => { clearInterval(iv); clearTimeout(timer.current); };
  }, [t]);
  return (
    <div className="modal-fondo" onClick={onClose}>
      <div className={`modal resultado ${!rodando && t.critico ? 'critico-' + t.critico : ''}`} onClick={onClose}>
        <div className="resultado-etiqueta">{t.etiqueta}</div>
        <div className={`dado-grande ${rodando ? 'rodando' : ''}`}><span>{rodando ? mostrado : t.total}</span></div>
        {!rodando && (
          <>
            <div className="desglose">
              {t.dados.map((x, i) => <span key={i} className={`chip-dado ${x.descartado ? 'descartado' : ''}`}>d{x.caras}: {x.valor}</span>)}
              {t.mod !== 0 && <span className="chip-dado mod">{conSigno(t.mod)}</span>}
            </div>
            {t.porTipo && <div className="dano-por-tipo">{t.porTipo.map((x) => <span key={x.tipo}><strong>{x.total}</strong> {x.tipo.toLowerCase()}</span>)}</div>}
            {t.modo !== 'normal' && <div className="nota">{t.modo === 'ventaja' ? L('Con ventaja', 'С преимуществом') : L('Con desventaja', 'С помехой')}</div>}
            {t.critico === 'exito' && <div className="critico-texto">{L('¡CRÍTICO!', 'КРИТ!')}</div>}
            {t.critico === 'fallo' && <div className="critico-texto">{L('Pifia…', 'Провал…')}</div>}
          </>
        )}
        <div className="nota pequena">{L('Toca para cerrar', 'Нажми, чтобы закрыть')}</div>
      </div>
    </div>
  );
}

const CARAS = [4, 6, 8, 10, 12, 20, 100];
export function PanelDados() {
  const { tirar, historial, limpiar } = useDados();
  const [cant, setCant] = useState(1);
  const [mod, setMod] = useState(0);
  const [modo, setModo] = useState<Modo>('normal');
  return (
    <div className="panel-dados">
      <div className="tarjeta">
        <h2 className="titulo-seccion">{L('Mesa de dados', 'Стол для кубиков')}</h2>
        <div className="rejilla-dados">
          {CARAS.map((c) => (
            <button key={c} className="boton-dado" onClick={() => tirar(`${cant}d${c}${mod ? conSigno(mod) : ''}`, `${cant}d${c}${mod ? conSigno(mod) : ''}`, c === 20 && cant === 1 ? modo : 'normal')}>
              <DadoIcono caras={c} /><span>d{c}</span>
            </button>
          ))}
        </div>
        <div className="fila-controles">
          <label>{L('Cantidad', 'Сколько')} <Contador valor={cant} set={setCant} min={1} max={20} /></label>
          <label>{L('Modificador', 'Модификатор')} <Contador valor={mod} set={setMod} min={-20} max={20} signo /></label>
        </div>
        <div className="segmentado">
          {(['desventaja', 'normal', 'ventaja'] as Modo[]).map((m) => (
            <button key={m} className={`modo-${m}${modo === m ? ' activo' : ''}`} onClick={() => setModo(m)}>{m === 'normal' ? L('Normal', 'Обычно') : m === 'ventaja' ? L('Ventaja', 'Преимущество') : L('Desventaja', 'Помеха')}</button>
          ))}
        </div>
        <p className="nota pequena">{L('Ventaja y desventaja se aplican a 1d20.', 'Преимущество и помеха действуют на 1d20.')}</p>
      </div>
      <div className="tarjeta">
        <div className="cabecera-fila"><h3>{L('Historial', 'История бросков')}</h3>{historial.length > 0 && <button className="btn enlace" onClick={limpiar}>{L('Borrar', 'Очистить')}</button>}</div>
        {historial.length === 0 && <p className="vacio">{L('Aún no has tirado nada.', 'Ещё ничего не бросал.')}</p>}
        <ul className="historial">
          {historial.map((t) => (
            <li key={t.id}><span className="h-etiqueta">{t.etiqueta}</span><span className="h-detalle">{t.dados.filter((x) => !x.descartado).map((x) => x.valor).join(' + ')}{t.mod ? ` ${conSigno(t.mod)}` : ''}</span><strong className={t.critico ? 'crit-' + t.critico : ''}>{t.total}</strong></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Contador({ valor, set, min = -999, max = 999, signo, editable }: { valor: number; set: (n: number) => void; min?: number; max?: number; signo?: boolean; editable?: boolean }) {
  return (
    <span className="contador">
      <button type="button" onClick={() => set(Math.max(min, valor - 1))}>−</button>
      {editable ? <NumeroAlSoltar valor={valor} set={(n) => set(Math.max(min, Math.min(max, n)))} /> : <span>{signo ? conSigno(valor) : valor}</span>}
      <button type="button" onClick={() => set(Math.min(max, valor + 1))}>+</button>
    </span>
  );
}

/** Número que se escribe a mano y se aplica al salir del campo o pulsar Intro (no en cada tecla). */
export function NumeroAlSoltar({ valor, set, className = 'contador-num' }: { valor: number; set: (n: number) => void; className?: string }) {
  const [txt, setTxt] = useState<string | null>(null);
  const aplicar = () => { if (txt !== null) { const n = parseInt(txt, 10); if (!isNaN(n)) set(n); } setTxt(null); };
  return (
    <input className={className} inputMode="numeric" value={txt ?? String(valor)}
      onFocus={(e) => { setTxt(String(valor)); e.target.select(); }}
      onChange={(e) => setTxt(e.target.value.replace(/[^\d-]/g, ''))}
      onBlur={aplicar}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

export function DadoIcono({ caras, size = 34 }: { caras: number; size?: number }) {
  const formas: Record<number, string> = {
    4: '32,6 60,56 4,56', 6: '8,8 56,8 56,56 8,56', 8: '32,3 60,32 32,61 4,32', 10: '32,3 60,26 32,61 4,26',
    12: '32,3 58,20 50,54 14,54 6,20', 20: '32,3 58,18 58,46 32,61 6,46 6,18', 100: '32,3 60,26 32,61 4,26',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <polygon points={formas[caras]} className="dado-forma" />
      <text x="32" y={caras === 4 ? 46 : 38} textAnchor="middle" className="dado-num">{caras === 100 ? '%' : caras}</text>
    </svg>
  );
}
