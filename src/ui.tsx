import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { L, idioma } from './i18n';
import { tr, trN } from './ru';
import { td } from './datosRu';

/** Parte de la pantalla que no tapa el teclado del móvil (visualViewport). */
function useZonaVisible() {
  const leer = () => { const v = window.visualViewport; return v ? { top: v.offsetTop, alto: v.height } : null; };
  const [z, setZ] = useState(leer);
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const f = () => setZ(leer());
    v.addEventListener('resize', f); v.addEventListener('scroll', f);
    return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); };
  }, []);
  return z;
}

/** Cuerpo de una ventana: si hay más contenido arriba o abajo, se ve una sombra y una flecha (que lleva hasta allí). */
function CuerpoDesplazable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mas, setMas] = useState({ arriba: false, abajo: false });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const medir = () => { const arriba = el.scrollTop > 4, abajo = el.scrollTop + el.clientHeight < el.scrollHeight - 4; setMas((m) => (m.arriba === arriba && m.abajo === abajo ? m : { arriba, abajo })); };
    medir();
    el.addEventListener('scroll', medir, { passive: true });
    const ro = new ResizeObserver(medir); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    const mo = new MutationObserver(medir); mo.observe(el, { childList: true, subtree: true });
    return () => { el.removeEventListener('scroll', medir); ro.disconnect(); mo.disconnect(); };
  }, []);
  const mover = (d: number) => ref.current?.scrollBy({ top: d * ref.current.clientHeight * 0.7, behavior: 'smooth' });
  return (
    <div className={`modal-cuerpo-marco ${mas.arriba ? 'mas-arriba' : ''} ${mas.abajo ? 'mas-abajo' : ''}`}>
      <div className="modal-cuerpo" ref={ref}><div>{children}</div></div>
      {mas.arriba && <button type="button" className="flecha-scroll arriba" aria-label={tr('Subir')} onClick={() => mover(-1)}>▲</button>}
      {mas.abajo && <button type="button" className="flecha-scroll abajo" aria-label={tr('Ver más abajo')} onClick={() => mover(1)}>▼ {L('Hay más información abajo', 'Ниже есть ещё')}</button>}
    </div>
  );
}

export function Modal({ titulo, onClose, children, pie, clase = '', fijo }: { titulo: ReactNode; onClose: () => void; children: ReactNode; pie?: ReactNode; /** Clase extra de la ventana (p. ej. «ancha»). */ clase?: string; /** Parte fija bajo el título (no se desplaza). */ fijo?: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);
  const vv = useZonaVisible();
  return (
    <div className="modal-fondo" onClick={onClose} style={vv ? { top: vv.top, height: vv.alto, bottom: 'auto' } : undefined}>
      <div className={`modal hoja ${clase}`} onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="modal-cabecera"><h3>{trN(titulo)}</h3><button className="cerrar" onClick={onClose} aria-label={tr('Cerrar')}>✕</button></div>
        {fijo && <div className="modal-fijo">{fijo}</div>}
        <CuerpoDesplazable>{children}</CuerpoDesplazable>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

/** Si hay un valor, las secciones dentro se pueden plegar tocando su título (abiertas de serie; se recuerda con esta clave). */
export const SeccionesPlegables = createContext<string | null>(null);
const leerPlegadas = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };

export function Seccion({ titulo, aviso, children, extra, className = '' }: { titulo: ReactNode; aviso?: number | boolean; children: ReactNode; extra?: ReactNode; className?: string }) {
  const clave = useContext(SeccionesPlegables);
  const id = typeof titulo === 'string' ? titulo : '';
  const [plegada, setPlegada] = useState(() => !!clave && !!id && leerPlegadas(clave).includes(id));
  const plegable = !!clave && !!id;
  const cambiar = () => { if (!plegable) return; const v = !plegada; setPlegada(v); try { const l = leerPlegadas(clave!).filter((x) => x !== id); localStorage.setItem(clave!, JSON.stringify(v ? [...l, id] : l)); } catch { /* nada */ } };
  return (
    <section className={`tarjeta ${className} ${plegable ? 'plegable' : ''} ${plegada ? 'plegada' : ''}`}>
      <div className="cinta" onClick={plegable ? cambiar : undefined} role={plegable ? 'button' : undefined} aria-expanded={plegable ? !plegada : undefined}>
        <span>{plegable && <span className="flecha-plegar">{plegada ? '▸' : '▾'} </span>}{trN(titulo)}</span>{aviso ? <PuntoRojo n={typeof aviso === 'number' ? aviso : undefined} /> : null}{extra && <span className="cinta-extra" onClick={(e) => e.stopPropagation()}>{extra}</span>}</div>
      {!plegada && children}
    </section>
  );
}

export function PuntoRojo({ n, titulo }: { n?: number; titulo?: string }) {
  return <span className="punto-rojo" title={tr(titulo ?? 'Puedes añadir algo aquí')}>{n && n > 1 ? n : ''}</span>;
}

export function BotonAnadir({ onClick, aviso, children = 'Añadir' }: { onClick: () => void; aviso?: boolean; children?: ReactNode }) {
  return (
    <button className={`btn anadir ${aviso ? 'con-aviso' : ''}`} onClick={onClick}>
      <span className="mas">+</span> {trN(children)}{aviso && <PuntoRojo />}
    </button>
  );
}

type Reconocedor = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const ClaseReconocedor = typeof window !== 'undefined'
  ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Reconocedor) | undefined
  : undefined;
