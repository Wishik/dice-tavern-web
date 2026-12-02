import { useState } from 'react';
import { useFicha } from './Ficha';
import { BotonAnadir, Modal, Numero } from '../ui';
import { conSigno, uid, type LineaDesglose } from '../rules';
import { TIPOS_DANO } from '../potenciadores';
import type { Personaje } from '../types';
import { filtroVacio, type FiltroConjuro } from '../bonos';
import { L } from '../i18n';

const CARAS = ['4', '6', '8', '10', '12', '20', '100'];
/** Opciones de «Se aplica a» de los bonus de conjuros. «Daño» = cualquier conjuro que haga daño. */
export const TIPOS_CONJURO = ['Daño', 'Curación', ...TIPOS_DANO.filter((t) => t !== 'Verdadero')];
export const ESCUELAS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusionismo', 'Nigromancia', 'Transmutación'];
export const CLASES_MAGIA = ['Bárbaro', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Guerrero', 'Hechicero', 'Mago', 'Monje', 'Paladín', 'Pícaro', 'Raciales', 'Otros conjuros'];

/** Cada número con su origen (los puestos a mano, en cursiva). */
export function ListaDesglose({ lineas }: { lineas: LineaDesglose[] }) {
  return (
    <ul className="lista-desglose">
      {lineas.map((x, i) => <li key={i} className={x.id ? 'propio' : ''}><span>{x.texto}{x.nota ? <small> · {x.nota}</small> : null}</span><strong>{x.base ? x.valor : conSigno(x.valor)}</strong></li>)}
    </ul>
  );
}

/** Desglose de un número (CA, característica, habilidad, salvación) con bonus a mano.
 *  Se edita un borrador: solo «Guardar» lo guarda; cerrar (✕, fuera o Esc) lo descarta. */
export function ModalDesglose({ donde, titulo, calcular, onClose, nota, conSignoTotal, base, dados, textoTotal, tiposDano, unUso, unUsoPorDefecto, filtroConjuro }: {
  donde: string; titulo: string; onClose: () => void; nota?: string; conSignoTotal?: boolean;
  /** Deja poner un dado (+1d4, −1d6…) en vez de un número. */
  dados?: boolean;
  /** Bonus de daño: deja elegir el tipo; el texto es la opción por defecto («Del arma»). */
  tiposDano?: string;
  /** Deja marcar «Quitar después de tirar». */
  unUso?: boolean;
  /** Los bonus nuevos vienen ya marcados como «solo una tirada». */
  unUsoPorDefecto?: boolean;
  /** Bonus de conjuros: cada uno puede valer solo para ciertos tipos de daño, escuelas o clases. */
  filtroConjuro?: boolean;
  /** Texto del total en el título (p. ej. «+5 +1d4»); si no, el número. */
  textoTotal?: (p: Personaje) => string;
  /** Puntuación base editable (características): también va al borrador. */
  base?: { valor: number; min: number; max: number; aplicar: (p: Personaje, n: number) => void };
  calcular: (p: Personaje) => { lineas: LineaDesglose[]; total: number };
}) {
  const { p, upd } = useFicha();
  const [borr, setBorr] = useState(() => (p.bonosExtra ?? []).filter((b) => b.donde === donde).map((b) => ({ ...b })));
  const [baseBorr, setBaseBorr] = useState(base?.valor ?? 0);
  const prev: Personaje = { ...p, bonosExtra: [...(p.bonosExtra ?? []).filter((b) => b.donde !== donde), ...borr] };
  if (base) base.aplicar(prev, baseBorr);
  const { lineas, total } = calcular(prev);
  const [filtroAbierto, setFiltroAbierto] = useState<string | null>(null);
  const cambiar = (id: string, c: Partial<{ origen: string; valor: number; dado: string | undefined; tipoDano: string | undefined; unUso: boolean; filtro: FiltroConjuro | undefined }>) => setBorr((l) => l.map((b) => (b.id === id ? { ...b, ...c } : b)));
  const guardar = () => {
    upd((x) => { if (base && baseBorr !== base.valor) base.aplicar(x, baseBorr); x.bonosExtra = [...(x.bonosExtra ?? []).filter((b) => b.donde !== donde), ...borr.filter((b) => b.valor !== 0 || b.dado || b.origen.trim()).map((b) => ({ ...b, origen: b.origen.trim() || L('Bonus', 'Бонус') }))]; });
    onClose();
  };
  return (
    <Modal titulo={`${titulo}: ${textoTotal ? textoTotal(prev) : conSignoTotal ? conSigno(total) : total}`} onClose={onClose}
      pie={<><button className="btn" onClick={onClose}>{L('Cancelar', 'Отмена')}</button><button className="btn primario" onClick={guardar}>{L('Guardar', 'Сохранить')}</button></>}>
      {base && <label className="fila-base"><span>{L('Puntuación base', 'Базовое значение')}</span><Numero valor={baseBorr} min={base.min} max={base.max} ancho={72} set={setBaseBorr} /></label>}
      {(() => { const auto = lineas.filter((x) => !x.id && !(base && x.base)); return auto.length > 0 && <><h4>{L('De dónde sale', 'Из чего складывается')}</h4><ListaDesglose lineas={auto} /></>; })()}
      {nota && lineas.some((x) => !x.id && !(base && x.base)) && <p className="nota pequena">{nota}</p>}
      <h4>{L('Bonus a mano', 'Свои бонусы')}</h4>
      {borr.length === 0 && <p className="nota pequena">{dados ? L('Ninguno. Añade, por ejemplo, +1d4 de una bendición, −1d4 de una maldición o +2. Elige cuántos dados y cuáles, y el número (± para negativo).', 'Пока нет. Например, +2 или +1d4 от благословения, −1d4 от проклятия.') : L('Ninguno. Añade, por ejemplo, un objeto mágico o una bendición.', 'Пока нет. Например, магический предмет или благословение.')}</p>}
      <ul className="bonos-propios">
        {borr.map((b) => (
          <li key={b.id} className={dados ? 'con-dados' : ''}>
            <input className="campo" value={b.origen} placeholder={L('¿De dónde sale?', 'Откуда?')} onChange={(e) => cambiar(b.id, { origen: e.target.value })} />
            {dados ? (() => {
              const m = (b.dado ?? '').match(/^([+-]?)(\d+)d(\d+)$/);
              const n = m ? (m[1] === '-' ? -1 : 1) * parseInt(m[2], 10) : 1;
              const caras = m ? m[3] : '';
              const dadoDe = (k: number, c: string) => (k && c ? `${k < 0 ? '-' : '+'}${Math.abs(k)}d${c}` : undefined);
              return <div className="bono-dados">
                <Numero valor={n} min={-20} max={20} ancho={52} set={(k) => cambiar(b.id, { dado: dadoDe(k, caras) ?? (caras ? undefined : b.dado) })} />
                <select className="campo tipo-bono" value={caras} onChange={(e) => cambiar(b.id, { dado: dadoDe(n || 1, e.target.value) })}>
                  <option value="">{L('sin dado', 'без кости')}</option>
                  {CARAS.map((c) => <option key={c} value={c}>d{c}</option>)}
                </select>
                <span className="mas-bono">+</span>
                <Numero valor={b.valor} min={-30} max={30} ancho={52} set={(k) => cambiar(b.id, { valor: k })} />
                {tiposDano && <select className="campo tipo-dano-bono" value={b.tipoDano ?? ''} onChange={(e) => cambiar(b.id, { tipoDano: e.target.value || undefined })}>
                  <option value="">{tiposDano}</option>
                  {TIPOS_DANO.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>}
              </div>;
            })() : <Numero valor={b.valor} min={-30} max={30} ancho={64} set={(n) => cambiar(b.id, { valor: n })} />}
            <button className="btn icono" title={L('Quitar', 'Убрать')} onClick={() => setBorr((l) => l.filter((y) => y.id !== b.id))}>✕</button>
            {filtroConjuro && (() => {
              const f = b.filtro ?? {};
              const resumen = filtroVacio(f) ? L('Todos los conjuros', 'Все заклинания') : [f.tipos?.join(' o '), f.escuelas?.join(' o '), f.clases?.join(' o ')].filter(Boolean).join(' + ');
              const alternar = (k: keyof FiltroConjuro, v: string) => {
                const l = f[k] ?? [];
                const n = { ...f, [k]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] };
                cambiar(b.id, { filtro: filtroVacio(n) ? undefined : n });
              };
              const grupo = (k: keyof FiltroConjuro, titulo: string, ops: string[]) => (
                <div className="filtro-grupo"><small>{titulo}</small>
                  <div className="chips">{ops.map((o) => <button key={o} type="button" className={`chip ${f[k]?.includes(o) ? 'activo' : ''}`} onClick={() => alternar(k, o)}>{o}</button>)}</div>
                </div>
              );
              return <div className="filtro-conjuro">
                <button type="button" className="btn enlace pequeno" onClick={() => setFiltroAbierto(filtroAbierto === b.id ? null : b.id)}>🎯 {L('Se aplica a', 'Действует на')}: <strong>{resumen}</strong> {filtroAbierto === b.id ? '▴' : '▾'}</button>
                {filtroAbierto === b.id && <>
                  <p className="nota pequena">{L('Sin marcar nada vale para todos. Si marcas varios del mismo apartado, vale cualquiera (fuego o frío); si marcas de apartados distintos, tiene que cumplir todos (fuego y Brujo).', 'Если ничего не отмечено — на все. Внутри раздела — любое из отмеченных; между разделами — все условия.')}</p>
                  {grupo('tipos', L('Tipo de conjuro', 'Тип заклинания'), TIPOS_CONJURO)}
                  {grupo('escuelas', L('Escuela', 'Школа'), ESCUELAS)}
                  {grupo('clases', L('Clase o apartado', 'Класс или раздел'), CLASES_MAGIA)}
                </>}
              </div>;
            })()}
            {unUso && <label className="check-un-uso"><input type="checkbox" checked={!!b.unUso} onChange={(e) => cambiar(b.id, { unUso: e.target.checked })} /> {L('Quitar después de tirar (solo una tirada)', 'Убрать после броска (на один бросок)')}</label>}
          </li>
        ))}
      </ul>
      <BotonAnadir onClick={() => setBorr((l) => [...l, { id: uid(), donde, valor: dados ? 0 : 1, origen: '', ...(unUso && unUsoPorDefecto ? { unUso: true } : {}) }])}>{L('Añadir bonus', 'Добавить бонус')}</BotonAnadir>
      <p className="nota pequena">{L('Los cambios se guardan al pulsar «Guardar».', 'Изменения сохраняются кнопкой «Сохранить».')}</p>
    </Modal>
  );
}

/** «Se aplica a»: filtro de un bonus de conjuros por tipo, escuela y clase (sin marcar = todos). */
export function EditorFiltroConjuro({ filtro, set }: { filtro?: FiltroConjuro; set: (f: FiltroConjuro | undefined) => void }) {
  const [abierto, setAbierto] = useState(false);
  const f = filtro ?? {};
  const resumen = filtroVacio(f) ? L('Todos los conjuros', 'Все заклинания') : [f.tipos?.join(' o '), f.escuelas?.join(' o '), f.clases?.join(' o ')].filter(Boolean).join(' + ');
  const alternar = (k: keyof FiltroConjuro, v: string) => {
    const l = f[k] ?? [];
    const n = { ...f, [k]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] };
    set(filtroVacio(n) ? undefined : n);
  };
  const grupo = (k: keyof FiltroConjuro, titulo: string, ops: string[]) => (
    <div className="filtro-grupo"><small>{titulo}</small>
      <div className="chips">{ops.map((o) => <button key={o} type="button" className={`chip ${f[k]?.includes(o) ? 'activo' : ''}`} onClick={() => alternar(k, o)}>{o}</button>)}</div>
    </div>
  );
  return <div className="filtro-conjuro">
    <button type="button" className="btn enlace pequeno" onClick={() => setAbierto(!abierto)}>🎯 {L('Se aplica a', 'Действует на')}: <strong>{resumen}</strong> {abierto ? '▴' : '▾'}</button>
    {abierto && <>
      <p className="nota pequena">{L('Sin marcar nada vale para todos. Si marcas varios del mismo apartado, vale cualquiera (fuego o frío); si marcas de apartados distintos, tiene que cumplir todos (fuego y Brujo).', 'Если ничего не отмечено — на все. Внутри раздела — любое из отмеченных; между разделами — все условия.')}</p>
      {grupo('tipos', L('Tipo de conjuro', 'Тип заклинания'), TIPOS_CONJURO)}
      {grupo('escuelas', L('Escuela', 'Школа'), ESCUELAS)}
      {grupo('clases', L('Clase o apartado', 'Класс или раздел'), CLASES_MAGIA)}
    </>}
  </div>;
}
