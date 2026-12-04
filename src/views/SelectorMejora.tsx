import { useState } from 'react';
import { createPortal } from 'react-dom';
import { L } from '../i18n';
import { tr } from '../ru';
import { Modal } from '../ui';

type Opcion = { id: string; es: string; ru: string; grupo: string };

/** Icono de cada categoría de mejoras. */
const ICONO: Record<string, string> = {
  Recursos: '❤️', Combate: '⚔️', Velocidad: '👟', Características: '💪', Salvaciones: '🛡️', Habilidades: '🎯',
  Competencias: '🎓', Pericia: '⭐', 'Por turno': '⏳', Conjuros: '✨', Otros: '📝',
};
const DESCRIPCION: Record<string, [string, string]> = {
  Recursos: ['PG y maná máximos', 'Хиты и мана'], Combate: ['CA, iniciativa, ataque, daño y conjuros', 'КД, инициатива, атака, урон'],
  Velocidad: ['Andar, correr, trepar, nadar, volar', 'Ходьба, бег, лазание…'], Características: ['FUE, DES, CON, INT, SAB, CAR', 'Характеристики'],
  Salvaciones: ['Bonus a tiradas de salvación', 'Бонус к спасброскам'], Habilidades: ['Bonus a habilidades', 'Бонус к навыкам'],
  Competencias: ['Armas, armaduras, herramientas, habilidades, salvaciones', 'Владения'], Pericia: ['En una habilidad', 'В навыке'],
  'Por turno': ['Ataques y conjuros por turno', 'Атаки и заклинания за ход'], Conjuros: ['Te da un conjuro', 'Даёт заклинание'], Otros: ['Una nota de texto', 'Заметка'],
};

/** Dentro de cada categoría, apartados para que no salga una lista enorme. */
function apartado(o: Opcion): string {
  const id = o.id;
  if (o.grupo === 'Combate') return id.startsWith('arma:') ? L('Solo esta arma', 'Только это оружие') : /onj/.test(id) ? L('Conjuros', 'Заклинания') : id === 'CA' || id === 'iniciativa' ? L('Defensa e iniciativa', 'Защита и инициатива') : L('Con armas', 'Оружием');
  if (o.grupo === 'Competencias') return id.startsWith('comp:hab:') ? L('Habilidades', 'Навыки') : id.startsWith('comp:salv:') ? L('Salvaciones', 'Спасброски') : L('Armas, armaduras y herramientas', 'Оружие, доспехи, инструменты');
  if (o.grupo === 'Habilidades' || o.grupo === 'Salvaciones' || o.grupo === 'Características') return /todas|fisicas|mentales|cognitivas|sociales/.test(id) ? L('En grupo', 'Группой') : L('Una sola', 'По одной');
  return '';
}
/** Nombre corto en el botón (la categoría ya dice el resto). */
const corto = (o: Opcion) => L(o.es, o.ru)
  .replace(/^Competencia (en|con) (la salvación de )?/i, '').replace(/^Pericia en /i, '').replace(/^Salvación de /i, '')
  .replace(/\s*\((solo esta arma)\)/i, '').replace(/^./, (x) => x.toUpperCase());

export const iconoMejora = (grupo: string) => ICONO[grupo] ?? '✨';

/** Ventana para elegir una mejora: primero la categoría (con iconos), luego la mejora; o se busca escribiendo. */
export function SelectorMejora({ opciones, actual, onElegir, onClose }: { opciones: Opcion[]; actual?: string; onElegir: (id: string) => void; onClose: () => void }) {
  const grupos = [...new Set(opciones.map((o) => o.grupo))];
  const [grupo, setGrupo] = useState<string | null>(opciones.find((o) => o.id === actual)?.grupo ?? null);
  const [q, setQ] = useState('');
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const encontradas = q.trim() ? opciones.filter((o) => norm(L(o.es, o.ru) + ' ' + tr(o.grupo)).includes(norm(q.trim()))) : null;
  const chip = (o: Opcion, largo = false) => (
    <button key={o.id} type="button" className={`chip-mejora ${o.id === actual ? 'activa' : ''}`} title={L(o.es, o.ru)} onClick={() => { onElegir(o.id); onClose(); }}>
      {largo && <span className="chip-icono">{iconoMejora(o.grupo)}</span>}{largo ? L(o.es, o.ru) : corto(o)}
    </button>
  );
  const enGrupo = grupo ? opciones.filter((o) => o.grupo === grupo) : [];
  const apartados = [...new Set(enGrupo.map(apartado))];
  return createPortal(
    <Modal titulo={grupo && !encontradas ? <>{ICONO[grupo]} {tr(grupo)}</> : L('✨ Elige la mejora', '✨ Выбери бонус')} onClose={onClose}>
      <input className="campo buscar-mejora" placeholder={L('Buscar: sigilo, CA, fuego, velocidad…', 'Поиск…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {encontradas ? (
        <div className="chips-mejora">{encontradas.length ? encontradas.slice(0, 40).map((o) => chip(o, true)) : <p className="nota">{L('No hay ninguna con ese nombre.', 'Ничего не найдено.')}</p>}</div>
      ) : grupo ? <>
        <button type="button" className="btn enlace pequeno volver-mejora" onClick={() => setGrupo(null)}>‹ {L('Todas las categorías', 'Все категории')}</button>
        {apartados.map((a) => (
          <div key={a || '-'} className="apartado-mejora">
            {a && <h5>{a}</h5>}
            <div className="chips-mejora">{enGrupo.filter((o) => apartado(o) === a).map((o) => chip(o))}</div>
          </div>
        ))}
      </> : (
        <div className="rejilla-categorias">
          {grupos.map((g) => (
            <button key={g} type="button" className={`categoria-mejora ${opciones.find((o) => o.id === actual)?.grupo === g ? 'activa' : ''}`} onClick={() => setGrupo(g)}>
              <span className="cat-icono">{ICONO[g] ?? '✨'}</span>
              <strong>{tr(g)}</strong>
              <small>{DESCRIPCION[g] ? L(...DESCRIPCION[g]) : ''}</small>
            </button>
          ))}
        </div>
      )}
    </Modal>,
    document.body,
  );
}