export const dictadoDisponible = !!ClaseReconocedor;

/** Botón de micrófono: escucha en español y entrega cada frase reconocida. */
export function Microfono({ alTexto }: { alTexto: (frase: string) => void }) {
  const [activo, setActivo] = useState(false);
  const [error, setError] = useState('');
  const rec = useRef<Reconocedor | null>(null);
  const cb = useRef(alTexto); cb.current = alTexto;
  useEffect(() => () => rec.current?.stop(), []);
  if (!ClaseReconocedor) return null;
  const alternar = () => {
    if (activo) { rec.current?.stop(); return; }
    const r = new ClaseReconocedor!();
    r.lang = idioma() === 'ru' ? 'ru-RU' : 'es-ES'; r.continuous = true; r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) cb.current(e.results[i][0].transcript.trim());
    };
    r.onend = () => setActivo(false);
    r.onerror = (e) => { setActivo(false); setError(e.error === 'not-allowed' ? L('Permite el micrófono en el navegador.', 'Разреши микрофон в браузере.') : L('No se pudo escuchar.', 'Не удалось распознать речь.')); };
    rec.current = r; setError(''); setActivo(true);
    try { r.start(); } catch { setActivo(false); }
  };
  return (
    <span className="microfono-envoltura">
      <button type="button" className={`microfono ${activo ? 'escuchando' : ''}`} onClick={alternar} aria-label={activo ? L('Parar dictado', 'Остановить диктовку') : L('Dictar por voz', 'Диктовать голосом')} title={activo ? L('Parar', 'Стоп') : L('Dictar por voz', 'Диктовать голосом')}>
        {activo ? '■' : '🎙'}
      </button>
      {error && <small className="error-mic">{error}</small>}
    </span>
  );
}

/** Añade una frase dictada al final de un texto, con espacio o salto de línea. */
export const anadirFrase = (texto: string, frase: string, multilinea: boolean) => {
  if (!frase) return texto;
  const f = frase[0].toUpperCase() + frase.slice(1);
  if (!texto.trim()) return f;
  return texto.replace(/\s+$/, '') + (multilinea ? '\n' : ' ') + f;
};

export function Texto({ valor, set, placeholder, multilinea, filas = 3, className = '', voz, numerico }: { valor: string; set: (s: string) => void; placeholder?: string; multilinea?: boolean; filas?: number; className?: string; voz?: boolean; /** Solo cifras (teclado numérico en el móvil). */ numerico?: boolean }) {
  if (numerico) return <input className={`campo ${className}`} value={valor} placeholder={placeholder && tr(placeholder)} inputMode="numeric" pattern="[0-9]*" onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />;
  const actual = useRef(valor); actual.current = valor;
  const conVoz = (voz ?? multilinea) && dictadoDisponible;
  const campo = multilinea
    ? <textarea className={`campo ${className}`} value={valor} placeholder={placeholder && tr(placeholder)} rows={filas} onChange={(e) => set(e.target.value)} />
    : <input className={`campo ${className}`} value={valor} placeholder={placeholder && tr(placeholder)} onChange={(e) => set(e.target.value)} />;
  if (!conVoz) return campo;
  return (
    <div className={`con-voz ${multilinea ? 'multi' : ''}`}>
      {campo}
      <Microfono alTexto={(f) => set(anadirFrase(actual.current, f, !!multilinea))} />
    </div>
  );
}

