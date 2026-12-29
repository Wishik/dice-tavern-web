import { useEffect, useState } from 'react';
import { CALIDADES, type Item, type TipoItem } from './types';

export interface Conjuro { nombre: string; nivel: number; escuela: string; clases: string[]; tiempo: string; alcance: string; componentes: string; duracion: string; descripcion: string }
export interface RasgoDef { nombre: string; texto: string }
export interface Raza { nombre: string; descripcion: string; caracteristicas: string; tamano: string; velocidad: string; idiomas: string; rasgosFijos: RasgoDef[]; rasgosAdicionales: string; rasgosAElegir: number; rasgosUnicos: RasgoDef[] }
export interface Razas { razas: Raza[]; rasgosGenericos: { excluyentes: RasgoDef[]; noExcluyentes: RasgoDef[] } }
export interface RasgoClase { nivel: number; nombre: string; texto: string }
export interface Clase {
  nombre: string; descripcion: string;
  atributos: { caracteristicaPrincipal: string; dadoGolpe: string; salvaciones: string[]; habilidadesN: number; habilidades: string[]; armas: string; armaduras: string; herramientas: string; equipo: string };
  columnas: string[]; tabla: ({ nivel: number; rasgos: string } & Record<string, string | number>)[];
  rasgos: RasgoClase[]; subclases: { nombre: string; descripcion: string; rasgos: RasgoClase[] }[];
}
export interface Dote { nombre: string; categoria: string; descripcion: string }
export interface Trasfondo { nombre: string; descripcion: string; habilidades: string[]; dotes: string[]; /** «Personalizado»: el jugador elige 2 habilidades cualesquiera y cualquier dote. */ personalizado?: boolean }
export interface Arma { nombre: string; dano: string; propiedades: string; maestria: string; precio: string; categoria: string; nota?: string }
export interface Armadura { nombre: string; ca: string; fuerza: string; sigilo: string; precio: string; categoria: string; nota?: string }
export interface Equipo { nombre: string; precio: string; descripcion: string; categoria: string }

const cache = new Map<string, Promise<unknown>>();
export function cargar<T>(archivo: string): Promise<T> {
  if (!cache.has(archivo)) cache.set(archivo, fetch(`/data/${archivo}.json`).then((r) => { if (!r.ok) throw new Error(archivo); return r.json(); }));
  return cache.get(archivo) as Promise<T>;
}
export function useDatos<T>(archivo: string): T | null {
  const [d, setD] = useState<T | null>(null);
  useEffect(() => { let vivo = true; cargar<T>(archivo).then((x) => vivo && setD(x)).catch(() => {}); return () => { vivo = false; }; }, [archivo]);
  return d;
}

