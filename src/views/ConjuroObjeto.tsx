import { useState } from 'react';
import { L } from '../i18n';
import { td } from '../datosRu';
import { useDatos, type Conjuro } from '../data';
import { Buscador } from '../ui';
import type { ConjuroDeObjeto, RecargaCargas } from '../types';

const RECARGAS: { id: RecargaCargas; es: string; ru: string }[] = [
  { id: 'largo', es: 'En descanso largo', ru: 'Долгий отдых' }, { id: 'corto', es: 'En descanso corto', ru: 'Короткий отдых' }, { id: 'manual', es: 'A mano', ru: 'Вручную' },
];

/** Mejora «Concede un conjuro»: elegir un conjuro del manual o crear uno propio, y sus usos (ilimitados o cargas). */
export function EditorConjuroObjeto({ c, set }: { c?: ConjuroDeObjeto; set: (c: ConjuroDeObjeto | undefined) => void }) {
  const todos = useDatos<Conjuro[]>('spells');
  const [buscando, setBuscando] = useState(!c?.nombre);
  const propio = c?.descripcion !== undefined;
  if (buscando || !c) return (
    <div className="conjuro-objeto">
      {!todos ? <p className="nota">{L('Cargando conjuros…', 'Загружаю заклинания…')}</p> : (
        <Buscador<Conjuro> items={todos} texto={(x) => x.nombre} placeholder={L('Busca el conjuro…', 'Найди заклинание…')} crear={L('conjuro', 'заклинание')}
          render={(x) => <span className="res-conjuro"><strong>{td(x.nombre)}</strong><small>{x.nivel ? L(`Nivel ${x.nivel}`, `${x.nivel} уровень`) : L('Truco', 'Заговор')} · {td(x.escuela)}</small></span>}
          onElegir={(x) => { set(typeof x === 'string' ? { nombre: x || L('Conjuro nuevo', 'Новое заклинание'), nivel: 1, descripcion: '', ...(c?.cargas ? { cargas: c.cargas } : {}) } : { nombre: x.nombre, nivel: x.nivel, ...(c?.cargas ? { cargas: c.cargas } : {}) }); setBuscando(false); }} />
      )}
      {c?.nombre && <button type="button" className="btn enlace pequeno" onClick={() => setBuscando(false)}>{L('Cancelar', 'Отмена')}</button>}
    </div>
  );
  return (
    <div className="conjuro-objeto">
      <div className="fila-conjuro-objeto">
        <strong>✨ {td(c.nombre)}</strong>
        <small>{c.nivel ? L(`Nivel ${c.nivel}`, `${c.nivel} уровень`) : L('Truco', 'Заговор')}{propio ? L(' · propio', ' · своё') : ''}</small>
        <button type="button" className="btn enlace pequeno" onClick={() => setBuscando(true)}>{L('Cambiar', 'Сменить')}</button>
      </div>
      {propio && <>
        <label className="etiqueta"><span>{L('Nombre', 'Название')}</span>
          <input className="campo" value={c.nombre} onChange={(e) => set({ ...c, nombre: e.target.value })} />
        </label>
        <label className="etiqueta"><span>{L('Nivel', 'Уровень')}</span>
          <select className="campo" value={c.nivel} onChange={(e) => set({ ...c, nivel: +e.target.value })}>
            {Array.from({ length: 10 }, (_, k) => <option key={k} value={k}>{k ? k : L('Truco', 'Заговор')}</option>)}
          </select>
        </label>
        <label className="etiqueta"><span>{L('Qué hace', 'Что делает')}</span>
          <textarea className="campo" rows={4} value={c.descripcion} placeholder={L('Tiempo, alcance, daño, salvación…', 'Время, дистанция, урон, спасбросок…')} onChange={(e) => set({ ...c, descripcion: e.target.value })} />
        </label>
      </>}
      <div className="fila-2 alineada">
        <label className="etiqueta"><span>{L('Usos', 'Использования')}</span>
          <select className="campo" value={c.cargas ? 'cargas' : 'ilimitado'} onChange={(e) => { const y = { ...c }; if (e.target.value === 'cargas') y.cargas = { max: 1, recarga: 'largo' }; else delete y.cargas; set(y); }}>
            <option value="ilimitado">{L('Ilimitados', 'Без ограничений')}</option>
            <option value="cargas">{L('Con cargas', 'С зарядами')}</option>
          </select>
        </label>
        {c.cargas && <label className="etiqueta"><span>{L('Cargas', 'Заряды')}</span>
          <input className="campo" inputMode="numeric" value={c.cargas.max || ''} onChange={(e) => set({ ...c, cargas: { ...c.cargas!, max: Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1) } })} />
        </label>}
      </div>
      {c.cargas && <label className="etiqueta"><span>{L('Se recargan', 'Восстанавливаются')}</span>
        <select className="campo" value={c.cargas.recarga} onChange={(e) => set({ ...c, cargas: { ...c.cargas!, recarga: e.target.value as RecargaCargas } })}>
          {RECARGAS.map((r) => <option key={r.id} value={r.id}>{L(r.es, r.ru)}</option>)}
        </select>
      </label>}
      <p className="nota pequena">{L('Sale en Conjuros → «Otros conjuros» mientras tengas el objeto, y solo se puede lanzar con él equipado.', 'Появится в «Заклинания → Другие» пока предмет у тебя; накладывать можно, только когда он надет.')}</p>
    </div>
  );
}