export function Numero({ valor, set, min, max, className = '', ancho }: { valor: number; set: (n: number) => void; min?: number; max?: number; className?: string; ancho?: number }) {
  const [txt, setTxt] = useState(String(valor ?? 0));
  const foco = useRef(false);
  useEffect(() => { if (!foco.current) setTxt(String(valor ?? 0)); }, [valor]);
  const lim = (n: number) => Math.max(min ?? -99999, Math.min(max ?? 99999, n));
  // El teclado numérico del iPhone no tiene «−»: si el número puede ser negativo, un botón ± le cambia el signo.
  const input = (
    <input className={`campo numero ${className}`} inputMode="numeric" value={txt} style={ancho ? { width: ancho } : undefined}
      onFocus={(e) => { foco.current = true; e.target.select(); }}
      onBlur={() => { foco.current = false; setTxt(String(valor ?? 0)); }}
      onChange={(e) => {
        setTxt(e.target.value);
        const n = parseInt(e.target.value, 10);
        if (!isNaN(n)) set(Math.max(min ?? -99999, Math.min(max ?? 99999, n)));
        else if (e.target.value === '') set(min && min > 0 ? min : 0);
      }} />
  );
  if ((min ?? -1) >= 0) return input;
  return (
    <span className="numero-signo">
      {input}
      <button type="button" className="btn icono signo" title={tr('Cambiar el signo (+/−)')} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { const n = lim(-(valor ?? 0)); set(n); setTxt(String(n)); }}>±</button>
    </span>
  );
}

export function Etiqueta({ texto, children }: { texto: string; children: ReactNode }) {
  return <label className="etiqueta"><span>{tr(texto)}</span>{children}</label>;
}

export function Check({ valor, set, titulo, clase = '' }: { valor: boolean; set: (b: boolean) => void; titulo?: string; clase?: string }) {
  return <button type="button" className={`check ${valor ? 'marcado' : ''} ${clase}`} title={titulo && tr(titulo)} onClick={() => set(!valor)} aria-pressed={valor} />;
}

