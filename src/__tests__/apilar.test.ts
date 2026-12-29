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
