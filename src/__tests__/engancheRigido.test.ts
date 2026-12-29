import { describe, it, expect } from 'vitest';
import { cabeEnEnganche } from '../huecos';
import type { Item } from '../types';

const c = (nombre: string, clase: 'rigido' | 'flexible', tamano: Item['tamano']): Item => ({ id: nombre, nombre, tipo: 'contenedor', clase, tamano, cantidad: 1 } as unknown as Item);

describe('enganches y contenedores', () => {
  it('solo rígidos y dentro del tamaño del enganche', () => {
    expect(cabeEnEnganche('petate', c('Cofre', 'rigido', 'mediano'), [])).toBeNull();
    expect(cabeEnEnganche('petate', c('Cofre', 'rigido', 'grande'), [])).toMatch(/más pequeño/);
    expect(cabeEnEnganche('petate', c('Bolsa', 'flexible', 'pequeno'), [])).toMatch(/rígidos/);
    expect(cabeEnEnganche('yesquero', c('Cofre', 'rigido', 'grande'), [])).toMatch(/más pequeño/);
  });
});
