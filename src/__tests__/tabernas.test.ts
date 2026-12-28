import { describe, expect, it } from 'vitest';
import { gastarEnTaberna, usoTaberna, usosDisponibles } from '../tabernas';
import type { Item } from '../types';

const cerveza: Item = { id: 'c', nombre: 'Cerveza común', descripcion: '', precio: '4pc', cantidad: 3, tipo: 'consumible', gasto: { tipo: 'usos', n: 1, texto: '' } };
const racion: Item = { id: 'r', nombre: 'Ración de viaje común', descripcion: '', precio: '8pp', cantidad: 2, tipo: 'consumible', gasto: { tipo: 'usos', n: 3, texto: '' }, detalles: { Clase: 'Común', Puntos: '2', Efecto: 'Alimentado' } } as Item;

describe('tabernas', () => {
  it('precio del producto', () => {
    expect(usoTaberna(cerveza)).toMatchObject({ tipo: 'bebida', precioUso: 4 });
    const u = usoTaberna(racion);
    expect(u.tipo).toBe('comida');
  });
  it('gasta existencias', () => {
    expect(gastarEnTaberna(cerveza, 1)?.cantidad).toBe(2);
    expect(gastarEnTaberna({ ...cerveza, cantidad: 1 }, 1)).toBeNull();
    expect(gastarEnTaberna({ ...cerveza, ilimitado: true }, 1)?.cantidad).toBe(3);
    expect(usosDisponibles({ ...cerveza, ilimitado: true })).toBe(Infinity);
  });
});
describe('tabernas comida', () => {
  it('raciones por comidas', () => {
    const r: Item = { id: 'r', nombre: 'Ración de viaje común', descripcion: '', precio: '8pp', cantidad: 2, tipo: 'consumible', gasto: { tipo: 'usos', n: 3, texto: '' }, detalles: { Clase: 'Común', Puntos: '2' } } as Item;
    expect(usosDisponibles(r)).toBe(6);
    const y = gastarEnTaberna(r, 1)!;
    expect([y.cantidad, y.queda]).toEqual([2, 2]);
    expect(usosDisponibles(gastarEnTaberna(y, 0.5)!)).toBe(4.5);
  });
});
