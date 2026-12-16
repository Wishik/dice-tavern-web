import { imagenRaza, retratoRaza } from '../imagenesRazas';
import { aplicarClase, aplicarRaza, aplicarSubclase, aplicarTrasfondo } from '../creacion';
import { Fragment, useRef, useState } from 'react';
import { Bloq, useFicha } from './Ficha';
import { useDados } from '../dice';
import { Etiqueta, Modal, Numero, PuntoRojo, Seccion, Texto, TextoLargo, comprimirFoto } from '../ui';
import { listaIdiomas, HUECOS_IDIOMAS_ANTIGUOS, type Hueco } from '../rules';
import { car, HABILIDADES, HUECOS_IDIOMAS, HUECOS_OFICIOS, HUECOS_PROFESIONES, aplicarConjuntoEstandar, aplicarExperiencia, caracteristicasSinTocar, huecoDisponible, idHabilidad, cambiarNivel, nivelObjetivo, huecosIdiomaRaza, idiomaRaza, idiomasDeTexto, pgPorDefecto, pxParaSubir, RASGOS_IDIOMA } from '../rules';
import { ATRIBUTOS, type Atributo, type Personaje } from '../types';
import { buscarClase, buscarRaza } from '../avisos';
import { L, T, idioma, RU_ATRIBUTOS, RU_CLASES, RU_RAZAS } from '../i18n';
import { tr } from '../ru';
import { td } from '../datosRu';
import { Competencias } from './Competencias';
import { Elecciones } from './Elecciones';
import { eleccionesDe, idiomasElegidos } from '../elecciones';
import { GANAS_MULTICLASE, clasesDe, cumpleRequisito, esMulticlase, textoRequisito } from '../multiclase';

const ABREV: Record<string, Atributo> = { FUE: 'FUE', DES: 'DES', CON: 'CON', INT: 'INT', SAB: 'SAB', CAR: 'CAR' };

