import { useEffect, useState } from 'react';
import { L } from '../i18n';
import { Modal } from '../ui';
import { TIPOS_PAQUETE, codigoPaquete, cuantos, leerPaquete, nombreElemento, type ElementoPaquete, type Paquete } from '../paquete';

/** Botones de una biblioteca: Importar, Exportar todo y Exportar varios (eligiendo cuáles). */
export function BarraBiblioteca({ elementos, onImportar, textoImportar }: { elementos: ElementoPaquete[]; onImportar: (p: Paquete) => Promise<string | void> | string | void; textoImportar: string }) {
  const [modal, setModal] = useState<null | 'importar' | 'todo' | 'varios'>(null);
  return (
    <div className="barra-biblioteca">
      <button type="button" className="btn" onClick={() => setModal('importar')}>📥 {L('Importar', 'Импорт')}</button>
      <button type="button" className="btn" disabled={!elementos.length} onClick={() => setModal('todo')}>📤 {L('Exportar todo', 'Экспорт всего')}</button>
      <button type="button" className="btn" disabled={!elementos.length} onClick={() => setModal('varios')}>☑️ {L('Exportar elementos', 'Экспорт выбранного')}</button>
      {modal === 'importar' && <ModalImportarPaquete texto={textoImportar} onImportar={onImportar} onClose={() => setModal(null)} />}
      {modal === 'todo' && <ModalExportarPaquete elementos={elementos} onClose={() => setModal(null)} />}
      {modal === 'varios' && <ModalElegirExportar elementos={elementos} onClose={() => setModal(null)} />}
    </div>
  );
}

/** Botón «Exportar» de un solo elemento. */
export function BotonExportarUno({ e }: { e: ElementoPaquete }) {
  const [abierto, setAbierto] = useState(false);
  return <>
    <button type="button" className="btn pequeno" onClick={() => setAbierto(true)}>📤 {L('Exportar', 'Экспорт')}</button>
    {abierto && <ModalExportarPaquete elementos={[e]} onClose={() => setAbierto(false)} />}
  </>;
}

const iconoDe = (t: ElementoPaquete['tipo']) => TIPOS_PAQUETE.find((x) => x.id === t)?.icono ?? '';

function ModalElegirExportar({ elementos, onClose }: { elementos: ElementoPaquete[]; onClose: () => void }) {
  const [sel, setSel] = useState<number[]>([]);
  const [listo, setListo] = useState<ElementoPaquete[] | null>(null);
  if (listo) return <ModalExportarPaquete elementos={listo} onClose={onClose} />;
  const tipos = TIPOS_PAQUETE.filter((t) => elementos.some((e) => e.tipo === t.id));
  const alternar = (i: number) => setSel((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i]));
  return (
    <Modal titulo={L('Exportar elementos', 'Экспорт выбранного')} onClose={onClose}
      pie={<button className="btn primario" disabled={!sel.length} onClick={() => setListo(sel.sort((a, b) => a - b).map((i) => elementos[i]))}>📤 {L(`Exportar ${sel.length}`, `Экспорт: ${sel.length}`)}</button>}>
      <p className="nota">{L('Marca lo que quieres exportar.', 'Отметь, что экспортировать.')}</p>
      <details className="multi-select" open>
        <summary className="campo">{sel.length ? L(`${sel.length} elegidos`, `Выбрано: ${sel.length}`) : L('— Ninguno elegido —', '— Ничего не выбрано —')}</summary>
        <div className="multi-opciones">
          {tipos.map((t) => {
            const idx = elementos.map((e, i) => (e.tipo === t.id ? i : -1)).filter((i) => i >= 0);
            const todos = idx.every((i) => sel.includes(i));
            return (
              <div key={t.id} className="grupo-exportar">
                <label className="multi-opcion grupo">
                  <input type="checkbox" checked={todos} onChange={() => setSel((l) => (todos ? l.filter((i) => !idx.includes(i)) : [...new Set([...l, ...idx])]))} />
                  <span><strong>{t.icono} {L(t.es, t.ru)}</strong> <small>({idx.length})</small></span>
                </label>
                {idx.map((i) => (
                  <label key={i} className={`multi-opcion sangria ${sel.includes(i) ? 'activa' : ''}`}>
                    <input type="checkbox" checked={sel.includes(i)} onChange={() => alternar(i)} />
                    <span>{elementos[i].nombre}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      </details>
    </Modal>
  );
}

function ModalExportarPaquete({ elementos, onClose }: { elementos: ElementoPaquete[]; onClose: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { codigoPaquete(elementos).then(setCodigo); }, [elementos]);
  const copiar = async () => { try { await navigator.clipboard.writeText(codigo); setCopiado(true); } catch { /* sin permiso */ } };
  const titulo = elementos.length === 1 ? L(`Exportar «${elementos[0].nombre}»`, `Экспорт «${elementos[0].nombre}»`) : L(`Exportar ${elementos.length} elementos`, `Экспорт: ${elementos.length}`);
  return (
    <Modal titulo={titulo} onClose={onClose}
      pie={<button className="btn primario" disabled={!codigo} onClick={copiar}>{copiado ? '✓ ' + L('Copiado', 'Скопировано') : '📋 ' + L('Copiar código', 'Скопировать код')}</button>}>
      <p className="nota">{L('Copia este código y pégalo en «📥 Importar» de otra biblioteca: la personal de un personaje (pestaña Biblioteca) o la de una campaña (página del máster).', 'Скопируй код и вставь его в «📥 Импорт» другой библиотеки: личной (вкладка «Библиотека») или кампании (страница мастера).')}</p>
      {elementos.length > 1 && <p className="nota pequena">{elementos.map((e) => `${iconoDe(e.tipo)} ${e.nombre}`).join(' · ')}</p>}
      <textarea className="campo codigo-criatura" readOnly value={codigo} rows={5} onFocus={(e) => e.target.select()} />
    </Modal>
  );
}

function ModalImportarPaquete({ texto, onImportar, onClose }: { texto: string; onImportar: (p: Paquete) => Promise<string | void> | string | void; onClose: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [p, setP] = useState<Paquete | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leer = (t: string) => { setCodigo(t); setP(null); setError(''); if (t.trim()) leerPaquete(t).then(setP).catch((e) => setError((e as Error).message)); };
  const importar = async () => {
    if (!p) return;
    setOcupado(true);
    try { const msg = await onImportar(p); onClose(); if (msg) alert(msg); } catch (e) { alert((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo={L('Importar', 'Импорт')} onClose={onClose}
      pie={<button className="btn primario" disabled={!p || ocupado} onClick={importar}>📥 {texto}</button>}>
      <p className="nota">{L('Pega el código que te dio «Exportar» en otra biblioteca (también valen los códigos antiguos de objetos y criaturas).', 'Вставь код из «Экспорта» другой библиотеки (старые коды предметов и существ тоже подходят).')}</p>
      <textarea className="campo codigo-criatura" rows={5} autoFocus value={codigo} onChange={(e) => leer(e.target.value)} placeholder="DB1…" />
      {error && <p className="error">{error}</p>}
      {p && <div className="nota">
        <p>✓ {L(`${cuantos(p)} elementos`, `${cuantos(p)} эл.`)}:</p>
        <ul className="lista-importar">{TIPOS_PAQUETE.filter((t) => p[t.id]?.length).map((t) => (
          <li key={t.id}>{t.icono} <strong>{L(t.es, t.ru)}</strong>: {(p[t.id] as { nombre?: string; es?: string }[]).map(nombreElemento).join(', ')}</li>
        ))}</ul>
      </div>}
    </Modal>
  );
}
