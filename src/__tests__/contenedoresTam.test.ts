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
    expect([a.nombre, a.tamano, a.capacidadU, a.precio]).toEqual(['Cofre gargantuesco', 'gargantuesco', 4000, '1po']);
    const b = c('Bolsa grande', { clase: 'flexible', capacidad: 2, tamano: 'mediano' });
    migrarContenedor(b);
    expect([b.nombre, b.tamano, b.capacidadU]).toEqual(['Bolsa mediana', 'mediano', 200]);
  });
  it('en un rígido lo mediano ocupa el 80 %', () => {
    const cofre = ajustarContenedor(c('Cofre', { clase: 'rigido' }), 'grande', 400);
    cofre.contenido = [obj('mediano', 5)];
    expect(unidadesDentro(cofre)).toBe(400);
    expect(motivoNoCabe(cofre, obj('pequeno'))).toMatch(/No cabe/);
    expect(huecosSuelto(cofre)).toBe(5);
  });
  it('en un rígido se aprovecha el hueco con objetos de la misma categoría (Катя 30-dic)', () => {
    const cofre = ajustarContenedor(c('Cofre', { clase: 'rigido' }), 'grande', 500);
    cofre.contenido = [obj('mediano', 5)];
    expect(motivoNoCabe(cofre, { ...obj('pequeno', 5), nombre: 'Daga' })).toBeNull();
    expect(motivoNoCabe(cofre, { ...obj('pequeno', 6), nombre: 'Daga' })).toMatch(/No cabe/);
    expect(motivoNoCabe(cofre, { ...obj('pequeno', 1), nombre: 'Yelmo', tipo: 'yelmo' })).toMatch(/pasaría a mezcla.*80 %.*ocuparía 520 de volumen \(ahora 400\)/);
  });
  it('no cabe lo más grande que el contenedor', () => {
    const bolsa = ajustarContenedor(c('Bolsa', { clase: 'flexible' }), 'pequeno', 100);
    expect(motivoNoCabe(bolsa, obj('mediano'))).toMatch(/más grande/);
    expect(motivoNoCabe(bolsa, obj('pequeno', 5))).toBeNull();
  });
});
describe('huecos y unidades a la vez', () => {
  it('tipos distintos no comparten hueco', () => {
    const bolsa = ajustarContenedor(c('Bolsa', { clase: 'flexible' }), 'mediano', 200);
    const daga = (n: number): Item => ({ id: Math.random().toString(), nombre: 'Daga', subtipo: 'Daga', descripcion: '', precio: '', cantidad: n, tipo: 'arma', tamano: 'pequeno' });
    const vial = (n: number): Item => ({ id: Math.random().toString(), nombre: 'Vial', subtipo: 'Vial', descripcion: '', precio: '', cantidad: n, tipo: 'recipiente', tamano: 'pequeno' });
    bolsa.contenido = [daga(5)];
    expect(motivoNoCabe(bolsa, vial(5))).toBeNull();
    bolsa.contenido = [daga(5), vial(1)];
    expect(motivoNoCabe(bolsa, { ...obj('pequeno'), nombre: 'Gema', subtipo: 'Otro' })).toMatch(/cada tipo va en sus propios huecos/);
    expect(motivoNoCabe(bolsa, vial(4))).toBeNull();
  });
});
describe('exclusivo por unidades', () => {
  it('cofre solo de espadas lleva más que mezclado', () => {
    const cofre = ajustarContenedor(c('Cofre', { clase: 'rigido' }), 'enorme', 1000);
    const espadas = (n: number): Item => ({ id: Math.random().toString(), nombre: 'Espada larga', subtipo: 'Espada larga', descripcion: '', precio: '', cantidad: n, tipo: 'arma', tamano: 'mediano' });
    cofre.contenido = [espadas(12)];
    expect(motivoNoCabe(cofre, espadas(1))).toMatch(/No cabe/);
    cofre.contenido = [espadas(11)];
    expect(motivoNoCabe(cofre, espadas(1))).toBeNull();
    cofre.contenido = [espadas(9), { ...obj('pequeno'), nombre: 'Yelmo', subtipo: 'Yelmo', tipo: 'yelmo' }];
    expect(motivoNoCabe(cofre, espadas(1))).toMatch(/No cabe/);
  });
});
