import { useState } from 'react';
import { useFicha } from './Ficha';
import { Etiqueta, Modal, Numero } from '../ui';
import { ModalDejar } from './Alijos';
import { cabeEnMochila, capacidadCinturon, espaciosUsados, meterEnMochila } from '../rules';
import type { Item, Personaje } from '../types';
import { L } from '../i18n';
import { td } from '../datosRu';
import { CAP_CONTENEDOR, PILA_MUNICION_CINTURON, aceptaMunicion, esContenedor, fuentesRelleno, hueco, huecoEnContenedores, itemMunicion, meterMunicionCinturon, nombreMunicion, plantilla, porId, rellenar, vaciar } from '../municion';

/** Rellenar un contenedor de munición: pregunta de dónde sale la munición (mochila, cinturón u otro contenedor). */
export function ModalRellenar({ contId, onClose }: { contId: string; onClose: () => void }) {
  const { p, upd } = useFicha();
  const cont = porId(p, contId);
  if (!cont) return null;
  const fuentes = fuentesRelleno(p, cont);
  const lleno = !hueco(cont);
  const zona = (z: string) => z === 'mochila' ? L('mochila', 'рюкзак') : z === 'cinturon' ? L('cinturón', 'пояс') : L('equipo', 'снаряжение');
  return (
    <Modal titulo={L(`Rellenar: ${td(cont.nombre)}`, `Пополнить: ${td(cont.nombre)}`)} onClose={onClose}>
      <p>🏹 {L('Lleva', 'Внутри')} <strong>{cont.municion ?? 0}/{CAP_CONTENEDOR}</strong>{cont.municion ? ` (${td(nombreMunicion(cont))})` : ''}.</p>
      {lleno ? <p className="nota">{L('Ya está lleno.', 'Уже полон.')}</p>
        : fuentes.length === 0 ? <p className="error">{L(`No tienes ${td(nombreMunicion(cont)).toLowerCase()} para rellenarlo (ni en la mochila, ni en el cinturón, ni en otro contenedor).`, `Нечем пополнить: нет «${td(nombreMunicion(cont))}» ни в рюкзаке, ни на поясе, ни в другом контейнере.`)}</p>
        : <>
          <p>{L(`¿De dónde quieres rellenar ${td(cont.nombre).toLowerCase()}?`, `Откуда пополнить «${td(cont.nombre)}»?`)}</p>
          <div className="lista-opciones">
            {fuentes.map((f) => <button key={f.id} className="btn" onClick={() => { upd((x) => { rellenar(x, contId, f.id); }); onClose(); }}>
              {f.contenedor ? '🏹 ' : ''}{td(f.nombre)} <small>({zona(f.zona)} · {f.disponible}{f.contenedor ? L(' dentro', ' внутри') : ''}) → +{Math.min(f.disponible, hueco(cont))}</small>
            </button>)}
          </div>
        </>}
    </Modal>
  );
}

/** Vaciar un contenedor: cuánta munición sacas y adónde va (mochila, cinturón, otro contenedor, suelo o alijo, o tirarla). */
export function ModalVaciar({ contId, onClose }: { contId: string; onClose: () => void }) {
  const { p, upd } = useFicha();
  const cont = porId(p, contId);
  const [n, setN] = useState(cont?.municion ?? 1);
  const [dejar, setDejar] = useState(false);
  if (!cont || !(cont.municion ?? 0)) return null;
  const k = Math.max(1, Math.min(n, cont.municion!));
  const nombre = nombreMunicion(cont);
  const pieza = itemMunicion(nombre, k);
  const otros = [...p.mochila, ...p.cinturon.items, ...(Object.values(p.equipo) as (Item | null)[])].filter((c): c is Item => esContenedor(c) && c.id !== contId && aceptaMunicion(c, nombre) && hueco(c) > 0);
  const libresCint = Math.max(0, capacidadCinturon(p) - espaciosUsados(p.cinturon.items));
  const cabeCint = huecoEnContenedores(p.cinturon.items.filter((c) => c.id !== contId), pieza) + libresCint * PILA_MUNICION_CINTURON >= k;
  const hecho = (f: (x: Personaje) => void) => { upd(f); onClose(); };
  if (dejar) return <ModalDejar it={pieza} sacar={(x, m) => vaciar(x, contId, m)} onClose={onClose} />;
  return (
    <Modal titulo={L(`Vaciar: ${td(cont.nombre)}`, `Высыпать: ${td(cont.nombre)}`)} onClose={onClose}>
      <p>🏹 {L('Lleva', 'Внутри')} <strong>{cont.municion}/{CAP_CONTENEDOR}</strong> ({td(nombre)}).</p>
      <Etiqueta texto={L(`¿Cuántas quieres vaciar? (1–${cont.municion})`, `Сколько высыпать? (1–${cont.municion})`)}><Numero valor={k} min={1} max={cont.municion} set={setN} /></Etiqueta>
      <p>{L('¿Dónde las quieres?', 'Куда их деть?')}</p>
      <div className="lista-opciones">
        <button className="btn" onClick={() => { if (!cabeEnMochila(p, pieza)) { alert(L('No caben en la mochila.', 'В рюкзак не помещаются.')); return; } hecho((x) => { const y = vaciar(x, contId, k); if (y) meterEnMochila(x, y, contId); }); }}>🎒 {L('A la mochila', 'В рюкзак')}</button>
        <button className="btn" onClick={() => { if (!cabeCint) { alert(L('No caben en el cinturón (la munición suelta ocupa un espacio cada una).', 'На пояс не помещаются (каждый боеприпас без контейнера занимает ячейку).')); return; } hecho((x) => { const y = vaciar(x, contId, k); if (y) meterMunicionCinturon(x, y, contId); }); }}>🎗️ {L('Al cinturón', 'На пояс')}</button>
        {otros.map((c) => <button key={c.id} className="btn" onClick={() => hecho((x) => { const y = vaciar(x, contId, Math.min(k, hueco(c))); const d = porId(x, c.id); if (y && d) { if (!(d.municion ?? 0)) d.municionItem = plantilla(y); d.municion = (d.municion ?? 0) + y.cantidad; d.municionDe = y.nombre; } })}>🏹 {L('A otro contenedor', 'В другой контейнер')}: {td(c.nombre)} <small>({c.municion ?? 0}/{CAP_CONTENEDOR}{k > hueco(c) ? L(`, caben ${hueco(c)}`, `, влезет ${hueco(c)}`) : ''})</small></button>)}
        <button className="btn" onClick={() => setDejar(true)}>🪨 {L('Al suelo o a un alijo', 'На пол или в тайник')}</button>
        <button className="btn peligro" onClick={() => { if (confirm(L(`¿Tirar ${k} ${td(nombre).toLowerCase()}? Se pierden.`, `Выбросить ${k}? Они пропадут.`))) hecho((x) => { vaciar(x, contId, k); }); }}>🗑 {L('Tirarlas (se pierden)', 'Выбросить (пропадут)')}</button>
      </div>
    </Modal>
  );
}
