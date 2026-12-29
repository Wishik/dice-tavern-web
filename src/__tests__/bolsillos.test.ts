import { describe, it, expect } from 'vitest';
import { cabenEnBolsillo, meterEnBolsillo, motivoBolsillo, objetosBolsillo, sacarDeBolsillo } from '../bolsillos';
import type { Bolsillo, Item } from '../types';

const obj = (nombre: string, tamano: Item['tamano'], cantidad = 1, id = nombre + cantidad): Item => ({ id, nombre, tipo: 'otro', tamano, cantidad } as Item);

describe('bolsillos', () => {
  it('hasta 20 diminutos mezclados; los iguales se apilan', () => {
    const b: Bolsillo = { item: null };
    expect(cabenEnBolsillo(b, obj('Anillo', 'diminuto'))).toBe(20);
    meterEnBolsillo(b, obj('Moneda', 'diminuto', 12, 'a'));
    meterEnBolsillo(b, obj('Anillo', 'diminuto', 3, 'b'));
    meterEnBolsillo(b, obj('Moneda', 'diminuto', 2, 'c'));
    expect(objetosBolsillo(b).map((y) => [y.nombre, y.cantidad])).toEqual([['Moneda', 14], ['Anillo', 3]]);
    expect(cabenEnBolsillo(b, obj('Llave', 'diminuto'))).toBe(3);
    expect(cabenEnBolsillo(b, obj('Daga', 'pequeno'))).toBe(0);
  });
  it('un objeto pequeño llena el bolsillo', () => {
    const b: Bolsillo = { item: obj('Daga', 'pequeno') };
    expect(cabenEnBolsillo(b, obj('Anillo', 'diminuto'))).toBe(0);
    expect(motivoBolsillo(b, obj('Anillo', 'diminuto'))).toMatch(/pequeño/);
    expect(motivoBolsillo({ item: null }, obj('Espada', 'mediano'))).toMatch(/Solo/);
  });
  it('sacar deja el siguiente en su sitio', () => {
    const b: Bolsillo = { item: obj('Moneda', 'diminuto', 5, 'a'), mas: [obj('Anillo', 'diminuto', 1, 'b')], cd: 14 };
    const x = sacarDeBolsillo(b, 'a', 2, () => 'n');
    expect(x?.cantidad).toBe(2); expect(b.item?.cantidad).toBe(3);
    sacarDeBolsillo(b, 'a', 3, () => 'n');
    expect(b.item?.nombre).toBe('Anillo'); expect(b.mas).toBeUndefined(); expect(b.cd).toBe(14);
    sacarDeBolsillo(b, 'b', 1, () => 'n');
    expect(b.item).toBeNull(); expect(b.cd).toBeUndefined();
  });
});
