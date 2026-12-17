import { useState } from 'react';
import type { Atributo, EfectoCar, Personaje } from './types';
import { ATRIBUTOS, NOMBRE_ATRIBUTO } from './types';
import { conSigno, HABILIDADES } from './rules';
import { L, T, RU_NOMBRE_ATRIBUTO, RU_ATRIBUTOS, RU_HABILIDADES } from './i18n';
import { Numero } from './ui';

const nombre = (a: Atributo) => T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a]);
const nombreHab = (id: string) => { const h = HABILIDADES.find((x) => x.id === id); const ru = T(RU_HABILIDADES, id); return ru !== id ? ru : h?.nombre ?? id; };
/** Nombre de lo que cambia el efecto: la característica o la habilidad. */
export const sobreQue = (e: EfectoCar, corto = false) => (e.hab ? nombreHab(e.hab) : corto ? T(RU_ATRIBUTOS, e.atributo) : nombre(e.atributo));

/** Lista de efectos temporales sobre características y habilidades (lo ve el jugador; el máster puede quitarlos). */
export function ListaEfectosCar({ efectos, quitar }: { efectos: EfectoCar[] | undefined; quitar?: (id: string) => void }) {
  if (!efectos?.length) return null;
  return (
    <ul className="efectos-car">
      {efectos.map((e) => (
        <li key={e.id} className={e.valor < 0 ? 'debuff' : 'buff'}>
          <span className="ef-valor">{e.valor < 0 ? '⬇' : '⬆'} {sobreQue(e)} {conSigno(e.valor)}</span>
          {e.nota && <span className="ef-nota">💡 {e.nota}</span>}
          {quitar && <button type="button" className="quitar-recurso" title={L('Quitar', 'Убрать')} onClick={() => quitar(e.id)}>✕</button>}
        </li>
      ))}
    </ul>
  );
}

/** Chips cortos para la franja de arriba de la hoja. */
export const chipsEfectosCar = (p: Personaje) => (p.efectosCar ?? []).map((e) => (
  <span key={e.id} className={`chip-estado ${e.valor < 0 ? 'debuff' : 'buff'}`} title={e.nota}>{e.valor < 0 ? '⬇' : '⬆'} {sobreQue(e, true)} {conSigno(e.valor)}</span>
));

/** Formulario del máster para poner un efecto temporal en una característica o una habilidad. */
export function NuevoEfectoCar({ onAnadir }: { onAnadir: (e: EfectoCar) => void }) {
  const [donde, setDonde] = useState<string>('FUE');
  const [valor, setValor] = useState(-2);
  const [nota, setNota] = useState('');
  const aplicar = () => {
    const hab = donde.startsWith('hab:') ? donde.slice(4) : undefined;
    const atributo = hab ? HABILIDADES.find((h) => h.id === hab)!.atributo : (donde as Atributo);
    onAnadir({ id: `ef-${Date.now()}`, atributo, valor, nota: nota.trim(), ...(hab ? { hab } : {}) });
    setNota('');
  };
  return (
    <div className="form-efecto">
      <select className="campo" value={donde} onChange={(e) => setDonde(e.target.value)}>
        <optgroup label={L('Características', 'Характеристики')}>
          {ATRIBUTOS.map((a) => <option key={a} value={a}>{nombre(a)}</option>)}
        </optgroup>
        <optgroup label={L('Habilidades', 'Навыки')}>
          {HABILIDADES.map((h) => <option key={h.id} value={`hab:${h.id}`}>{nombreHab(h.id)}</option>)}
        </optgroup>
      </select>
      <Numero valor={valor} min={-20} max={20} set={setValor} ancho={70} />
      <input className="campo" value={nota} onChange={(e) => setNota(e.target.value)} placeholder={L('Cómo se quita (ej.: con un descanso largo)', 'Как снять (напр.: долгим отдыхом)')} />
      <button type="button" className="btn primario" disabled={!valor} onClick={aplicar}>{L('Aplicar', 'Применить')}</button>
    </div>
  );
}
