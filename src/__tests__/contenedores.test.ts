import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ObjetoBase } from '../data';
import type { Item } from '../types';
import { usosLibres, usosCaben, migrarLiquido, envasar, esLiquidoBase, motivoNoCabe, meterDentro, precioEnvasado, precioGranel, recipienteHabitual, trasvasar } from '../contenedores';
import { itemMoneda } from '../monedero';

const base: ObjetoBase[] = JSON.parse(readFileSync('public/data/objetos.json', 'utf8'));
const b = (n: string) => base.find((o) => o.nombre === n)!;
const it_ = (x: Partial<Item>): Item => ({ id: Math.random().toString(36), nombre: 'X', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });

describe('líquidos', () => {
  it('precios envasados: poción en vial 30 po, aceite en frasco 1 pp, agua solo el recipiente', () => {
    const vial = b('Vial'), frasco = b('Frasco'), odre = b('Odre');
    expect(esLiquidoBase(b('Poción de curación menor'))).toBe(true);
    expect(recipienteHabitual(b('Poción de curación menor'), base)?.nombre).toBe('Vial');
    expect(precioEnvasado(b('Poción de curación menor'), vial, base)).toBe(3000);
    expect(precioEnvasado(b('Aceite'), frasco, base)).toBe(10);
    expect(precioEnvasado(b('Agua'), odre, base)).toBe(20);
    expect(precioGranel(b('Aceite'), 2, base)).toBe(8);
    expect(precioEnvasado(b('Agua bendita'), frasco, base)).toBe(2500);
    expect(precioEnvasado(b('Cerveza común'), b('Jarra'), base)).toBe(4 + 2);
  });
  it('trasvasar: del odre al frasco hasta llenarlo; no se mezclan líquidos distintos', () => {
    const odre = envasar(b('Aguardiente'), b('Odre'));
    const frasco = envasar(b('Aceite'), b('Frasco')); delete frasco.liquido;
    expect(odre.liquido!.usos).toBe(20);
    expect(trasvasar(odre, frasco)).toBe(5);
    expect(odre.liquido!.usos).toBe(15);
    expect(usosLibres(frasco)).toBe(0);
    const otro = envasar(b('Aceite'), b('Frasco')); otro.liquido!.usos = 1;
    expect(trasvasar(odre, otro)).toBe(0);
  });
});

describe('contenedores', () => {
  it('boca: en un vial solo diminutos; en la olla pequeños; un solo mediano en el cubo', () => {
    const vial = envasar(b('Agua'), b('Vial')); delete vial.liquido;
    expect(motivoNoCabe(vial, it_({ tamano: 'pequeno' }))).toMatch(/Boca estrecha/);
    const olla = envasar(b('Agua'), b('Olla de hierro')); delete olla.liquido;
    expect(motivoNoCabe(olla, it_({ tamano: 'pequeno' }))).toBeNull();
    expect(motivoNoCabe(olla, it_({ tamano: 'mediano' }))).toMatch(/olla/);
    const cubo = envasar(b('Agua'), b('Cubo')); delete cubo.liquido;
    meterDentro(cubo, it_({ tamano: 'mediano' }));
    expect(motivoNoCabe(cubo, it_({ tamano: 'mediano' }))).toMatch(/un solo/);
  });
  it('un objeto sumergido quita litros: un cubo lleno no admite nada más', () => {
    const cubo = envasar(b('Agua'), b('Cubo'));
    expect(cubo.liquido!.usos).toBe(20);
    expect(motivoNoCabe(cubo, it_({ tamano: 'pequeno' }))).toMatch(/L libres/);
    const vacio = envasar(b('Agua'), b('Cubo')); delete vacio.liquido;
    meterDentro(vacio, it_({ tamano: 'pequeno' }));
    expect(usosCaben(vacio, b('Agua'))).toBe(16);
  });
  it('usos que caben (hacia abajo): botella 3 de vino, 1 de cerveza, 7 de licor; fuego de alquimista solo en frasco', () => {
    expect(envasar(b('Vino de mesa'), b('Botella de cristal')).liquido!.usos).toBe(3);
    expect(envasar(b('Cerveza común'), b('Botella de cristal')).liquido!.usos).toBe(1);
    expect(envasar(b('Ron'), b('Botella de cristal')).liquido!.usos).toBe(7);
    expect(envasar(b('Poción de curación'), b('Vial')).liquido!.usos).toBe(1);
    const cant = envasar(b('Agua'), b('Cantimplora')); delete cant.liquido;
    expect(usosLibres(cant, b('Fuego de alquimista'))).toBe(0);
    expect(envasar(b('Fuego de alquimista'), b('Frasco')).liquido!.usos).toBe(1);
  });
  it('material: copa de cristal frágil; migración de dosis antiguas a usos', async () => {
    const { esFragil } = await import('../contenedores');
    const copa = envasar(b('Agua'), { ...b('Copa'), calidad: 'cristal' });
    expect(copa.precio).toBe('1pp'); expect(esFragil(copa)).toBe(true);
    expect(esFragil(envasar(b('Agua'), b('Copa')))).toBe(false);
    const viejo = { ...it_({ tipo: 'recipiente', nombre: 'Odre' }), dosisMax: 20, liquido: { item: it_({ nombre: 'Agua' }), dosis: 20 } } as unknown as Item;
    migrarLiquido(viejo);
    expect(viejo.litros).toBe(2); expect(viejo.liquido!.usos).toBe(8);
  });
  it('bolsa: 200 monedas en 100 unidades (media unidad cada una); en el Monedero solo riquezas', () => {
    const bolsa = it_({ nombre: 'Bolsa', tipo: 'contenedor', clase: 'flexible', capacidad: 1, tamano: 'pequeno' });
    expect(motivoNoCabe(bolsa, itemMoneda('PO', 200), true)).toBeNull();
    meterDentro(bolsa, itemMoneda('PO', 200));
    expect(motivoNoCabe(bolsa, itemMoneda('PP', 1), true)).toMatch(/No cabe/);
    expect(motivoNoCabe(it_({ tipo: 'contenedor', capacidad: 1 }), it_({ tamano: 'pequeno' }), true)).toMatch(/riquezas/);
  });
});

describe('equipo inicial', () => {
  it('el aceite y el ácido llegan envasados', async () => {
    const { nuevoPersonaje } = await import('../personaje');
    const { meterEquipoInicial } = await import('../equipoInicial');
    const p = nuevoPersonaje();
    meterEquipoInicial(p, 'Mochila, 2 frascos de aceite, Ácido', base);
    const todo = [...p.mochila, ...(p.suelo ?? [])];
    const aceite = todo.find((i) => i.liquido?.item.nombre === 'Aceite');
    expect(aceite?.nombre).toBe('Frasco');
    expect(aceite?.cantidad).toBe(2);
    expect(aceite?.liquido?.usos).toBe(2);
    expect(todo.find((i) => i.liquido?.item.nombre === 'Ácido')?.nombre).toBe('Vial');
  });
});