export function TabPersonaje() {
  const { p, upd, clases, razas, trasfondos, avisos, bloqueado } = useFicha();
  const [info, setInfo] = useState<'raza' | 'clase' | 'trasfondo' | null>(null);
  const [verExp, setVerExp] = useState(false);
  const [errFoto, setErrFoto] = useState('');
  const inputFoto = useRef<HTMLInputElement>(null);
  const clase = buscarClase(clases, p.clase);
  const nivelPrincipal = clasesDe(p)[0]?.nivel ?? p.nivel;
  const [nuevaClase, setNuevaClase] = useState(false);
  const raza = buscarRaza(razas, p.raza);
  const tras = trasfondos?.find((t) => t.nombre === p.trasfondoEstilo);
  const elegirRaza = (nombre: string) => upd((x) => { aplicarRaza(x, nombre, razas, clases); });
  const elegirClase = (nombre: string) => upd((x) => { aplicarClase(x, nombre, clases); });
  const elegirTrasfondo = (nombre: string) => upd((x) => { aplicarTrasfondo(x, nombre, trasfondos); });

  return (
    <div className="tab">
      <Seccion titulo="Hoja de personaje">
        <div className="cabecera-personaje">
          <button className="retrato grande" onClick={() => inputFoto.current?.click()} title={L('Cambiar foto', 'Сменить фото')}>
            {p.foto ? <img src={p.foto} alt="Retrato" /> : <span className="sin-foto">📷<small>{L('Añadir foto', 'Добавить фото')}</small></span>}
          </button>
          <input ref={inputFoto} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            try { const url = await comprimirFoto(f); upd((x) => { x.foto = url; }); setErrFoto(''); } catch (er) { setErrFoto((er as Error).message); }
            e.target.value = '';
          }} />
          <div className="datos-basicos">
            <Etiqueta texto="Nombre"><Texto valor={p.nombre} set={(s) => upd((x) => { x.nombre = s; })} /></Etiqueta>
            <div className="fila-2">
              <Etiqueta texto="Nivel"><Bloq><NivelPasos /></Bloq></Etiqueta>
              <Etiqueta texto="Exp."><button type="button" className="campo boton-exp" onClick={() => setVerExp(true)}>{p.exp}{pxParaSubir(p.nivel) !== null && <small> / {pxParaSubir(p.nivel)}</small>}</button></Etiqueta>
            </div>
            {pxParaSubir(p.nivel) !== null && <div className="barra-exp"><div style={{ width: `${Math.min(100, (p.exp / pxParaSubir(p.nivel)!) * 100)}%` }} /></div>}
          </div>
        </div>
        {verExp && <ModalExperiencia onClose={() => setVerExp(false)} />}
        <div className="fila-botones-foto">
          {p.foto && <button className="btn enlace pequeno" onClick={() => upd((x) => { x.foto = ''; })}>{L('Quitar foto', 'Убрать фото')}</button>}
          {retratoRaza(p.raza) && p.foto !== retratoRaza(p.raza) && <button className="btn enlace pequeno" onClick={() => upd((x) => { x.foto = retratoRaza(x.raza); })}>🖼 {L(`Usar el retrato de ${p.raza}`, `Портрет расы: ${T(RU_RAZAS, p.raza)}`)}</button>}
        </div>
        {errFoto && <p className="error">{errFoto}</p>}
        <div className="rejilla-campos">
          <Etiqueta texto="Raza">
            <div className="con-boton">
              <Bloq><select className="campo" value={razas?.razas.some((r) => r.nombre === p.raza) ? p.raza : p.raza ? '__otra' : ''} onChange={(e) => e.target.value !== '__otra' && elegirRaza(e.target.value)}>
                <option value="">{L('— Elige —', '— Выбери —')}</option>
                {razas?.razas.map((r) => <option key={r.nombre} value={r.nombre}>{T(RU_RAZAS, r.nombre)}</option>)}
                {p.raza && !raza && <option value="__otra">{p.raza}</option>}
              </select></Bloq>
              {raza && <button className="btn icono" onClick={() => setInfo('raza')} title={L('Ver raza', 'О расе')}>ⓘ</button>}
            </div>
          </Etiqueta>
          <Etiqueta texto={esMulticlase(p) ? L(`Clase principal (nivel ${nivelPrincipal})`, `Основной класс (${nivelPrincipal} ур.)`) : 'Clase'}>
            <div className="con-boton">
              <Bloq><select className="campo" value={p.clase} onChange={(e) => elegirClase(e.target.value)}>
                <option value="">{L('— Elige —', '— Выбери —')}</option>
                {clases?.map((c) => <option key={c.nombre} value={c.nombre}>{T(RU_CLASES, c.nombre)}</option>)}
              </select></Bloq>
              {clase && <button className="btn icono" onClick={() => setInfo('clase')} title={L('Ver clase', 'О классе')}>ⓘ</button>}
            </div>
          </Etiqueta>
          {clase && (
            <Etiqueta texto={L(`Subclase${nivelPrincipal < 3 ? ' (nivel 3)' : ''}`, `Подкласс${nivelPrincipal < 3 ? ' (3 уровень)' : ''}`)}>
              <div className="con-boton">
                <Bloq si={!!p.subclase}><select className="campo" value={p.subclase} disabled={nivelPrincipal < 3 && !p.subclase} title={nivelPrincipal < 3 ? L('La subclase se elige a nivel 3', 'Подкласс выбирается на 3 уровне') : undefined} onChange={(e) => upd((x) => { aplicarSubclase(x, x.clase, e.target.value); })}>
                  <option value="">{L('— Ninguna —', '— Нет —')}</option>
                  {clase.subclases.map((s) => <option key={s.nombre} value={s.nombre}>{td(s.nombre)}</option>)}
                </select></Bloq>
                {avisos.subclase && <PuntoRojo titulo="A nivel 3 eliges subclase" />}
              </div>
            </Etiqueta>
          )}
          {clase && <Multiclase abrir={nuevaClase} setAbrir={setNuevaClase} />}
          <Etiqueta texto="Tamaño"><Bloq><Texto valor={p.tamano} set={(s) => upd((x) => { x.tamano = s; })} /></Bloq></Etiqueta>
          <Etiqueta texto="Edad"><Texto numerico valor={p.edad} set={(s) => upd((x) => { x.edad = s; })} /></Etiqueta>
        </div>
      </Seccion>

      <Elecciones soloPendientes />

      <Seccion titulo="Trasfondo">
        <Etiqueta texto="Estilo de trasfondo (opcional)">
          <div className="con-boton">
            <Bloq><select className="campo" value={p.trasfondoEstilo} onChange={(e) => elegirTrasfondo(e.target.value)}>
              <option value="">{L('— Ninguno —', '— Нет —')}</option>
              {trasfondos?.map((t) => <option key={t.nombre} value={t.nombre}>{td(t.nombre)}</option>)}
            </select></Bloq>
            {tras && <button className="btn icono" onClick={() => setInfo('trasfondo')}>ⓘ</button>}
          </div>
        </Etiqueta>
        {tras?.personalizado && <p className="nota">{L('Trasfondo hecho a medida: 2 habilidades y una dote de origen cualquiera (consulta con tu Dungeon Master).', 'Предыстория на заказ: 2 любых навыка и любая черта (посоветуйся с Мастером).')}{(p.habTrasfondo ?? []).length > 0 && <> {L('Habilidades', 'Навыки')}: {(p.habTrasfondo ?? []).map((id) => td(HABILIDADES.find((h) => h.id === id)?.nombre ?? id)).join(', ')}.</>}</p>}
        {tras && !tras.personalizado && <p className="nota">{L('Competencia en', 'Владение:')} {tras.habilidades.map(td).join(L(' y ', ' и '))}. {L('Dote de origen a elegir:', 'Черта происхождения на выбор:')} {tras.dotes.map(td).join(', ')}.</p>}
        <Etiqueta texto="Resumen"><Texto multilinea filas={5} valor={p.trasfondo} set={(s) => upd((x) => { x.trasfondo = s; })} placeholder="¿Quién te crió? ¿Qué te llevó a la aventura?" /></Etiqueta>
      </Seccion>

      <Seccion titulo="Rasgos de personalidad">
        <Texto multilinea filas={3} valor={p.personalidad} set={(s) => upd((x) => { x.personalidad = s; })} />
      </Seccion>

      <Competencias />

      <Seccion titulo="Alineamiento">
        <Alineamiento p={p} set={(a) => upd((x) => { x.alineamiento = a; })} />
      </Seccion>

      <Seccion titulo="Idiomas" aviso={avisos.idiomas}>
        <IdiomasEditor />
      </Seccion>
      <div className="fila-2-tarjetas">
        <Seccion titulo="Oficios" aviso={avisos.oficios}>
          <Huecos huecos={HUECOS_OFICIOS} valores={p.oficios} set={(k, v) => upd((x) => { x.oficios[k] = v; })} p={p} />
        </Seccion>
        <Seccion titulo="Profesiones" aviso={avisos.profesiones}>
          <Huecos huecos={HUECOS_PROFESIONES} valores={p.profesiones} set={(k, v) => upd((x) => { x.profesiones[k] = v; })} p={p} />
        </Seccion>
      </div>

      {info === 'raza' && raza && (
        <Modal titulo={T(RU_RAZAS, raza.nombre)} onClose={() => setInfo(null)}>
          {imagenRaza(raza.nombre) && <img className="imagen-raza" src={imagenRaza(raza.nombre)} alt={raza.nombre} loading="lazy" />}
          <TextoLargo texto={raza.descripcion} />
          <dl className="lista-datos"><dt>{L('Características', 'Характеристики')}</dt><dd>{td(raza.caracteristicas)}</dd><dt>{L('Tamaño', 'Размер')}</dt><dd>{td(raza.tamano)}</dd><dt>{L('Velocidad', 'Скорость')}</dt><dd>{td(raza.velocidad)}</dd><dt>{L('Idiomas', 'Языки')}</dt><dd>{td(raza.idiomas)}</dd></dl>
          <h4>{L('Rasgos fijos', 'Постоянные особенности')}</h4>
          {raza.rasgosFijos.map((r) => <div key={r.nombre} className="rasgo"><strong>{td(r.nombre)}.</strong> {td(r.texto)}</div>)}
          <p className="nota">{td(raza.rasgosAdicionales)}</p>
        </Modal>
      )}
      {info === 'clase' && clase && (
        <Modal titulo={T(RU_CLASES, clase.nombre)} onClose={() => setInfo(null)}>
          <TextoLargo texto={clase.descripcion} />
          <dl className="lista-datos">
            <dt>{L('Característica principal', 'Основная характеристика')}</dt><dd>{td(clase.atributos.caracteristicaPrincipal)}</dd>
            <dt>{L('Dado de golpe', 'Кость хитов')}</dt><dd>1{clase.atributos.dadoGolpe} {L('por nivel', 'за уровень')}</dd>
            <dt>{L('Salvaciones', 'Спасброски')}</dt><dd>{clase.atributos.salvaciones.map((s) => T(RU_ATRIBUTOS, ABREV[s])).join(', ')}</dd>
            <dt>{L('Habilidades', 'Навыки')} ({clase.atributos.habilidadesN})</dt><dd>{clase.atributos.habilidades.includes('*') ? L('Cualquiera', 'Любые') : clase.atributos.habilidades.join(', ')}</dd>
            <dt>{L('Armas', 'Оружие')}</dt><dd>{td(clase.atributos.armas)}</dd><dt>{L('Armaduras', 'Доспехи')}</dt><dd>{td(clase.atributos.armaduras)}</dd>
            {clase.atributos.herramientas && <><dt>{L('Herramientas', 'Инструменты')}</dt><dd>{td(clase.atributos.herramientas)}</dd></>}
            <dt>{L('Equipo inicial', 'Стартовое снаряжение')}</dt><dd>{td(clase.atributos.equipo)}</dd>
          </dl>
          <TablaClase clase={clase} nivel={nivelPrincipal} />
        </Modal>
      )}
      {info === 'trasfondo' && tras && (
        <Modal titulo={td(tras.nombre)} onClose={() => setInfo(null)}>
          <TextoLargo texto={tras.descripcion} />
          {!tras.personalizado && <><p>{L('Competencia en', 'Владение:')} <strong>{tras.habilidades.map(td).join(L(' y ', ' и '))}</strong>.</p>
          <p>{L('Dote de origen a elegir:', 'Черта происхождения на выбор:')} {tras.dotes.map(td).join(', ')}.</p></>}
        </Modal>
      )}
    </div>
  );
}