/** Base de objetos unificada para el buscador del inventario. */
/** Munición del manual (pág. 216): cantidad por compra y precio de ese lote. */
export const MUNICION = [
  { nombre: 'Flechas', cantidad: 20, precio: '1po', descripcion: 'Munición para arcos. Se compran 20 por 1 po. En la mochila se apilan hasta 100; en una aljaba o estuche caben 20.' },
  { nombre: 'Virotes', cantidad: 20, precio: '1po', descripcion: 'Munición para ballestas. Se compran 20 por 1 po. En la mochila se apilan hasta 100; en una aljaba o estuche caben 20.' },
  { nombre: 'Proyectiles de honda', cantidad: 20, precio: '4pc', descripcion: 'Munición para hondas. Se compran 20 por 4 pc. En la mochila se apilan hasta 100; en una aljaba o estuche caben 20.' },
  { nombre: 'Balas', cantidad: 10, precio: '3po', descripcion: 'Munición para armas de fuego (pimentero, mosquete…). Se compran 10 por 3 po. En la mochila se apilan hasta 100; en una aljaba o estuche caben 20.' },
  { nombre: 'Dardos de cerbatana', cantidad: 50, precio: '4pc', descripcion: 'Munición para cerbatanas. Se compran 50 por 4 pc. En la mochila se apilan hasta 100; en una aljaba o estuche caben 20.' },
];
/** Contenedores de munición: los dos del manual y los dos que añade la mesa. */
export const CONTENEDORES_MUNICION = [
  { nombre: 'Aljaba', manual: true, precio: '1po', descripcion: '' },
  { nombre: 'Estuche para virotes de ballesta', manual: true, precio: '1po', descripcion: '' },
  { nombre: 'Bolsa para balas', manual: false, precio: '1po', descripcion: 'En una bolsa para balas caben hasta 20 balas o proyectiles de honda.' },
  { nombre: 'Estuche para dardos de cerbatana', manual: false, precio: '1po', descripcion: 'En un estuche para dardos de cerbatana caben hasta 20 dardos de cerbatana.' },
];
/** Campos del sistema de carga por huecos que pasan tal cual de la base al objeto. */
export const CAMPOS_CARGA = ['tipoM', 'subtipo', 'tamano', 'ocupa', 'calidad', 'gasto', 'alAgotarse', 'recuperableM', 'combustible', 'recipiente', 'envase', 'capacidad', 'capacidadU', 'litros', 'litrosUso', 'soloEn', 'boca', 'clase', 'capacidadMunicion', 'huecos'] as const;
type CamposCarga = Partial<Pick<Item, typeof CAMPOS_CARGA[number]>>;
export interface ObjetoBase extends CamposCarga { nombre: string; descripcion: string; precio: string; tipo: TipoItem; categoria: string; detalles?: Record<string, string>; maxPorEspacio?: number; /** Unidades que se compran juntas (munición). */ cantidad?: number; /** Objeto de la biblioteca de la partida (completo). */ item?: Item; /** Sección del manual («Útiles», «Mochilas»…). */ seccion?: string; /** Precio con todas sus variantes («10 po; tosca…»). */ precioTexto?: string; /** Bebidas: se guardan en recipientes (fase 4). */ liquido?: boolean; /** Calidades del objeto (campo, no objetos distintos): precio y datos de cada una. */ calidades?: CalidadObjeto[]; /** Líquidos envasados: precio sin recipiente. */ precioGranel?: string }
export interface CalidadObjeto { id: string; nombre: string; precio: string; detalles?: Record<string, string>; /** Nombre del campo si no es la calidad («Material» en jarras, copas y vasos de licor). */ campo?: string }
let baseObjetos: Promise<ObjetoBase[]> | null = null;
let baseLista: ObjetoBase[] | null = null;
/** La base de objetos si ya se ha cargado (sin esperar). */
export const baseCargada = () => baseLista;
/** Base de objetos: «Sistema de carga por huecos» (2026-12), sustituye a la del manual antiguo. */
export function cargarObjetos(): Promise<ObjetoBase[]> {
  if (!baseObjetos) baseObjetos = cargar<ObjetoBase[]>('objetos').then((oo) => {
    baseLista = oo.map((o) => ({ ...o, descripcion: o.descripcion ?? '', precio: o.precio ?? '', categoria: (o.seccion ?? '').toLowerCase() }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return baseLista;
  });
  return baseObjetos;
}
/** Objeto nuevo a partir de la base (con todos sus datos de carga). `id` lo pone quien llama. */
export function itemDeBase(o: ObjetoBase, id: string, cantidad?: number): Item {
  const it: Item = { id, nombre: o.nombre, descripcion: o.descripcion, precio: o.precio, cantidad: cantidad ?? o.cantidad ?? (o.maxPorEspacio ? 20 : 1), tipo: o.tipo, detalles: detallesDeBase(o) };
  if (o.maxPorEspacio) it.maxPorEspacio = o.maxPorEspacio;
  for (const k of CAMPOS_CARGA) if (o[k] !== undefined) (it as unknown as Record<string, unknown>)[k] = structuredClone(o[k]);
  if (o.tipo === 'municion' && o.recuperableM) it.recuperable = o.recuperableM !== 'no';
  // Calidad: su precio y sus datos (las cerraduras y esposas tienen su propia escala).
  const c = o.calidades?.find((x) => x.id === o.calidad);
  if (c) { it.precio = c.precio; it.detalles = { ...(it.detalles ?? {}), ...(c.detalles ?? {}) }; if (!c.campo && !CALIDADES.some((x) => x.id === c.id)) it.detalles['Calidad'] = c.nombre; }
  return it;
}

export const normalizarTexto = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Detalles de un objeto del manual al añadirlo: las armas recuerdan su arma base (para la competencia aunque cambies el nombre). */
export const detallesDeBase = (o: ObjetoBase) => (o.tipo === 'arma' && o.detalles ? { ...o.detalles, 'Tipo de arma': o.detalles['Tipo de arma'] ?? o.nombre } : o.detalles);
