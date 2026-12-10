import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { contarMonedas, convertirEn, itemMoneda, pagar, recibir, valorTotalPC } from '../monedero';
import { cabeEnEnganche, huecosSuelto } from '../huecos';
import { estadoCarga, ponerEnRanura } from '../rules';
import type { Item } from '../types';

const it_ = (x: Partial<Item>): Item => ({ id: Math.random().toString(36), nombre: 'X', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });
const bolsa = (grande = false) => it_({ nombre: grande ? 'Bolsa grande' : 'Bolsa', subtipo: grande ? 'Bolsa grande' : 'Bolsa', tipo: 'contenedor', clase: 'flexible', capacidad: grande ? 2 : 1, tamano: grande ? 'mediano' : 'pequeno' });

describe('monedas como objetos', () => {
  it('recibir: primero al Monedero (100 por bolsa), luego sueltas a la mochila, luego al suelo', () => {
    const p = nuevoPersonaje();
    p.equipo.monedero = bolsa();
    ponerEnRanura(p, 'mochila', it_({ nombre: 'Morral', subtipo: 'Morral', tipo: 'mochila', huecos: 7 }));
    const r = recibir(p, [{ m: 'PO', n: 160 }]);
    expect(r).toEqual({ monedero: 100, mochila: 60, suelo: 0 });
    expect(huecosSuelto(p.mochila[0]) + (p.mochila[1] ? huecosSuelto(p.mochila[1]) : 0)).toBe(2); // 50 + 10
    expect(valorTotalPC(p)).toBe(16000);
    const q = nuevoPersonaje();
    expect(recibir(q, [{ m: 'PC', n: 5 }]).suelo).toBe(5); // sin monedero ni mochila
  });
  it('pagar: del Monedero primero, de menos valor a más, y el cambio vuelve', () => {
    const p = nuevoPersonaje();
    p.equipo.monedero = bolsa(true);
    recibir(p, [{ m: 'PO', n: 3 }, { m: 'PP', n: 4 }]);
    const r = pagar(p, 140)!; // 1po 4pp
    expect(r.cambio).toBe(0);
    expect(valorTotalPC(p)).toBe(200);
    const r2 = pagar(p, 150)!;
    expect(r2.cambio).toBe(50);
    expect(valorTotalPC(p)).toBe(50);
    expect(contarMonedas(p).PP).toBe(5);
    expect(pagar(p, 1000)).toBeNull();
  });
  it('convertir dentro de la bolsa: 100 PC = 1 PO, y avisa si no cabe', () => {
    const b = bolsa(); b.contenido = [itemMoneda('PC', 100)];
    expect(convertirEn(b, 'PC', 'PO', 100)).toBeNull();
    expect(b.contenido!.map((y) => `${y.cantidad} ${y.nombre}`)).toEqual(['1 Oro']);
    const c = bolsa(); c.contenido = [itemMoneda('PO', 50), itemMoneda('PC', 50)];
    expect(convertirEn(c, 'PO', 'PP', 10)).toMatch(/No caben/);
  });
  it('bolsa con solo diminutos: ocupa los huecos usados, sin el +1', () => {
    const b = bolsa(); b.contenido = [itemMoneda('PO', 80)];
    expect(huecosSuelto(b)).toBe(1);
    b.contenido.push(it_({ nombre: 'Gema', tipo: 'joya', tipoM: 'Riqueza', subtipo: 'Gema', tamano: 'pequeno' }));
    expect(huecosSuelto(b)).toBe(2); // 80 + 20 = 100 unidades → 1 hueco, + 1 (ya no solo diminutos)
  });
});

describe('atado a la mochila y ropa', () => {
  it('enganches: antorchas hasta 5, nunca contenedores, tamaño máximo', () => {
    const ant = it_({ nombre: 'Antorcha', subtipo: 'Antorcha', tamano: 'pequeno', cantidad: 4 });
    expect(cabeEnEnganche('antorchas', ant, [])).toBeNull();
    expect(cabeEnEnganche('antorchas', { ...ant, cantidad: 2 }, [ant])).toMatch(/5/);
    expect(cabeEnEnganche('cuerda', bolsa(), [])).toMatch(/contenedor/);
    expect(cabeEnEnganche('yesquero', it_({ tamano: 'mediano' }), [])).toMatch(/pequeño/);
    expect(cabeEnEnganche('tienda', it_({ nombre: 'Tienda grande de clima frío', subtipo: 'Tienda', tamano: 'gargantuesco' }), [])).toBeNull();
  });
  it('ropa acorazada: −5 pies', () => {
    const p = nuevoPersonaje();
    p.equipo.ropa = it_({ tipo: 'ropa', acorazada: true });
    expect(estadoCarga(p).penalizacion).toBe(-5);
  });
});