export function TablaClase({ clase, nivel }: { clase: NonNullable<ReturnType<typeof buscarClase>>; nivel: number }) {
  return (
    <div className="tabla-scroll">
      <table className="tabla">
        <thead><tr><th>{L('Nv', 'Ур')}</th><th>{L('Rasgos', 'Умения')}</th>{clase.columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{clase.tabla.map((f) => (
          <tr key={f.nivel} className={f.nivel === nivel ? 'actual' : ''}><td>{f.nivel}</td><td>{td(f.rasgos)}</td>{clase.columnas.map((c) => <td key={c}>{String(f[c] ?? '')}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

const ORDENES = [['legal', 'Legal'], ['neutral', 'Neutral'], ['caotico', 'Caótico']] as const;
const MORALES = [['bueno', 'Bueno'], ['neutral', 'Neutral'], ['maligno', 'Maligno']] as const;
const RU_AL: Record<string, string> = { Legal: 'Законный', Neutral: 'Нейтральный', 'Caótico': 'Хаотичный', Bueno: 'Добрый', Maligno: 'Злой' };
/** Rejilla de 15×15: cada bloque de 5×5 es uno de los 9 alineamientos clásicos. */
export function Alineamiento({ p, set }: { p: Personaje; set: (a: Personaje['alineamiento']) => void }) {
  const a = p.alineamiento;
  const io = ORDENES.findIndex(([o]) => o === a.orden), im = MORALES.findIndex(([m]) => m === a.moral);
  const x = a.x ?? (io >= 0 ? io * 5 + 2 : -1), y = a.y ?? (im >= 0 ? im * 5 + 2 : -1);
  const nombre = x >= 0 && y >= 0 ? (() => {
    const o = ORDENES[Math.floor(x / 5)][1], m = MORALES[Math.floor(y / 5)][1];
    if (idioma() === 'ru') return o === 'Neutral' && m === 'Neutral' ? 'Истинно нейтральный' : `${RU_AL[o]} ${RU_AL[m].toLowerCase()}`;
    return o === 'Neutral' && m === 'Neutral' ? 'Neutral auténtico' : `${o} ${m.toLowerCase()}`;
  })() : '';
  return (
    <>
      <div className="alineamiento15">
        <div />
        {ORDENES.map(([, n]) => <div key={n} className="al-cab" style={{ gridColumn: 'span 5' }}>{T(RU_AL, n)}</div>)}
        {Array.from({ length: 15 }, (_, fy) => (
          <Fragment key={fy}>
            {fy % 5 === 0 && <div className="al-cab lateral" style={{ gridRow: 'span 5' }}><span>{T(RU_AL, MORALES[fy / 5][1])}</span></div>}
            {Array.from({ length: 15 }, (_, fx) => {
              const sel = fx === x && fy === y;
              const zona = (Math.floor(fx / 5) + Math.floor(fy / 5)) % 2 ? 'b' : 'a';
              return <button key={fx} aria-label={`${fx + 1},${fy + 1}`} className={`al15 z${zona} ${fx % 5 === 4 && fx < 14 ? 'borde-d' : ''} ${fy % 5 === 4 && fy < 14 ? 'borde-b' : ''} ${sel ? 'sel' : ''}`}
                onClick={() => sel ? set({ orden: '', moral: '' }) : set({ orden: ORDENES[Math.floor(fx / 5)][0], moral: MORALES[Math.floor(fy / 5)][0], x: fx, y: fy })}>{sel ? '✕' : ''}</button>;
            })}
          </Fragment>
        ))}
      </div>
      <p className="nota centro">{nombre ? <>{L('Alineamiento:', 'Мировоззрение:')} <strong>{nombre}</strong></> : L('Toca una casilla.', 'Нажми на клетку.')}</p>
    </>
  );
}

/** Idiomas: los de la raza salen puestos por defecto pero se pueden cambiar; los de clase o elecciones van fijos; luego los huecos del trasfondo e INT. */
export function IdiomasEditor({ soloCreacion }: { soloCreacion?: boolean }) {
  const { p, upd, clases, razas } = useFicha();
  const clase = buscarClase(clases, p.clase);
  const raza = buscarRaza(razas, p.raza);
  const nivelPrincipal = clasesDe(p)[0]?.nivel ?? p.nivel;
  const huecosRaza = raza ? huecosIdiomaRaza(raza.idiomas) : [];
  const listaRaza = raza ? idiomasDeTexto(raza.idiomas) : [];
  const deRaza = huecosRaza.map((h) => idiomaRaza(p, h)).filter((n) => n.trim());
  const fijos = [
    ...(clase?.rasgos ?? []).filter((r) => r.nivel <= nivelPrincipal && RASGOS_IDIOMA[r.nombre]).map((r) => ({ nombre: RASGOS_IDIOMA[r.nombre], origen: clase!.nombre })),
    ...idiomasElegidos(p, eleccionesDe(p, clases, raza)),
  ];
  const todos = listaIdiomas(razas);
  const ocupados = new Set([...deRaza, ...fijos.map((i) => i.nombre), ...Object.entries(p.idiomas).filter(([k]) => !k.startsWith('raza-')).map(([, v]) => v)]);
  return <>
    {huecosRaza.length > 0 && (
      <ul className="huecos">
        {huecosRaza.map((h) => {
          const v = idiomaRaza(p, h);
          return (
            <li key={h.id}>
              <span className="hueco-etq">{L('Idioma de trasfondo', 'Язык предыстории')}{h.def && v !== h.def && <button className="btn enlace pequeno" title={L('Volver al recomendado', 'Вернуть рекомендованный')} onClick={() => upd((x) => { delete x.idiomas[h.id]; })}>↺</button>}</span>
              <select className="campo" value={v} onChange={(e) => {
                let n = e.target.value;
                if (n === '__otro') { n = window.prompt(L('Escribe el idioma', 'Впиши язык'), '')?.trim() ?? ''; if (!n) return; }
                upd((x) => { if (n === h.def) delete x.idiomas[h.id]; else x.idiomas[h.id] = n; });
              }}>
                <option value="">{L('— Ninguno —', '— Нет —')}</option>
                {/* Todos los idiomas; los de la raza primero y marcados (cambiarlos es personalización). */}
                {[...new Set([...(v ? [v] : []), ...(h.def ? [h.def] : []), ...listaRaza.filter((o) => !ocupados.has(o)), ...todos.filter((o) => !ocupados.has(o))])].map((o) => <option key={o} value={o}>{td(o)}{listaRaza.includes(o) ? ` · ${L('Recomendado por tu raza', 'Рекомендован расой')}` : ''}</option>)}
                <option value="__otro">{L('Otro (escribir)…', 'Другой (вписать)…')}</option>
              </select>
            </li>
          );
        })}
      </ul>
    )}
    {fijos.length > 0 && (
      <ul className="huecos">
        {fijos.map((i) => <li key={i.nombre}><span className="hueco-etq">{T(RU_CLASES, i.origen)}</span><div className="campo campo-fijo" title={L('Viene dado, no se cambia', 'Дано, не меняется')}>{td(i.nombre)}</div></li>)}
      </ul>
    )}
    {huecosRaza.some((h) => h.opciones) && <p className="nota pequena">{L(`Tu raza recomienda ${huecosRaza[0].opciones!.map(td).join(', ')}: elige 2 (o cualquier otro).`, `Раса рекомендует: ${huecosRaza[0].opciones!.map(td).join(', ')}. Выбери 2 (или любые другие).`)}</p>}
    {soloCreacion && <h4>{L('Idiomas por tu Inteligencia', 'Языки по Интеллекту')}</h4>}
    {soloCreacion && !HUECOS_IDIOMAS.some((h) => huecoDisponible(p, h)) && <p className="nota pequena">{L('Tu Inteligencia no te da idiomas extra.', 'Интеллект не даёт дополнительных языков.')}</p>}
    {<Huecos huecos={[...HUECOS_IDIOMAS_ANTIGUOS.filter((h) => (p.idiomas[h.id] ?? '').trim()), ...HUECOS_IDIOMAS]} recomendados={listaRaza.filter((n) => !deRaza.includes(n))} valores={Object.fromEntries(Object.entries(p.idiomas).filter(([k]) => !k.startsWith('raza-')))} set={(k, v) => upd((x) => { x.idiomas[k] = v; })} p={p} opciones={todos.filter((n) => !deRaza.includes(n) && !fijos.some((i) => i.nombre === n))} />}
  </>;
}

/**
 * Huecos de idiomas, oficios y profesiones. Los de INT/SAB solo salen si la característica llega (o si ya tienen algo escrito);
 * todos son opcionales: salen vacíos, sin «Elige». `recomendados`: idiomas de la raza que no cupieron en los 2 de trasfondo.
 */
export function Huecos({ huecos, valores, set, p, opciones, recomendados = [] }: { huecos: readonly Hueco[]; valores: Record<string, string>; set: (k: string, v: string) => void; p: Personaje; opciones?: string[]; recomendados?: string[] }) {
  const visibles = huecos.filter((h) => huecoDisponible(p, h) || (valores[h.id] ?? '').trim());
  const rec = recomendados.filter((o) => !Object.values(valores).includes(o));
  return (
    <ul className="huecos">
      {visibles.map((h) => {
        const vacio = !(valores[h.id] ?? '').trim();
        // Relleno pero la característica ya no llega: se conserva, en gris y «Olvidado», hasta que vuelva a llegar.
        const olvidado = !vacio && !huecoDisponible(p, h);
        return (
          <li key={h.id} className={olvidado ? 'olvidado' : ''}>
            <span className="hueco-etq">{tr(h.etiqueta)}{olvidado && <span className="etq-olvidado">{L('Olvidado', 'Забыто')}</span>}{vacio && h.atr && !h.aprendido && <PuntoRojo />}</span>
            {opciones ? (
              <select className="campo" disabled={olvidado} value={valores[h.id] ?? ''} onChange={(e) => {
                if (e.target.value !== '__otro') { set(h.id, e.target.value); return; }
                const v = window.prompt(L('Escribe el idioma', 'Впиши язык'), '');
                if (v?.trim()) set(h.id, v.trim());
              }}>
                <option value=""></option>
                {[...new Set([...(valores[h.id] ? [valores[h.id]] : []), ...rec, ...opciones.filter((o) => o === valores[h.id] || !Object.values(valores).includes(o))])].map((o) => <option key={o} value={o}>{td(o)}{recomendados.includes(o) ? ` · ${L('Recomendado por tu raza', 'Рекомендован расой')}` : ''}</option>)}
                <option value="__otro">{L('Otro (escribir)…', 'Другой (вписать)…')}</option>
              </select>
            ) : <input className="campo" disabled={olvidado} value={valores[h.id] ?? ''} onChange={(e) => set(h.id, e.target.value)} />}
          </li>
        );
      })}
    </ul>
  );
}

function ModalExperiencia({ onClose }: { onClose: () => void }) {
  const { p, upd } = useFicha();
  const [txt, setTxt] = useState('');
  const n = parseInt(txt, 10) || 0;
  const r = aplicarExperiencia(nivelObjetivo(p), p.exp + n);
  const necesita = pxParaSubir(nivelObjetivo(p));
  const aplicar = () => {
    if (!n) return;
    upd((x) => { const q = aplicarExperiencia(nivelObjetivo(x), x.exp + n); cambiarNivel(x, q.nivel); x.exp = q.exp; });
    onClose();
  };
  return (
    <Modal titulo="Experiencia" onClose={onClose}
      pie={<button className="btn primario" disabled={!n} onClick={aplicar}>{L('Añadir PX', 'Добавить опыт')}</button>}>
      {idioma() === 'ru'
        ? <p className="nota">Уровень {nivelObjetivo(p)}: у тебя <strong>{p.exp}</strong>{necesita !== null ? <> из <strong>{necesita}</strong> опыта до {nivelObjetivo(p) + 1} уровня.</> : ' опыта (максимальный уровень).'} При повышении остаток сохраняется.</p>
        : <p className="nota">Nivel {nivelObjetivo(p)}: llevas <strong>{p.exp}</strong>{necesita !== null ? <> de <strong>{necesita}</strong> PX para subir a nivel {nivelObjetivo(p) + 1}.</> : ' PX (nivel máximo).'} Al subir, lo que sobra se queda como experiencia.</p>}
      <form onSubmit={(e) => { e.preventDefault(); aplicar(); }}>
        <input className="campo grande" autoFocus inputMode="numeric" value={txt} onChange={(e) => setTxt(e.target.value.replace(/\D/g, ''))} placeholder={L('PX ganados', 'Полученный опыт')} />
      </form>
      {n > 0 && <p className="formula-grande">{p.exp} + {n} = <strong>{p.exp + n}</strong></p>}
      {n > 0 && r.subidos > 0 && <p className="exito">{L(`¡Subes a nivel ${r.nivel}! Te quedan ${r.exp} PX${pxParaSubir(r.nivel) !== null ? ` de ${pxParaSubir(r.nivel)}` : ''}. Tendrás que tirar tu dado de golpe para subir los PG.`, `Новый уровень: ${r.nivel}! Остаётся ${r.exp} опыта${pxParaSubir(r.nivel) !== null ? ` из ${pxParaSubir(r.nivel)}` : ''}. Нужно будет бросить кость хитов.`)}</p>}
      <details className="corregir">
        <summary>{L('Corregir a mano', 'Исправить вручную')}</summary>
        <div className="fila-2">
          <Etiqueta texto="Nivel"><Bloq><NivelPasos /></Bloq></Etiqueta>
          <Etiqueta texto="PX actuales"><Numero valor={p.exp} min={0} set={(v) => upd((x) => { x.exp = v; })} /></Etiqueta>
        </div>
      </details>
    </Modal>
  );
}

/** Otras clases (multiclase): nivel de cada una, su subclase y añadir o quitar. Los niveles salen de la clase principal. */
function Multiclase({ abrir, setAbrir }: { abrir: boolean; setAbrir: (b: boolean) => void }) {
  const { p, upd, clases, bloqueado } = useFicha();
  const todas = clasesDe(p);
  const principal = todas[0]?.nivel ?? p.nivel;
  const otras = p.multiclase ?? [];
  const valor = (a: Atributo) => car(p, a);
  const disponibles = (clases ?? []).filter((c) => !todas.some((t) => t.clase === c.nombre));
  return (
    <div className="multiclase">
      {otras.map((m, i) => {
        const datos = buscarClase(clases, m.clase);
        return (
          <div key={m.clase} className="fila-multiclase">
            <strong>{T(RU_CLASES, m.clase)}</strong>
            <Etiqueta texto={L('Nivel', 'Уровень')}><Numero valor={m.nivel} min={1} max={m.nivel + principal - 1} set={(n) => upd((x) => { x.multiclase![i].nivel = Math.max(1, Math.min(n, m.nivel + principal - 1)); })} /></Etiqueta>
            {datos && <Etiqueta texto={L(`Subclase${m.nivel < 3 ? ' (nivel 3)' : ''}`, `Подкласс${m.nivel < 3 ? ' (3 ур.)' : ''}`)}>
              <select className="campo" value={m.subclase} disabled={(bloqueado && !!m.subclase) || (m.nivel < 3 && !m.subclase)} onChange={(e) => upd((x) => { aplicarSubclase(x, m.clase, e.target.value); })}>
                <option value="">{L('— Ninguna —', '— Нет —')}</option>
                {datos.subclases.map((s) => <option key={s.nombre} value={s.nombre}>{td(s.nombre)}</option>)}
              </select>
            </Etiqueta>}
            {!bloqueado && <button className="btn icono peligro-suave" title={L('Quitar clase', 'Убрать класс')} onClick={() => { if (confirm(L(`¿Quitar ${m.clase}? Sus ${m.nivel} niveles vuelven a ${p.clase}.`, `Убрать ${T(RU_CLASES, m.clase)}? Его уровни (${m.nivel}) вернутся в ${T(RU_CLASES, p.clase)}.`))) upd((x) => { x.multiclase = x.multiclase!.filter((y) => y.clase !== m.clase); }); }}>✕</button>}
          </div>
        );
      })}
      {!bloqueado && (abrir ? (
        <Etiqueta texto={L('Nueva clase (multiclase): se lleva 1 nivel de la principal', 'Новый класс (мультикласс): забирает 1 уровень у основного')}>
          <select className="campo" value="" onChange={(e) => {
            const c = e.target.value; if (!c) return;
            if (principal < 2) { alert(L('Necesitas al menos nivel 2: un nivel se queda en tu clase principal. Sube de nivel y elige la nueva clase al tirar el dado de golpe.', 'Нужен хотя бы 2-й уровень: один уровень остаётся основному классу. Повысь уровень и выбери новый класс при броске кости хитов.')); return; }
            const ok = cumpleRequisito(c, valor) && cumpleRequisito(p.clase, valor);
            if (!ok && !confirm(L(`Para multiclase hace falta ${textoRequisito(p.clase)} (${p.clase}) y ${textoRequisito(c)} (${c}). ¿Añadirla igualmente?`, `Для мультикласса нужно ${textoRequisito(p.clase)} (${T(RU_CLASES, p.clase)}) и ${textoRequisito(c)} (${T(RU_CLASES, c)}). Всё равно добавить?`))) return;
            upd((x) => { x.multiclase = [...(x.multiclase ?? []), { clase: c, subclase: '', nivel: 1 }]; });
            setAbrir(false);
          }}>
            <option value="">{L('— Elige —', '— Выбери —')}</option>
            {disponibles.map((c) => <option key={c.nombre} value={c.nombre}>{T(RU_CLASES, c.nombre)} · {textoRequisito(c.nombre)}{cumpleRequisito(c.nombre, valor) ? '' : ' ⚠'}</option>)}
          </select>
          <span className="nota pequena">{L('Lo normal es elegirla al subir de nivel (en la ventana del dado de golpe).', 'Обычно новый класс выбирают при повышении уровня (в окне кости хитов).')}</span>
        </Etiqueta>
      ) : <button className="btn enlace pequeno" onClick={() => setAbrir(true)}>＋ {L('Multiclase: añadir otra clase', 'Мультикласс: добавить класс')}</button>)}
      {otras.length > 0 && <p className="nota pequena">{otras.map((m) => `${T(RU_CLASES, m.clase)}: ${L(GANAS_MULTICLASE[m.clase]?.[0] ?? '', GANAS_MULTICLASE[m.clase]?.[1] ?? '')}`).join(' · ')}</p>}
    </div>
  );
}

/** Nivel con − y +: se sube de uno en uno (tirar y elegir lo de ese nivel antes de poder subir otro). */
/** PG que se sumaron al subir a `nivel`: lo guardado en la hoja, si no el historial de tiradas; null si no se sabe. */
export function pgDeNivel(p: Personaje, nivel: number, historial: { etiqueta: string; total: number }[]): number | null {
  const g = p.pgSubidas?.[nivel];
  if (g != null) return g;
  const re = new RegExp(`^(PG al subir a nivel|Хиты за уровень) ${nivel}$`);
  const t = historial.find((h) => re.test(h.etiqueta)); // el historial va del más nuevo al más viejo
  return t ? Math.max(1, t.total) : null;
}

function NivelPasos() {
  const { p, upd, clases } = useFicha();
  const { historial } = useDados();
  const bajar = () => {
    if ((p.subidasPendientes || 0) > 0) { upd((x) => { cambiarNivel(x, nivelObjetivo(x) - 1); }); return; }
    const lvl = p.nivel;
    let g = pgDeNivel(p, lvl, historial);
    if (g == null) {
      const dado = Number((buscarClase(clases, p.clase)?.atributos.dadoGolpe ?? 'd8').replace(/\D/g, '')) || 8;
      g = Math.max(1, Math.floor(dado / 2) + 1 + 1 + Math.floor((car(p, 'CON') - 10) / 2));
      if (!confirm(L(`No encuentro la tirada de PG del nivel ${lvl}. Se quitarán ${g} PG (la media del dado de golpe +1 + CON). ¿Bajar de nivel?`, `Не нашёл бросок хитов за уровень ${lvl}. Будет снято ${g} хитов (среднее кости +1 + ТЕЛ). Понизить уровень?`))) return;
    }
    const quita = g;
    upd((x) => {
      x.pg.max = Math.max(1, x.pg.max - quita);
      x.pg.actual = Math.min(x.pg.actual, x.pg.max);
      if (x.pgSubidas) delete x.pgSubidas[lvl];
      cambiarNivel(x, lvl - 1);
    });
  };
  const pend = p.subidasPendientes || 0;
  const subiendo = pend > 0 || !!p.subida;
  return (
    <div className="nivel-pasos">
      <button type="button" className="btn pequeno" disabled={nivelObjetivo(p) <= 1} title={L('Bajar un nivel', 'Понизить уровень')}
        onClick={bajar}>−</button>
      <strong>{nivelObjetivo(p)}</strong>
      <button type="button" className="btn pequeno" disabled={nivelObjetivo(p) >= 20 || subiendo} title={subiendo ? L('Termina primero la subida de nivel', 'Сначала закончи повышение уровня') : L('Subir un nivel', 'Повысить уровень')}
        onClick={() => upd((x) => { cambiarNivel(x, nivelObjetivo(x) + 1); })}>+</button>
    </div>
  );
}
