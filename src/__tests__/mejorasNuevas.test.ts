import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { sincronizarConjurosObjetos } from '../conjurosObjetos';
import { bonoHabilidad } from '../bonos';
import { competenciasAuto } from '../competencias';
import { sumaEquipo } from '../bonosObjetos';
import { desgloseHabilidad, desgloseSalvacion } from '../rules';
import type { Item } from '../types';

const item = (x: Partial<Item>): Item => ({ id: 'i1', nombre: 'Varita', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });

describe('mejoras nuevas de objetos', () => {
  it('conceder un conjuro: aparece con el objeto, se actualiza y se va con él', () => {
    const p = nuevoPersonaje('x');
    const v = item({ tipo: 'anillo', bonos: [{ donde: 'conjuro', valor: 0, conjuro: { nombre: 'Escudo', nivel: 1, cargas: { max: 3, recarga: 'largo' } } }] });
    p.mochila = [v];
    expect(sincronizarConjurosObjetos(p)).toBe(true);
    expect(p.conjuros.map((c) => [c.nombre, c.fijo?.objeto?.id, c.fijo?.cargas?.max])).toEqual([['Escudo', 'i1', 3]]);
    p.conjuros[0].fijo!.cargas!.usadas = 2;
    v.bonos![0].conjuro!.cargas!.max = 5;
    sincronizarConjurosObjetos(p);
    expect(p.conjuros[0].fijo!.cargas).toEqual({ max: 5, recarga: 'largo', usadas: 2 });
    expect(sincronizarConjurosObjetos(p)).toBe(false);
    p.mochila = [];
    sincronizarConjurosObjetos(p);
    expect(p.conjuros).toEqual([]);
  });
  it('competencias y ataques por turno solo equipado', () => {
    const p = nuevoPersonaje('x');
    p.equipo.anillo1 = item({ tipo: 'anillo', bonos: [{ donde: 'comp:hab:sigilo', valor: 0 }, { donde: 'comp:armas', valor: 0, texto: 'Armas marciales' }, { donde: 'ataques:habil', valor: 1 }] });
    expect(bonoHabilidad(p, 'sigilo', false).comp).toBe(true);
    expect(competenciasAuto(p).find((c) => c.es === 'Armas marciales')?.origenes).toContain('🎒 Varita');
    expect(sumaEquipo(p, 'ataques:habil')).toBe(1);
    p.mochila = [p.equipo.anillo1!]; p.equipo.anillo1 = null;
    expect(bonoHabilidad(p, 'sigilo', false).comp).toBe(false);
  });
  it('competencia en grupos, salvaciones y pericia (que da también la competencia)', () => {
    const p = nuevoPersonaje('x');
    p.equipo.amuleto = item({ tipo: 'amuleto', nombre: 'Amuleto', bonos: [{ donde: 'comp:hab:sociales', valor: 0 }, { donde: 'pericia:hab:arcano', valor: 0 }, { donde: 'comp:salv:mentales', valor: 0 }] });
    const t = (l: { texto: string }[]) => l.map((x) => x.texto).join('|');
    expect(bonoHabilidad(p, 'persuasion', false).compObjeto).toBe(true);
    expect(t(desgloseHabilidad(p, 'persuasion'))).toContain('Competencia (🎒 Amuleto)');
    expect(t(desgloseHabilidad(p, 'arcano'))).toMatch(/Competencia \(🎒 Amuleto\).*Pericia \(🎒 Amuleto\)/);
    expect(t(desgloseHabilidad(p, 'sigilo'))).not.toContain('Amuleto');
    expect(t(desgloseSalvacion(p, 'SAB'))).toContain('Competencia (🎒 Amuleto)');
    expect(t(desgloseSalvacion(p, 'FUE'))).not.toContain('Amuleto');
  });
});
