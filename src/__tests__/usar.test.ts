import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ObjetoBase } from '../data';
import { itemDeBase } from '../data';
import { nuevoPersonaje } from '../personaje';
import { meterEnMochila, ponerEnRanura } from '../rules';
import { envasar } from '../contenedores';
import { accionesDe, aplicarUso, comprobarUso, costeAcciones, dadosDe, dejarRecipienteEnSuelo, recargarLampara, cdDe } from '../usar';

const base: ObjetoBase[] = JSON.parse(readFileSync('public/data/objetos.json', 'utf8'));
const b = (n: string) => itemDeBase(base.find((o) => o.nombre === n)!, Math.random().toString(36).slice(2));
const ob = (n: string) => base.find((o) => o.nombre === n)!;
const pj = () => { const p = nuevoPersonaje(); p.caracteristicas.FUE = 14; ponerEnRanura(p, 'mochila', b('Mochila de viaje')); return p; };

describe('botón Usar', () => {
  it('poción: acción «Beberla…», cura 2d4+2, gasta la dosis y deja el vial vacío', () => {
    const p = pj();
    const v = envasar(ob('Poción de curación menor'), ob('Vial')); meterEnMochila(p, v);
    const [a] = accionesDe(v);
    expect(a.nombre).toMatch(/^Beberla/);
    expect(dadosDe(v, a).cura).toBe('2d4+2');
    expect(costeAcciones(v, a, 'mochila').resumen).toMatch(/este turno y la del siguiente/);
    expect(costeAcciones(v, a, 'cinturon').resumen).toBe('Total: una acción adicional.');
    const r = aplicarUso(p, v.id, a);
    expect(r.recipienteVacio).toBe(v.id);
    expect(p.mochila.find((y) => y.id === v.id)?.liquido).toBeUndefined();
  });
  it('aceite: dos acciones; lanzarlo rompe el frasco', () => {
    const p = pj();
    const f = envasar(ob('Aceite'), ob('Frasco')); meterEnMochila(p, f);
    const acc = accionesDe(f);
    expect(acc.map((x) => x.nombre)).toEqual(['Empapar a una criatura', 'Empapar un espacio']);
    expect(acc[0].lanzar).toBe(true);
    expect(cdDe(p, acc[0])).toBe(8 + 0 + 2);
    aplicarUso(p, f.id, acc[0]);
    expect(p.mochila.some((y) => y.id === f.id)).toBe(false);
  });
  it('abrojos: necesita 20; recupera con 4+ al suelo', () => {
    const p = pj();
    const ab = { ...b('Abrojos'), cantidad: 24 }; meterEnMochila(p, ab);
    const [a] = accionesDe(ab);
    expect(comprobarUso(p, ab, a)).toBeNull();
    let i = 0; const r = aplicarUso(p, ab.id, a, () => (i++ % 2 ? 0.9 : 0.1));
    expect(r.recuperadas).toBe(10);
    expect(p.suelo?.[0].cantidad).toBe(10);
    expect(comprobarUso(p, p.mochila.find((y) => y.id === ab.id)!, a)).toMatch(/necesitas 20 y tienes 4/);
  });
  it('antorcha por cuartos: 4 usos de ¼ y desaparece', () => {
    const p = pj();
    const t = { ...b('Antorcha'), cantidad: 2 }; meterEnMochila(p, t);
    const a = accionesDe(t)[0];
    expect(a.cuarto).toBe(true);
    for (let k = 0; k < 4; k++) aplicarUso(p, t.id, a);
    expect(p.mochila.find((y) => y.id === t.id)?.cantidad).toBe(1);
  });
  it('papel necesita tinta y pluma', () => {
    const p = pj();
    const pa = b('Papel'); meterEnMochila(p, pa);
    const a = accionesDe(pa)[0];
    expect(comprobarUso(p, pa, a)).toMatch(/tinta y pluma/);
    meterEnMochila(p, b('Tinta')); meterEnMochila(p, b('Pluma'));
    expect(comprobarUso(p, pa, a)).toBeNull();
  });
  it('lámpara: sin aceite no se enciende; un frasco da 6 horas', () => {
    const p = pj();
    const l = b('Lámpara'); meterEnMochila(p, l);
    const a = accionesDe(l)[0];
    expect(comprobarUso(p, l, a)).toMatch(/no tiene aceite/);
    const f = envasar(ob('Aceite'), ob('Frasco')); meterEnMochila(p, f);
    expect(recargarLampara(p, l.id, f.id)).toBeNull();
    aplicarUso(p, l.id, a);
    expect(p.mochila.find((y) => y.id === l.id)?.queda).toBe(5.75);
  });
  it('vial vacío al suelo: 90 % de romperse', () => {
    const p = pj();
    const v = b('Vial'); meterEnMochila(p, v);
    expect(dejarRecipienteEnSuelo(p, v.id, () => 0.95)).toBe(false);
    expect(p.suelo?.length).toBe(1);
  });
});
