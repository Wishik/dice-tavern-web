import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { leerPrecio } from '../rules';
import { itemDeBase, type ObjetoBase } from '../data';
import { buscarObjeto, trocearEquipo } from '../equipoInicial';

const base: ObjetoBase[] = JSON.parse(readFileSync('public/data/objetos.json', 'utf8')).map((o: ObjetoBase) => ({ ...o, categoria: '' }));

describe('base de objetos (sistema de carga por huecos)', () => {
  it('precio con varias monedas', () => {
    expect(leerPrecio('1po 4pp')).toEqual({ cantidad: 140, moneda: 'PC' });
    expect(leerPrecio('25po')).toEqual({ cantidad: 25, moneda: 'PO' });
  });
  it('la calidad es un campo: una sola cerradura con su escala', () => {
    const c = base.filter((o) => o.subtipo === 'Cerradura');
    expect(c).toHaveLength(1);
    const it0 = itemDeBase(c[0], 'x');
    expect(it0.precio).toBe('10po');
    expect(it0.detalles?.['Calidad']).toBe('Simple');
  });
  it('5 mochilas toscas y el platino a 10 po', () => {
    expect(base.filter((o) => o.tipo === 'mochila').map((o) => o.nombre)).toEqual(['Morral', 'Mochila de contrabandista', 'Mochila de viaje', 'Mochila de explorador', 'Armazón de porteador']);
    expect(base.find((o) => o.nombre === 'Platino')?.precio).toBe('10po');
  });
  it('el equipo inicial encuentra sus objetos', () => {
    for (const n of trocearEquipo('10 antorchas, odre, cuerda de cáñamo, 2 frascos de aceite, petate, 10 raciones, yesquero').objetos)
      expect(buscarObjeto(base, n.nombre), n.nombre).not.toBeNull();
  });
});
