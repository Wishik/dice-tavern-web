import { describe, expect, it } from 'vitest';
import { ajustarContenedor, migrarContenedor } from '../contenedoresTam';
import { motivoNoCabe } from '../contenedores';
import { huecosSuelto, unidadesDentro } from '../huecos';
import type { Item } from '../types';

const c = (nombre: string, extra: Partial<Item> = {}): Item => ({ id: Math.random().toString(), nombre, subtipo: nombre, descripcion: '', precio: '1po', cantidad: 1, tipo: 'contenedor', ...extra });
const obj = (tamano: Item['tamano'], cantidad = 1): Item => ({ id: Math.random().toString(), nombre: `X ${tamano}`, descripcion: '', precio: '', cantidad, tipo: 'arma', tamano });

describe('contenedores por unidades', () => {
  it('migra los antiguos', () => {
    const a = c('Arcón', { clase: 'rigido', capacidad: 40, ocupa: 41, tamano: 'gargantuesco' });
    migrarContenedor(a);
    expect([a.nombre, a.tamano, a.capacidadU, a.precio]).toEqual(['Cofre', 'gargantuesco', 4000, '1po']);
    const b = c('Bolsa grande', { clase: 'flexible', capacidad: 2, tamano: 'mediano' });
    migrarContenedor(b);
    expect([b.nombre, b.tamano, b.capacidadU]).toEqual(['Bolsa', 'mediano', 200]);
  });
  it('en un rígido lo mediano ocupa el 80 %', () => {
    const cofre = ajustarContenedor(c('Cofre', { clase: 'rigido' }), 'grande', 400);
    cofre.contenido = [obj('mediano', 5)];
    expect(unidadesDentro(cofre)).toBe(400);
    expect(motivoNoCabe(cofre, obj('pequeno'))).toMatch(/No cabe/);
    expect(huecosSuelto(cofre)).toBe(5);
  });
  it('no cabe lo más grande que el contenedor', () => {
    const bolsa = ajustarContenedor(c('Bolsa', { clase: 'flexible' }), 'pequeno', 100);
    expect(motivoNoCabe(bolsa, obj('mediano'))).toMatch(/más grande/);
    expect(motivoNoCabe(bolsa, obj('pequeno', 5))).toBeNull();
  });
});
