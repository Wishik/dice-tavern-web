import { useState } from 'react';
import { BotonAnadir, Etiqueta, Modal, Seccion, Texto } from '../ui';
import { L } from '../i18n';
import { defensasPersonaje, defensasPorTipo, textoDefensa, TIPOS_DEFENSA, type Defensa, type TipoDefensa } from '../defensas';
import { TIPOS_DANO } from '../potenciadores';
import { uid } from '../rules';
import type { Personaje } from '../types';

/** Lista agrupada (resistencias, inmunidades…); también la usa el combate del máster. */
export function ListaDefensas({ lista, alTocar }: { lista: Defensa[]; alTocar?: (d: Defensa) => void }) {
  if (!lista.length) return <p className="nota pequena">{L('Ninguna.', 'Нет.')}</p>;
  return <div className="lista-defensas">{defensasPorTipo(lista).map((g) => (
    <div key={g.id} className={`grupo-defensa defensa-${g.id}`}>
      <span className="tipo-defensa">{L(g.plural_es, g.plural_ru)}</span>
      <span className="chips-defensa">{g.lista.map((d, i) => alTocar
        ? <button key={i} className="chip-defensa" onClick={() => alTocar(d)}>{textoDefensa(d)}</button>
        : <span key={i} className="chip-defensa" title={d.origen}>{textoDefensa(d)}</span>)}</span>
    </div>))}</div>;
}

export function SeccionDefensas({ p, upd }: { p: Personaje; upd: (f: (x: Personaje) => void) => void }) {
  const [ver, setVer] = useState<Defensa | null>(null);
  const [nueva, setNueva] = useState<{ tipo: TipoDefensa; que: string; valor: string; origen: string } | null>(null);
  const lista = defensasPersonaje(p);
  return (
    <Seccion titulo={L('Resistencias y vulnerabilidades', 'Сопротивления и уязвимости')} className="seccion-defensas">
      <ListaDefensas lista={lista} alTocar={setVer} />
      <BotonAnadir onClick={() => setNueva({ tipo: 'resistencia', que: '', valor: '', origen: '' })}>{L('Añadir', 'Добавить')}</BotonAnadir>
      {ver && (
        <Modal titulo={textoDefensa(ver)} onClose={() => setVer(null)}
          pie={ver.id ? <button className="btn peligro" onClick={() => { upd((x) => { x.defensas = (x.defensas ?? []).filter((d) => d.id !== ver.id); }); setVer(null); }}>{L('Quitar', 'Убрать')}</button> : undefined}>
          <p><b>{L(TIPOS_DEFENSA.find((t) => t.id === ver.tipo)!.es, TIPOS_DEFENSA.find((t) => t.id === ver.tipo)!.ru)}</b></p>
          <p className="nota">{L('Origen', 'Источник')}: {ver.origen}</p>
          {!ver.id && <p className="nota pequena">{L('Sale sola de tus rasgos.', 'Берётся из твоих особенностей автоматически.')}</p>}
        </Modal>
      )}
      {nueva && (
        <Modal titulo={L('Añadir resistencia, inmunidad…', 'Добавить сопротивление, иммунитет…')} onClose={() => setNueva(null)}
          pie={<button className="btn primario" disabled={!nueva.que.trim()} onClick={() => {
            upd((x) => { x.defensas = [...(x.defensas ?? []), { id: uid(), tipo: nueva.tipo, que: nueva.que.trim(), ...(nueva.tipo === 'reduccion' && nueva.valor ? { valor: parseInt(nueva.valor, 10) } : {}), ...(nueva.origen.trim() ? { origen: nueva.origen.trim() } : {}) }]; });
            setNueva(null);
          }}>{L('Añadir', 'Добавить')}</button>}>
          <Etiqueta texto="Tipo">
            <select className="campo" value={nueva.tipo} onChange={(e) => setNueva({ ...nueva, tipo: e.target.value as TipoDefensa })}>
              {TIPOS_DEFENSA.map((t) => <option key={t.id} value={t.id}>{L(t.es, t.ru)}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta texto="Daño o efecto">
            <select className="campo" value={TIPOS_DANO.includes(nueva.que) || nueva.que === 'Daño físico' ? nueva.que : nueva.que ? '__otro' : ''} onChange={(e) => setNueva({ ...nueva, que: e.target.value === '__otro' ? ' ' : e.target.value })}>
              <option value="" />
              {['Daño físico', ...TIPOS_DANO.filter((t) => t !== 'Verdadero')].map((t) => <option key={t} value={t}>{t}</option>)}
              <option value="__otro">{L('Otro (escribir)…', 'Другое (написать)…')}</option>
            </select>
          </Etiqueta>
          {nueva.que && !TIPOS_DANO.includes(nueva.que) && nueva.que !== 'Daño físico' && <Etiqueta texto="Escribe cuál"><Texto valor={nueva.que.trimStart()} set={(s) => setNueva({ ...nueva, que: s || ' ' })} placeholder="Envenenado, conjuros…" /></Etiqueta>}
          {nueva.tipo === 'reduccion' && <Etiqueta texto="Cantidad (RD)"><Texto numerico valor={nueva.valor} set={(s) => setNueva({ ...nueva, valor: s })} /></Etiqueta>}
          <Etiqueta texto="Origen (opcional)"><Texto valor={nueva.origen} set={(s) => setNueva({ ...nueva, origen: s })} placeholder="Poción, objeto, conjuro…" /></Etiqueta>
        </Modal>
      )}
    </Seccion>
  );
}
