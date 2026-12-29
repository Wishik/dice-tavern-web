import { describe, it, expect } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { itemMoneda, pagarCon, propuestaPago, textoNoLlega, valorParaPagar, contarMonedas } from '../monedero';
import type { Item } from '../types';

const pj = () => {
  const p = nuevoPersonaje('X');
  const anillo = { ...itemMoneda('PO', 1), id: 'anillo', nombre: 'Anillo de oro', subtipo: 'Joya', precio: '5po' } as Item;
  p.equipo.monedero = { id: 'b', nombre: 'Bolsa', subtipo: 'Bolsa', tipo: 'contenedor', cantidad: 1, contenido: [itemMoneda('PO', 100), anillo] } as unknown as Item;
  return p;
};
describe('pagar con monedas y joyas', () => {
  it('el dinero que llevas cuenta las joyas del Monedero', () => {
    const p = pj();
    expect(valorParaPagar(p)).toBe(10500);
    expect(textoNoLlega(p, 150000)).toMatch(/105 po.*100 po en monedas y 5 po en gemas y joyas/);
  });
  it('Automático propone y no paga; con cambio', () => {
    const p = pj();
    const e = propuestaPago(p, 10300);
    expect(Object.values(e).reduce((a, b) => a + b, 0)).toBe(101); expect(e.anillo).toBe(1);
    expect(contarMonedas(p).PO).toBe(100);
    const r = pagarCon(p, e, 10300);
    expect(r.error).toBeUndefined(); expect(r.cambio).toBe(200);
    expect(contarMonedas(p).PO).toBe(2);
  });
});
