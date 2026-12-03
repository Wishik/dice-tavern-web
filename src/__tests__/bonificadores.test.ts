import { describe, expect, it } from 'vitest';
import { nuevoPersonaje, normalizar } from '../personaje';
import { bonoArma, car, pgExtra, valorHabilidad, valorSalvacion } from '../rules';
import { cubre, notasEquipo } from '../bonosObjetos';
import type { BonoItem, Item, Personaje } from '../types';

const item = (x: Partial<Item>): Item => ({ id: Math.random().toString(36), nombre: 'X', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });
const anillo = (bonos: BonoItem[]) => item({ tipo: 'anillo', nombre: 'Anillo', bonos });

describe('bonificadores de la lista de la mesa', () => {
  it('grupos: físicas, mentales, todas', () => {
    expect(cubre('car:fisicas', 'FUE')).toBe(true);
    expect(cubre('car:fisicas', 'INT')).toBe(false);
    expect(cubre('salv:mentales', 'salv:SAB')).toBe(true);
    expect(cubre('hab:sociales', 'hab:persuasion')).toBe(true);
    expect(cubre('hab:fisicas', 'hab:percepcion')).toBe(true);
    expect(cubre('hab:cognitivas', 'hab:sigilo')).toBe(false);
    expect(cubre('conjBono', 'cdConjuro')).toBe(true);
  });
  it('características, salvaciones y habilidades por grupo (solo equipado en su casilla)', () => {
    const p = nuevoPersonaje();
    const fue = car(p, 'FUE');
    const a = anillo([{ donde: 'car:fisicas', valor: 2 }, { donde: 'salv:todas', valor: 1 }, { donde: 'hab:sociales', valor: 3 }]);
    p.equipo.manoHabil = a; // en la mano no cuenta
    expect(car(p, 'FUE')).toBe(fue);
    p.equipo.manoHabil = null; p.equipo.anillo1 = a;
    expect(car(p, 'FUE')).toBe(fue + 2);
    const s = valorSalvacion(p, 'INT');
    const h = valorHabilidad(p, 'persuasion');
    p.equipo.anillo1 = null;
    expect(valorSalvacion(p, 'INT')).toBe(s - 1);
    expect(valorHabilidad(p, 'persuasion')).toBe(h - 3);
  });
  it('armas: del arma, todas, cuerpo a cuerpo, distancia y al lanzar', () => {
    const p = nuevoPersonaje();
    const espada = item({ tipo: 'arma', nombre: 'Espada', detalles: { 'Daño': '1d8 Cortante', 'Propiedades': '' }, bonos: [{ donde: 'arma:bono', valor: 1 }], bonosV2: true });
    const arco = item({ tipo: 'arma', nombre: 'Arco corto', detalles: { 'Daño': '1d6 Perforante', 'Propiedades': 'Munición, Alcance (80/320)' } });
    const daga = item({ tipo: 'arma', nombre: 'Daga', detalles: { 'Daño': '1d4 Perforante', 'Propiedades': 'Sutil, Arrojadiza (20/60)' } });
    p.equipo.manoHabil = espada; p.equipo.manoTorpe = daga;
    const base = (x: Item, arr = false) => bonoArma(p, x, arr).ataque;
    const e0 = base(espada), a0 = base(arco), d0 = base(daga), dl0 = base(daga, true);
    p.equipo.anillo1 = anillo([{ donde: 'ataque:cac', valor: 1 }, { donde: 'ataque:dist', valor: 2 }, { donde: 'ataque:arroj', valor: 3 }, { donde: 'ataque', valor: 10 }]);
    expect(base(espada) - e0).toBe(11);
    expect(base(arco) - a0).toBe(12);
    expect(base(daga) - d0).toBe(11);
    expect(base(daga, true) - dl0).toBe(13);
  });
  it('PG máximos con %: sobre el máximo base, a la baja', () => {
    const p = nuevoPersonaje();
    p.pg.max = 15; p.pgExtra = 0;
    p.equipo.amuleto = item({ tipo: 'amuleto', nombre: 'Amuleto', bonos: [{ donde: 'pgMax', valor: 10, pct: true }, { donde: 'pgMax', valor: 3 }] });
    expect(pgExtra(p).filter((x) => x.texto.includes('Amuleto')).map((x) => x.valor)).toEqual([1, 3]);
  });
  it('PG máximos con % y número a la vez, también negativos', () => {
    const p = nuevoPersonaje();
    p.pg.max = 30; p.pgExtra = 0;
    p.equipo.amuleto = item({ tipo: 'amuleto', nombre: 'Amuleto', bonos: [{ donde: 'pgMax', porc: 10, valor: 2 }, { donde: 'pgMax', porc: -50, valor: -1 }] });
    expect(pgExtra(p).filter((x) => x.texto.includes('Amuleto')).map((x) => x.valor)).toEqual([5, -16]);
  });
  it('notas y migración de ataque/daño en armas', () => {
    const p = nuevoPersonaje();
    p.equipo.capa = item({ tipo: 'capa', nombre: 'Capa', bonos: [{ donde: 'nota', valor: 0, texto: 'Resistencia al fuego' }] });
    expect(notasEquipo(p)).toEqual([{ texto: 'Resistencia al fuego', origen: 'Capa' }]);
    const q = normalizar({ mochila: [item({ id: 'w', tipo: 'arma', nombre: 'Maza', bonos: [{ donde: 'dano', valor: 2 }] })] } as unknown as Personaje);
    expect(q.mochila.find((x) => x.id === 'w')!.bonos).toEqual([{ donde: 'arma:dano', valor: 2 }]);
  });
});
