import { useEffect, useState } from 'react';
import { L } from '../i18n';

/** Dados que se pueden poner en un bonus. */
export const CARAS_BONO = [2, 3, 4, 6, 8, 10, 12];

/** «-2d6» / «+1d4» / «1d8» → signo, cuántos y caras (sin dado: 0). */
export const leerDadoBono = (d?: string) => {
  const m = (d ?? '').trim().match(/^([+-]?)(\d+)d(\d+)$/i);
  return m ? { neg: m[1] === '-', n: +m[2], c: +m[3] } : { neg: false, n: 0, c: 4 };
};
export const escribirDadoBono = (neg: boolean, n: number, c: number) => (n > 0 ? `${neg ? '-' : ''}${n}d${c}` : undefined);

/** Botón ± que alterna entre más y menos. */
function Signo({ neg, set }: { neg: boolean; set: (neg: boolean) => void }) {
  return (
    <button type="button" className={`btn signo-bono ${neg ? 'menos' : 'mas'}`} title={L('Cambiar entre más y menos', 'Плюс / минус')}
      aria-label={neg ? L('Menos', 'Минус') : L('Más', 'Плюс')} onClick={() => set(!neg)}>{neg ? '−' : '+'}</button>
  );
}

/** Número que escribe el jugador (solo cifras; el signo va en el botón ±). Vacío = 0. */
function Cifra({ valor, set, ancho, placeholder, etiqueta }: { valor: number; set: (n: number) => void; ancho?: number; placeholder?: string; etiqueta: string }) {
  const [txt, setTxt] = useState(valor ? String(valor) : '');
  useEffect(() => { if ((parseInt(txt, 10) || 0) !== valor) setTxt(valor ? String(valor) : ''); }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input className="campo cifra-bono" inputMode="numeric" pattern="[0-9]*" value={txt} placeholder={placeholder ?? '0'} aria-label={etiqueta}
      style={ancho ? { width: ancho } : undefined}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 4); setTxt(t); set(parseInt(t, 10) || 0); }} />
  );
}

export type ValorBono = { dado?: string; valor: number; porc?: number };

/**
 * El bonus como en el dibujo de Катя: [±][X] d [Y]  [±][Z].
 * - modo «dado»: X dados de Y caras (Y = 2, 3, 4, 6, 8, 10 o 12) más un número fijo Z.
 * - modo «pct»: X d Y se cambia por un % (del valor base) más un número fijo Z.
 * - modo «fijo»: solo [±][Z].
 */
export function CampoBono({ v, set, modo }: { v: ValorBono; set: (v: ValorBono) => void; modo: 'dado' | 'pct' | 'fijo' }) {
  const d = leerDadoBono(v.dado);
  const porc = v.porc ?? 0;
  // El signo se recuerda aunque el número esté vacío (pulsas − y luego escribes 2 → −2).
  const [negDado, setNegDado] = useState(modo === 'pct' ? porc < 0 : d.neg);
  const [caras, setCaras] = useState(d.c);
  const [negFijo, setNegFijo] = useState(v.valor < 0);
  useEffect(() => { if (modo === 'pct' ? porc : d.n) setNegDado(modo === 'pct' ? porc < 0 : d.neg); }, [v.dado, porc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d.n) setCaras(d.c); }, [v.dado]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v.valor) setNegFijo(v.valor < 0); }, [v.valor]);

  const conDado = (neg: boolean, n: number, c: number): ValorBono => { const x = { ...v }; const s = escribirDadoBono(neg, n, c); if (s) x.dado = s; else delete x.dado; return x; };
  const conPorc = (neg: boolean, n: number): ValorBono => { const x = { ...v }; if (n) x.porc = neg ? -n : n; else delete x.porc; return x; };
  const caraOps = CARAS_BONO.includes(caras) ? CARAS_BONO : [...CARAS_BONO, caras].sort((a, b) => a - b);

  return (
    <span className={`campo-bono modo-${modo}`}>
      {modo === 'dado' && <span className="grupo-bono">
        <Signo neg={negDado} set={(n) => { setNegDado(n); if (d.n) set(conDado(n, d.n, caras)); }} />
        <Cifra valor={d.n} etiqueta={L('Cuántos dados', 'Сколько костей')} set={(n) => set(conDado(negDado, n, caras))} />
        <span className="letra-d">d</span>
        <select className="campo caras-bono" value={caras} aria-label={L('Dado', 'Кость')}
          onChange={(e) => { const c = +e.target.value; setCaras(c); if (d.n) set(conDado(negDado, d.n, c)); }}>
          {caraOps.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </span>}
      {modo === 'pct' && <span className="grupo-bono">
        <Signo neg={negDado} set={(n) => { setNegDado(n); if (porc) set(conPorc(n, Math.abs(porc))); }} />
        <Cifra valor={Math.abs(porc)} etiqueta={L('Porcentaje', 'Процент')} set={(n) => set(conPorc(negDado, n))} />
        <span className="letra-d">%</span>
      </span>}
      <span className="grupo-bono">
        <Signo neg={negFijo} set={(n) => { setNegFijo(n); if (v.valor) set({ ...v, valor: n ? -Math.abs(v.valor) : Math.abs(v.valor) }); }} />
        <Cifra valor={Math.abs(v.valor)} etiqueta={L('Número fijo', 'Число')} set={(n) => set({ ...v, valor: negFijo && n ? -n : n })} />
      </span>
    </span>
  );
}
