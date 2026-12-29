import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { meterEnMochila } from '../rules';
import type { Item } from '../types';

const pocion = (): Item => ({ id: Math.random().toString(), nombre: 'Poción de curación', descripcion: '', precio: '150po', cantidad: 1, tipo: 'consumible', tamano: 'pequeno', detalles: { Tamaño: 'Pequeño', Cura: '4d8 + 8' } });
describe('apilar', () => {
  it('con las claves en otro orden (vuelta de la nube)', () => {
    const p = nuevoPersonaje('X');
    meterEnMochila(p, pocion());
    const vuelta = JSON.parse(JSON.stringify(p.mochila[0]));
    p.mochila[0] = Object.fromEntries(Object.entries(vuelta).reverse()) as unknown as Item;
    meterEnMochila(p, pocion());
    expect(p.mochila.map((x) => x.cantidad)).toEqual([2]);
  });
  it('bolsas vacías iguales', () => {
    const p = nuevoPersonaje('X');
    const bolsa = (): Item => ({ id: Math.random().toString(), nombre: 'Bolsa', descripcion: '', precio: '1po', cantidad: 1, tipo: 'contenedor', tamano: 'pequeno', capacidad: 1 });
    meterEnMochila(p, bolsa()); meterEnMochila(p, bolsa());
    expect(p.mochila.map((x) => x.cantidad)).toEqual([2]);
  });
});
import { compactarPilas } from '../rules';
describe('viales con poción', () => {
  const vial = (): Item => ({ id: Math.random().toString(), nombre: 'Vial', descripcion: '', precio: '1po', cantidad: 1, tipo: 'recipiente', tamano: 'pequeno', litros: 0.1, liquido: { item: { id: Math.random().toString(), nombre: 'Poción de curación', descripcion: '', precio: '150po', cantidad: 1, tipo: 'consumible' }, usos: 1 } } as Item);
  it('se apilan al añadir', () => {
    const p = nuevoPersonaje('X');
    meterEnMochila(p, vial()); meterEnMochila(p, vial());
    expect(p.mochila.map((x) => x.cantidad)).toEqual([2]);
  });
  it('se juntan los ya separados', () => {
    expect(compactarPilas([vial(), vial()]).map((x) => x.cantidad)).toEqual([2]);
  });
});
import { meterDentro } from '../contenedores';
describe('dentro de una bolsa', () => {
  const frasco = (usos = 2): Item => ({ id: Math.random().toString(), nombre: 'Frasco', descripcion: '', precio: '2pc', cantidad: 2, tipo: 'recipiente', tamano: 'pequeno', litros: 0.5, liquido: { item: { id: Math.random().toString(), nombre: 'Aceite', descripcion: '', precio: '1pp', cantidad: 1, tipo: 'consumible' }, usos } } as Item);
  it('frascos de aceite iguales en una sola pila; el empezado aparte', () => {
    const b: Item = { id: 'b', nombre: 'Bolsa', descripcion: '', precio: '1po', cantidad: 1, tipo: 'contenedor', capacidad: 1 };
    meterDentro(b, frasco()); meterDentro(b, frasco()); meterDentro(b, { ...frasco(), cantidad: 1 }); meterDentro(b, { ...frasco(1), cantidad: 1 });
    expect(b.contenido!.map((x) => x.cantidad)).toEqual([5, 1]);
  });
});
