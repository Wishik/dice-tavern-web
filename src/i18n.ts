import { useEffect, useState } from 'react';

/** Idioma de la interfaz. Los textos del manual (conjuros, rasgos, clases…) siguen en español. */
export type Idioma = 'es' | 'ru';
const CLAVE = 'dicetavern.idioma';
let actual: Idioma = (() => { try { return localStorage.getItem(CLAVE) === 'ru' ? 'ru' : 'es'; } catch { return 'es'; } })();
const oyentes = new Set<() => void>();

export const idioma = () => actual;
export function cambiarIdioma(i: Idioma) {
  actual = i;
  try { localStorage.setItem(CLAVE, i); } catch { /* sin almacenamiento */ }
  document.documentElement.lang = i;
  oyentes.forEach((f) => f());
}
/** Hace que el componente se vuelva a pintar al cambiar de idioma. */
export function useIdioma(): Idioma {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((x) => x + 1); oyentes.add(f); return () => { oyentes.delete(f); }; }, []);
  return actual;
}
/** Texto en el idioma actual: L('Añadir', 'Добавить'). */
export const L = (es: string, ru: string) => (actual === 'ru' ? ru : es);
/** Busca la traducción de un nombre (clase, raza, habilidad…); si no hay, deja el original. */
export const T = (mapa: Record<string, string>, s: string) => (actual === 'ru' ? mapa[s] ?? s : s);

export const RU_CLASES: Record<string, string> = {
  'Bárbaro': 'Варвар', 'Bardo': 'Бард', 'Brujo': 'Колдун', 'Clérigo': 'Жрец', 'Druida': 'Друид', 'Explorador': 'Следопыт',
  'Guerrero': 'Воин', 'Hechicero': 'Чародей', 'Mago': 'Волшебник', 'Monje': 'Монах', 'Paladín': 'Паладин', 'Pícaro': 'Плут',
};
export const RU_RAZAS: Record<string, string> = {
  'Aasimar': 'Аасимар', 'Anuro': 'Ануро', 'Araina': 'Араина', 'Asura': 'Асура', 'Avianthar': 'Авиантар', 'Charr': 'Чарр',
  'Diablillo': 'Бесёнок', 'Dracónido': 'Драконорождённый', 'Elfos lunares (Altos elfos)': 'Высшие эльфы', 'Elfos del bosque': 'Лесные эльфы',
  'Elfos oscuros (drow)': 'Тёмный эльф (дроу)', 'Enanos de las montañas': 'Горные дварфы', 'Enanos de las colinas': 'Холмовые дварфы',
  'Enanos grises (Duergar)': 'Серые дварфы (дуэргары)', 'Félidos': 'Фелиды', 'Fúngicos': 'Грибовики', 'Githyanki': 'Гитъянки',
  'Gnomos': 'Гном', 'Gnomos grises (Svirfneblin)': 'Глубинные гномы (свирфнеблины)', 'Goblins': 'Гоблин', 'Humanos': 'Человек',
  'Insectoides': 'Инсектоид', 'Kitsune': 'Кицунэ', 'Kóbolds': 'Кобольд', 'Medianos': 'Полурослики', 'Norn': 'Норн', 'Orcos': 'Орк',
  'Rátidos': 'Крысолюды', 'Reptilianos': 'Рептилоиды', 'Semielfos lunares (Semi Altos Elfos)': 'Полуэльф (высший)', 'Semielfos de los bosques': 'Полуэльф (лесной)',
  'Semielfos oscuros (Ni’Ssilin)': 'Полуэльф (тёмный, Ни’Сcилин)', 'Semiorcos': 'Полуорк', 'Sylvari': 'Сильвари', 'Taratuga': 'Таратуга',
  'Tiefling': 'Тифлинг', 'Trol de hielo (Drakkari)': 'Ледяной тролль (Драккари)', 'Trol de la jungla (Gurubashi)': 'Тролль джунглей (Гурубаши)',
  'Trol del bosque (Amani)': 'Лесной тролль (Амани)', 'Trol lanza-negra': 'Тролль Черного Копья', 'Trol zandalari': 'Зандаларский тролль',
};
export const RU_ATRIBUTOS: Record<string, string> = { FUE: 'СИЛ', DES: 'ЛОВ', CON: 'ТЕЛ', INT: 'ИНТ', SAB: 'МДР', CAR: 'ХАР' };
export const RU_NOMBRE_ATRIBUTO: Record<string, string> = {
  Fuerza: 'Сила', Destreza: 'Ловкость', 'Constitución': 'Телосложение', Inteligencia: 'Интеллект', 'Sabiduría': 'Мудрость', Carisma: 'Харизма',
};
export const RU_HABILIDADES: Record<string, string> = {
  arcano: 'Магия', historia: 'История', investigacion: 'Анализ', medicina: 'Медицина', naturaleza: 'Природа', religion: 'Религия',
  supervivencia: 'Выживание', acrobacias: 'Акробатика', atletismo: 'Атлетика', juegoManos: 'Ловкость рук', percepcion: 'Внимательность',
  sigilo: 'Скрытность', engano: 'Обман', interpretacion: 'Выступление', intimidacion: 'Запугивание', perspicacia: 'Проницательность',
  persuasion: 'Убеждение', animales: 'Уход за животными',
};
export const RU_MONEDAS: Record<string, string> = { Mithril: 'Мифрил', Platino: 'Платина', Oro: 'Золото', Electro: 'Электрум', Plata: 'Серебро', Cobre: 'Медь' };

/** Traduce «Pícaro / Guerrero» clase por clase. */
export const trClases = (s: string) => s.split(' / ').map((c) => { const m = c.match(/^(.*?)(\s\d+)?$/)!; return T(RU_CLASES, m[1]) + (m[2] ?? ''); }).join(' / ');