export function Buscador<T>({ items, texto, onElegir, placeholder, render, filtro, vacio, crear }: {
  items: T[]; texto: (t: T) => string; onElegir: (t: T | string) => void; placeholder: string; render?: (t: T) => ReactNode; filtro?: (t: T) => boolean; vacio?: string;
  /** Con esto sale un botón «Crear nuevo …» (lo que haya escrito se usa como nombre). */ crear?: string;
}) {
  const [q, setQ] = useState('');
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const nq = norm(q.trim());
  // Primero lo que empieza por lo escrito, luego lo que tiene una palabra que empieza así y al final el resto (Катя 30-dic: «rac» → Raciones antes que Pociones de curación).
  const orden = (i: T) => { const t = norm(texto(i)), t2 = norm(td(texto(i))); return t.startsWith(nq) || t2.startsWith(nq) ? 0 : new RegExp(`(^|[^a-z0-9])${nq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(`${t} ${t2}`) ? 1 : 2; };
  const res = items.filter((i) => (!filtro || filtro(i)) && (!nq || norm(texto(i)).includes(nq) || norm(td(texto(i))).includes(nq)))
    .map((i, k) => ({ i, k, o: nq ? orden(i) : 0 })).sort((a, b) => a.o - b.o || a.k - b.k).map((x) => x.i).slice(0, 60);
  return (
    <div className="buscador">
      {crear && <button type="button" className="btn crear-nuevo" onClick={() => onElegir(q.trim())}>✏️ {L(`Crear nuevo ${crear}`, `Создать: ${crear}`)}</button>}
      <input className="campo" autoFocus value={q} placeholder={tr(placeholder)} onChange={(e) => setQ(e.target.value)} />
      <ul className="resultados">
        {res.map((i, k) => <li key={k}><button onClick={() => onElegir(i)}>{render ? render(i) : td(texto(i))}</button></li>)}
        {res.length === 0 && <li className="vacio">{tr(vacio ?? 'Nada que mostrar.')}</li>}
      </ul>
    </div>
  );
}

export function ListaDatos({ datos }: { datos: Record<string, string> }) {
  const e = Object.entries(datos).filter(([, v]) => v && v !== '--');
  if (!e.length) return null;
  return <dl className="lista-datos">{e.map(([k, v]) => <div key={k} className="par"><dt>{tr(k)}</dt><dd>{td(v)}</dd></div>)}</dl>;
}

/**
 * Textos que vienen en una sola línea con apartados « - …» (Licantropía, Vampiro, No-Muerto…):
 * se parten en lista; «- Hombre Lobo:» es un título de apartado y lo que sigue a una frase acabada en «:» va dentro.
 */
type Bloque = { t: 'p' | 'h' | 'li' | 'sub'; s: string };
export function estructurarTexto(texto: string): Bloque[] | null {
  if (texto.includes('\n') || !/(^|\s)- (?=[A-ZÁÉÍÓÚÑ0-9¿“"(+])/.test(texto)) return null;
  const partes = texto.split(/(?:^|\s)- (?=[A-ZÁÉÍÓÚÑ0-9¿“"(+])/).map((x) => x.trim()).filter(Boolean);
  const intro = /^- /.test(texto.trim()) ? null : partes.shift();
  const out: Bloque[] = intro ? [{ t: 'p', s: intro }] : [];
  let dentro = false;
  for (const x of partes) {
    if (x.endsWith(':') && x.length <= 40) { out.push({ t: 'h', s: x.slice(0, -1) }); dentro = false; continue; }
    out.push({ t: dentro ? 'sub' : 'li', s: x });
    if (x.endsWith(':')) dentro = true;
  }
  return out;
}

/** Texto con saltos de línea (sin perfil «■»): cada línea se estructura por separado (listas « - »). */
function estructurarLineas(texto: string): Bloque[] | null {
  if (!texto.includes('\n') || texto.includes('■ ') || !/(^|\s)- (?=[A-ZÁÉÍÓÚÑ0-9¿“"(+])/.test(texto)) return null;
  return texto.split('\n').map((l) => l.trim()).filter(Boolean).flatMap((l) => estructurarTexto(l) ?? [{ t: 'p' as const, s: l }]);
}

export function TextoLargo({ texto }: { texto: string }) {
  const b = estructurarTexto(td(texto)) ?? estructurarLineas(td(texto));
  if (b) return <div className="texto-largo estructurado">{b.map((x, i) => x.t === 'p' ? <p key={i}>{x.s}</p> : x.t === 'h' ? <h5 key={i} className="apartado-texto">{x.s}</h5>
    : <p key={i} className={x.t === 'sub' ? 'punto sub' : 'punto'}>{x.s}</p>)}</div>;
  let perfil = false;
  return <div className="texto-largo">{td(texto).split('\n').map((p, i) => {
    if (p.startsWith('■ En la biblioteca')) return <p key={i} className="perfil-bib">📚 {p.slice(2)}</p>;
    if (p.startsWith('■ ')) { perfil = true; return <p key={i} className="perfil-tit">{p.slice(2)}</p>; }
    if (!perfil) return <p key={i}>{p}</p>;
    if (p.startsWith('• ')) { const k = p.indexOf('. '); return <p key={i} className="perfil-linea">{k > 0 ? <><b>{p.slice(2, k + 1)}</b>{p.slice(k + 1)}</> : p.slice(2)}</p>; }
    if (/^[A-ZÁÉÍÓÚÑ ]{5,}$/.test(p)) return <p key={i} className="perfil-sec">{p}</p>;
    const m = p.match(/^([^:]{2,25}):\s(.*)$/);
    return <p key={i} className="perfil-linea">{m ? <><b>{m[1]}:</b> {m[2]}</> : p}</p>;
  })}</div>;
}

/** Comprime una foto a JPEG de como mucho `lado` px para guardarla dentro del personaje. */
export function comprimirFoto(file: File, lado = 480): Promise<string> {
  return new Promise((ok, mal) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, lado / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => mal(new Error(L('No se pudo leer la imagen.', 'Не удалось прочитать картинку.')));
    img.src = url;
  });
}
