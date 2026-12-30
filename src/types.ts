export type Atributo = 'FUE' | 'DES' | 'CON' | 'INT' | 'SAB' | 'CAR';
/** Cómo cuenta la duración de un estado: hasta que se quite, turnos de la criatura afectada o asaltos (rondas). */
export type ModoDuracion = 'inf' | 'turnos' | 'asaltos';
/** Detalles de un estado activo (src/estados.tsx). Sin `modo` y con `dur` = asaltos (datos antiguos). */
export interface DetalleEstado {
  dur?: number; modo?: ModoDuracion; /** Duración real cuando no cabe en asaltos («1 hora»). */ nota?: string;
  dano?: string; /** Quién lo causó (nombre de un combatiente). */ causa?: string;
  /** Repite la TS al final de cada uno de sus turnos; si la supera, se quita. */ ts?: { atr: Atributo; cd: number; desv?: boolean };
  /** Estados dependientes que el DM quitó a la fuerza (no se vuelven a poner mientras dure este). */ sinDep?: string[];
  /** Ralentizado: reducciones (solo cuenta la mayor). */ ralent?: { pies?: number; mitad?: boolean }[];
  /** Asfixiándose: asaltos de aire que le quedan; niveles de agotamiento que ha sumado (se quitan con el estado). */ aire?: number; agot?: number;
  /** Moribundo: TS contra la muerte. */ exitos?: number; fallos?: number;
  /** Envenenado: venenos que está sufriendo, cada uno con sus contadores (Катя, D4). */ venenos?: VenenoActivo[];
  /** Contador (Desnutrido, Deshidratado, Alcohol). */ contador?: number;
  /** «_agot»: niveles de Agotamiento por el clima (calor y frío), dentro del propio Agotamiento. */ calor?: number; frio?: number;
  /** Comida (v1.5): clase de la última comida, descansos terminados desde entonces (se quita al 2.º) y ventaja contra el Agotamiento pendiente. */ clase?: ClaseComida; descansos?: number; ventaja?: boolean;
  /** Efectos de bebida: de qué bebida viene; Vigorizado: PG temporales que dio. */ fuente?: string; pg?: number;
  /** Intoxicado: puntos. */ puntos?: number;
  /** Alcohol: Inconsciente por el alcohol (TS fallada). */ inc?: boolean;
  /** «_dm»: TS que tiene que resolver el DM (Superada/Fallada). */ pend?: AvisoTS[];
  /** «_permisos»: peticiones al máster para atar algo no pensado para el enganche, y las que dijo que no (Катя 29-dic). */ peticiones?: PeticionAtado[]; rechazos?: string[];
  /** «_dia»: lo comido y bebido desde el último Amanecer. */ dia?: DiaComida;
}
export type ClaseComida = 'pobre' | 'comun' | 'comerciante' | 'noble' | 'realeza';
export type EfectoBebida = 'coraje' | 'vigorizado' | 'templado' | 'fuegoEnano' | 'lucidez' | 'encanto' | 'protegido';
/** TS que el DM resuelve con Superada/Fallada (v1.5). */
export interface AvisoTS { id: string; tipo: 'ebrio' | 'inconsciente' | 'malEstado' | 'clima'; /** Clima: calor o frío. */ clima?: 'calor' | 'frio'; /** Clima: caso que cuenta como «No tira» (refugio completo…): solo se pregunta si quitar Agotamiento. */ noTira?: string; /** Clima: ventaja o desventaja. */ modo?: 'normal' | 'ventaja' | 'desventaja'; cd: number | null; texto: string; /** Comida en mal estado: su nombre y los puntos de Intoxicado si falla. */ comida?: string; puntos?: number }
/** Día de comida y bebida (de Amanecer a Amanecer). */
export interface DiaComida { comidas: { nombre: string; puntos: number }[]; /** Usos de bebida sin alcohol. */ bebido: number; /** Días seguidos sin llegar a lo necesario (pero con la mitad o más). */ sinLlegar?: number }
/** Un veneno dentro de Envenenado. `deps`: estados que pone (Cegado, Apresado…). */
export interface VenenoActivo { nombre: string; modo?: ModoDuracion; dur?: number; nota?: string; ts?: { atr: Atributo; cd: number; desv?: boolean }; dano?: string; deps?: string[]; /** No da la desventaja de Envenenado (solo pone su estado, p. ej. Hiel de basilisco). */ sinEfecto?: boolean;
}
export const ATRIBUTOS: Atributo[] = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
export const NOMBRE_ATRIBUTO: Record<Atributo, string> = {
  FUE: 'Fuerza', DES: 'Destreza', CON: 'Constitución', INT: 'Inteligencia', SAB: 'Sabiduría', CAR: 'Carisma',
};

export type Moneda = 'PM' | 'PL' | 'PO' | 'PE' | 'PP' | 'PC';
export const MONEDAS: Moneda[] = ['PM', 'PL', 'PO', 'PE', 'PP', 'PC'];

export interface PeticionAtado { id: string; e: Enganche; item: string; nombre: string; cantidad: number }
export interface Item {
  id: string;
  /** Solo en las tabernas del máster: sin límite de existencias (la cantidad no se gasta). */
  ilimitado?: boolean;
  /** Solo en las tabernas: consumiciones gratis que quedan (una ronda a la que invita alguien). Cada «Usar» gasta una. */
  gratis?: number;
  /** Solo en el botín del máster: nombre del personaje al que se le robó. */
  robadoA?: string;
  nombre: string;
  descripcion: string;
  /** Precio libre, p. ej. "25po". Vacío si no se conoce. */
  precio: string;
  cantidad: number;
  /** Máximo de unidades por espacio (flechas/virotes: 20). Sin valor: la pila ocupa 1 espacio. */
  maxPorEspacio?: number;
  /** Categoría. «pocion» es de versiones antiguas (ahora «consumible»); «monedas» = bolsa de monedas. */
  tipo: TipoItem;
  /** Mejoras que da mientras está equipado: CA, ataque, daño, características, salvaciones, habilidades… */
  bonos?: BonoItem[];
  /** Mejoras ya pasadas al formato nuevo (ataque/daño «del arma» frente a «con armas»). */
  bonosV2?: boolean;
  /** Solo cinturones: tamaño (cuántos espacios de acceso rápido da). */
  cinturon?: TamanoCinturon;
  /** Creado (o editado) por un jugador: se guarda solo en la biblioteca de objetos de la partida. */
  propio?: boolean;
  /** Bolsa llena de monedas que sale de las bolsas de monedas al pasar de 500. */
  bolsa?: { moneda: Moneda; cantidad: number };
  /** Datos extra mostrados en la ficha del objeto (daño, CA, propiedades...). */
  detalles?: Record<string, string>;
  /** Contenedores de munición (aljaba…): unidades que lleva dentro (máx. 20). Antes estaba en las armas a distancia. */
  municion?: number;
  /** Munición: si se puede recuperar tras disparar (por defecto flechas, virotes y dardos de cerbatana). */
  recuperable?: boolean;
  /** En el suelo: quién lo tiró (solo se apila con lo de la misma persona). */
  tiradoPor?: string;
  /** Contenedores de munición: nombre de la munición que lleva dentro («Flechas»…). */
  municionDe?: string;
  /** Contenedores de munición: la munición que lleva dentro (sus mejoras cuentan al disparar). */
  municionItem?: Item;
  /** Bonificador mágico (+1, +2, +3): al ataque y daño de un arma, o a la CA de una armadura o escudo. */
  magico?: number;
  /** Daño extra del arma (p. ej. «1d6 fuego» de una espada flamígera). */
  danoExtra?: string;
  /** Solo en la biblioteca de la partida: objeto quitado a mano (firma de su contenido). */
  borrado?: string;
  // ---- Sistema de carga por huecos (manual casero, 2026-12) ----
  /** Tipo del manual («Arma sencilla cuerpo a cuerpo», «Contenedor flexible», «Útil»…): nunca cambia y decide las reglas. */
  tipoM?: string;
  /** Subtipo: el nombre base (en armas exóticas, el arma base). Nunca cambia aunque se renombre el objeto. */
  subtipo?: string;
  /** Tamaño: decide los huecos que ocupa. */
  tamano?: Tamano;
  /** Gargantuescos: huecos que ocupa. */
  ocupa?: number;
  /** Calidad (campo del objeto): mochilas, cinturón, ropa, túnica, capa, tiendas (escala Tosca…Obra maestra); cerraduras y esposas tienen su propia escala. */
  calidad?: Calidad | string;
  /** Gasto del objeto (nunca vacío: «Ninguno»). */
  gasto?: Gasto;
  /** Lo que queda de su gasto (usos o piezas); sin valor = lleno. */
  queda?: number;
  /** Atado en un enganche que no es el suyo, con permiso del máster (Катя 29-dic). */
  validadoMaster?: boolean;
  /** Veneno (u otra sustancia) untado en el arma o en la munición: daño extra en cada impacto mientras dure. */
  untado?: { nombre: string; /** Daño extra en cada impacto (Veneno básico). */ dano?: string; tipo: string; /** Munición: piezas untadas que quedan. */ piezas?: number; /** Venenos con TS: actúan en el primer impacto y se quitan. */ unaVez?: boolean; cd?: number; efecto?: string };
  alAgotarse?: string;
  /** Recuperable: no, sí (tirada por pieza) o siempre (red, trampa). */
  recuperableM?: 'no' | 'si' | 'siempre';
  combustible?: string;
  recipiente?: string;
  envase?: string;
  /** Contenedores (Катя 29-dic): capacidad en unidades (diminuto 1, pequeño 20, mediano 100, grande 200, enorme 300). */
  capacidadU?: number;
  /** Contenedores: huecos de capacidad. */
  capacidad?: number;
  /** Recipientes (y barrilete, barrica y barril): litros que caben (v1.5). */
  litros?: number;
  /** Líquidos: lo que mide un uso, en litros (agua 0,25; cerveza 0,5; licor 0,1; pociones, 1 vial = 0,1). */
  litrosUso?: number;
  /** Líquidos que solo van en un recipiente concreto (fuego de alquimista y agua bendita: «Frasco»). */
  soloEn?: string;
  boca?: 'estrecha' | 'mediana' | 'ancha';
  /** Contenedores: flexible o rígido. */
  clase?: 'flexible' | 'rigido';
  /** Contenedores de munición: piezas que caben. */
  capacidadMunicion?: number;
  /** Mochilas: huecos. */
  huecos?: number;
  /** Lo que lleva dentro una mochila que no está puesta (al quitártela, su contenido va con ella). */
  contenido?: Item[];
  /** Mochilas: lo atado por fuera (enganches) y el farol. Va siempre con la mochila. */
  atado?: Partial<Record<Enganche, Item[]>>;
  /** Ropa: sus 2 bolsillos (un objeto pequeño o diminuto en cada uno). */
  bolsillos?: Bolsillo[];
  /** Recipientes: el líquido que llevan (un solo líquido) y sus usos por unidad. */
  liquido?: { item: Item; usos: number };
  /** Ropa: forro acorazado (+350po). */
  acorazada?: boolean;
  /** Canalizadores unidos a este objeto (src/canalizadores.ts). */
  canalizadores?: { id: string; clase: 'Canalizador arcano' | 'Canalizador druídico' | 'Símbolo sagrado'; activo?: boolean }[];
  /** Comida: días desde que se compró (contador oculto; +1 en cada Amanecer) y días que lleva en mal estado. */
  dias?: number;
  diasMal?: number;
  /** Canalizador suelto: el activo de su clase. */
  activo?: boolean;
}
export type Enganche = 'antorchas' | 'cantimplora' | 'yesquero' | 'cuerda' | 'petate' | 'manta' | 'tienda' | 'farol';
export interface Bolsillo { item: Item | null; /** Más objetos diminutos (Катя 29-dic: hasta 20 diminutos, mezclados; cada pila es un objeto). */ mas?: Item[]; oculto?: boolean; /** CD para encontrarlo (la fija o la tirada de Juego de manos, la más alta). */ cd?: number }

export type Tamano = 'diminuto' | 'pequeno' | 'mediano' | 'grande' | 'enorme' | 'gargantuesco';
export const TAMANOS: { id: Tamano; es: string; ru: string; huecos: number; unidades: number }[] = [
  { id: 'diminuto', es: 'Diminuto', ru: 'Крошечный', huecos: 1, unidades: 1 },
  { id: 'pequeno', es: 'Pequeño', ru: 'Маленький', huecos: 1, unidades: 20 },
  { id: 'mediano', es: 'Mediano', ru: 'Средний', huecos: 1, unidades: 100 },
  { id: 'grande', es: 'Grande', ru: 'Большой', huecos: 2, unidades: 200 },
  { id: 'enorme', es: 'Enorme', ru: 'Огромный', huecos: 3, unidades: 300 },
  { id: 'gargantuesco', es: 'Gargantuesco', ru: 'Громадный', huecos: 4, unidades: 400 },
];
export type Calidad = 'tosca' | 'corriente' | 'buena' | 'excelente' | 'obra';
export const CALIDADES: { id: Calidad; es: string; ru: string; recargo: number; cinturon: number; precioCinturon: number; ropa: { clase: string; precio: number; bolsillo: number; cd: number } }[] = [
  { id: 'tosca', es: 'Tosca', ru: 'Грубое', recargo: 0, cinturon: 3, precioCinturon: 10, ropa: { clase: 'Pobre', precio: 2, bolsillo: 10, cd: 10 } },
  { id: 'corriente', es: 'Corriente', ru: 'Обычное', recargo: 25, cinturon: 4, precioCinturon: 35, ropa: { clase: 'Común', precio: 10, bolsillo: 25, cd: 12 } },
  { id: 'buena', es: 'Buena', ru: 'Хорошее', recargo: 100, cinturon: 5, precioCinturon: 110, ropa: { clase: 'Comerciante', precio: 25, bolsillo: 50, cd: 14 } },
  { id: 'excelente', es: 'Excelente', ru: 'Отличное', recargo: 400, cinturon: 7, precioCinturon: 410, ropa: { clase: 'Noble', precio: 100, bolsillo: 100, cd: 16 } },
  { id: 'obra', es: 'Obra maestra', ru: 'Шедевр', recargo: 1500, cinturon: 9, precioCinturon: 1510, ropa: { clase: 'Realeza', precio: 400, bolsillo: 250, cd: 18 } },
];
export interface Gasto { tipo: 'ninguno' | 'usos' | 'piezas' | 'dosis'; n?: number; texto?: string }

export type TipoItem = 'yelmo' | 'amuleto' | 'armadura' | 'capa' | 'arma' | 'escudo' | 'brazalete' | 'guantes' | 'anillo' | 'cinturon' | 'botas' | 'municion' | 'contenedorMunicion' | 'consumible' | 'herramienta' | 'otro' | 'pocion' | 'monedas' | 'util' | 'ropa' | 'mochila' | 'contenedor' | 'recipiente' | 'extra' | 'joya';
/** Categorías que se pueden elegir al crear un objeto, en este orden. */
export const CATEGORIAS_ITEM: { id: TipoItem; nombre: string; ru: string }[] = [
  { id: 'yelmo', nombre: 'Yelmo', ru: 'Шлем' }, { id: 'amuleto', nombre: 'Amuleto', ru: 'Амулет' }, { id: 'armadura', nombre: 'Armadura', ru: 'Доспех' },
  { id: 'capa', nombre: 'Capa', ru: 'Плащ' }, { id: 'arma', nombre: 'Arma', ru: 'Оружие' }, { id: 'escudo', nombre: 'Escudo', ru: 'Щит' },
  { id: 'brazalete', nombre: 'Brazalete', ru: 'Браслет' }, { id: 'guantes', nombre: 'Guantes', ru: 'Перчатки' }, { id: 'anillo', nombre: 'Anillo', ru: 'Кольцо' },
  { id: 'cinturon', nombre: 'Cinturón', ru: 'Пояс' }, { id: 'botas', nombre: 'Botas', ru: 'Сапоги' },
  { id: 'municion', nombre: 'Munición', ru: 'Боеприпасы' }, { id: 'contenedorMunicion', nombre: 'Contenedor de munición', ru: 'Контейнер для боеприпасов' },
  { id: 'consumible', nombre: 'Consumible', ru: 'Расходник' },
  { id: 'herramienta', nombre: 'Herramienta', ru: 'Инструмент' }, { id: 'util', nombre: 'Útil', ru: 'Снаряжение' },
  { id: 'ropa', nombre: 'Ropa', ru: 'Одежда' }, { id: 'mochila', nombre: 'Mochila', ru: 'Рюкзак' },
  { id: 'contenedor', nombre: 'Contenedor', ru: 'Контейнер' }, { id: 'recipiente', nombre: 'Recipiente', ru: 'Сосуд' },
  { id: 'joya', nombre: 'Riqueza', ru: 'Ценность' }, { id: 'extra', nombre: 'Extra de objeto', ru: 'Дополнение' },
  { id: 'otro', nombre: 'Otro', ru: 'Другое' },
];
/** Una mejora de un objeto. `donde`: 'CA', 'ataque', 'dano', 'ataqueConjuro', 'cdConjuro', 'iniciativa', 'velocidad', atributo ('FUE'…), 'salv:FUE' / 'salv:todas', 'hab:sigilo'. */
/** `dado` (p. ej. «1d4»): en vez de un número fijo, se tira y se suma (entonces `valor` no cuenta). */
export interface BonoItem { donde: string; valor: number; dado?: string; /** PG/maná máximos: % del máximo base (con signo), además de `valor`. */ porc?: number; /** Antiguo: `valor` era un % (ahora `porc`). */ pct?: boolean; /** «Nota»: texto libre (resistencia al fuego…). */ texto?: string; /** Solo daño: tipo de daño (sin él, el del arma o el conjuro). */ tipo?: string; /** Bonus de conjuros: solo para los de ese tipo, escuela o clase. */ filtro?: { tipos?: string[]; escuelas?: string[]; clases?: string[] }; /** «Concede un conjuro»: el conjuro (del manual o propio) y sus usos. */ conjuro?: ConjuroDeObjeto }
/** Conjuro que da un objeto: sale en «Otros conjuros» mientras tengas el objeto y solo se puede lanzar con él equipado. */
export interface ConjuroDeObjeto { nombre: string; nivel: number; /** Conjuro propio: su texto. */ descripcion?: string; base?: string; cargas?: { max: number; recarga: RecargaCargas } }

export type RanuraEquipo = 'yelmo' | 'amuleto' | 'armadura' | 'capa' | 'brazalete' | 'guantes' | 'anillo1' | 'anillo2' | 'cinto' | 'monedero' | 'monedero2' | 'ropa' | 'mochila' | 'botas' | 'carcaj' | 'manoHabil' | 'manoTorpe';
export const RANURAS_EQUIPO: { id: RanuraEquipo; nombre: string; icono: string }[] = [
  { id: 'yelmo', nombre: 'Yelmo', icono: '⛑️' },
  { id: 'amuleto', nombre: 'Amuleto', icono: '📿' },
  { id: 'armadura', nombre: 'Armadura', icono: '🛡️' },
  { id: 'capa', nombre: 'Capa', icono: '🧥' },
  { id: 'ropa', nombre: 'Ropa', icono: '👕' },
  { id: 'brazalete', nombre: 'Brazalete', icono: '⭕' },
  { id: 'guantes', nombre: 'Guantes', icono: '🧤' },
  { id: 'anillo1', nombre: 'Anillo', icono: '💍' },
  { id: 'anillo2', nombre: 'Anillo', icono: '💍' },
  { id: 'cinto', nombre: 'Cinturón', icono: '🎗️' },
  { id: 'monedero', nombre: 'Monedero', icono: '👛' },
  { id: 'monedero2', nombre: 'Monedero (2.ª bolsa)', icono: '👛' },
  { id: 'mochila', nombre: 'Mochila', icono: '🎒' },
  { id: 'botas', nombre: 'Botas', icono: '🥾' },
  { id: 'carcaj', nombre: 'Contenedor de munición', icono: '🏹' },
  { id: 'manoHabil', nombre: 'Mano hábil', icono: '🗡️' },
  { id: 'manoTorpe', nombre: 'Mano torpe', icono: '🔰' },
];

export type TamanoCinturon = 'pequeño' | 'mediano' | 'grande';
/** Qué categoría de objeto va en cada hueco del equipo (las manos aceptan cualquiera). */
export const TIPO_RANURA: Partial<Record<RanuraEquipo, TipoItem>> = {
  yelmo: 'yelmo', amuleto: 'amuleto', armadura: 'armadura', capa: 'capa', brazalete: 'brazalete', guantes: 'guantes',
  anillo1: 'anillo', anillo2: 'anillo', cinto: 'cinturon', mochila: 'mochila', ropa: 'ropa', monedero: 'contenedor', monedero2: 'contenedor', botas: 'botas', carcaj: 'contenedorMunicion',
};
export const cabeEnRanura = (r: RanuraEquipo, t: TipoItem) => !TIPO_RANURA[r] || TIPO_RANURA[r] === t;

export interface EntradaTexto { nombre: string; texto: string; origen?: string; /** Dotes: de dónde sale, para enseñarlo («Nivel 4», «Trasfondo Soldado», «Añadida a mano»…). */ fuente?: string; /** Dotes: características elegidas para su +1 (Mejora de Característica: dos). */ mejora?: Atributo[] }

export interface NivelClase { clase: string; subclase: string; nivel: number }

export type RecargaCargas = 'corto' | 'largo' | 'manual' | 'turno' | 'asalto';
export interface ConjuroFijo {
  /** De dónde viene: 'raza', 'clase' (con `clase`), 'objeto' (con `objeto`) u 'otro'. */
  origen: 'raza' | 'clase' | 'objeto' | 'otro';
  clase?: string;
  /** Dónde se ve: 'clase:<Clase>', 'raza' u 'otros'. */
  ubicacion: string;
  /** Sin cargas = usos ilimitados (conjuro normal). */
  cargas?: { max: number; usadas: number; recarga: RecargaCargas };
  /** Objeto que lo concede: mientras esté equipado o mientras lo tengas. */
  objeto?: { id: string; nombre: string; modo: 'equipado' | 'poseido' };
  /** Lo pone solo la mejora «Concede un conjuro» del objeto (índice de la mejora). */
  bono?: number;
  /** En «Otros conjuros»: característica con la que se lanza (se agrupan por ella). */
  atributo?: Atributo;
}
export interface ConjuroPersonaje {
  nombre: string; nivel: number; preparado?: boolean; notas?: string;
  /** Conjuro adicional (de raza, dote, objeto…): no cuenta para el límite de la clase. */
  adicional?: boolean;
  /** Conjuro propio: copia editable del texto de un conjuro base. */
  base?: string;
  descripcion?: string;
  /** Lo puso la hoja sola por un rasgo de raza o una dote (id de la concesión en src/conjurosRasgos.ts). */
  origen?: string;
  /** Multiclase: clase por la que se aprendió (sin valor: la principal). */
  clase?: string;
  /** Conjuro adicional puesto a mano: de qué lista viene (nombre de clase o 'raza'), para agruparlo en «Otros conjuros». */
  lista?: string;
  /** Conjuro fijo añadido en «Otros conjuros»: de dónde viene, dónde se ve, sus usos y el objeto que lo da. */
  fijo?: ConjuroFijo;
}

/** Recurso añadido a mano. `recupera`: con qué descanso vuelve entero (corto, largo o ambos). */
export interface RecursoExtra { id: string; es: string; ru: string; max: number; recupera?: 'corto' | 'largo' | 'ambos'; notas?: string; /** Fichas antiguas. */ corto?: 'uno' | 'todos' }

/** Efecto temporal del máster: en una característica o, con `hab`, en una habilidad (entonces `atributo` es el de esa habilidad y no cuenta). */
export interface EfectoCar { id: string; atributo: Atributo; valor: number; nota: string; hab?: string }

export interface Habilidad { comp: boolean; pericia: boolean; bonus: number }

export interface Viaje {
  raciones: number; // 0-7
  odre: number; // 0-2
  pedernal: number; // usos 0-10
  antorchas: number; // 0-10
  cuerda: '' | 'cañamo' | 'seda' | 'araña';
  ropa: '' | 'templado' | 'frio' | 'calido';
  sacoDormir: boolean;
  manta: boolean;
  tienda: string; // '' o id de tienda
}

export interface Personaje {
  id: string;
  version: 1;
  creado: string;
  actualizado: string;
  // Hoja 1
  nombre: string;
  foto: string; // data URL comprimida
  tamano: string;
  edad: string;
  raza: string;
  /** Clase principal (la primera). Con multiclase, las demás van en `multiclase`. */
  clase: string;
  subclase: string;
  /** Nivel de PERSONAJE (suma de todas las clases). El de la clase principal = nivel − niveles de `multiclase`. */
  nivel: number;
  /** Otras clases (multiclase), cada una con su nivel y subclase. */
  multiclase?: NivelClase[];
  /** Solo en las «vistas» por clase (src/multiclase.ts): el nivel total del personaje. No se guarda. */
  nivelPersonaje?: number;
  /** PX acumulados hacia el siguiente nivel (al subir se resta lo gastado). */
  exp: number;
  trasfondoEstilo: string;
  /** Con el trasfondo «Personalizado»: las 2 habilidades elegidas (ids). */
  habTrasfondo?: string[];
  /** Asistente: inventario antes de meter el equipo inicial (para poder cambiar de opción mientras no se pase de paso). */
  equipoInicialAntes?: { equipo: Record<RanuraEquipo, Item | null>; mochila: Item[]; suelo?: Item[] };
  trasfondo: string;
  personalidad: string;
  // Hoja 2
  /** Texto antiguo de competencias (ya no se edita; se muestra si no era el de «Rellenar desde la clase»). */
  competencias: string;
  /** Competencias añadidas a mano (las automáticas salen de src/competencias.ts). */
  compPropias?: { id: string; tipo: 'armas' | 'armaduras' | 'herramientas' | 'otras'; nombre: string }[];
  /** Claves de competencias automáticas que el jugador quitó o cambió. */
  compOcultas?: string[];
  /** Lo elegido en las elecciones de raza, clase y dotes (src/elecciones.ts): id → valores. */
  elecciones?: Record<string, string[]>;
  /** Rejilla 15×15: x 0 (legal) → 14 (caótico), y 0 (bueno) → 14 (maligno). orden/moral se deducen de la casilla. */
  alineamiento: { orden: '' | 'legal' | 'neutral' | 'caotico'; moral: '' | 'bueno' | 'neutral' | 'maligno'; x?: number; y?: number };
  idiomas: Record<string, string>; // clave: 'trasfondo-0', 'INT5', 'INT10', 'INT14', 'INT17', 'INT19'
  oficios: Record<string, string>; // 'trasfondo', 'SAB5', 'SAB12', 'SAB18'
  profesiones: Record<string, string>; // 'trasfondo', 'INT5', 'INT12', 'INT18'
  // Hoja 3
  pg: { max: number; actual: number; temp: number };
  pm: { max: number; actual: number };
  /** Puntos de inspiración heroica (0-4). */
  inspiracion: number;
  dgUsados: number;
  /** Multiclase: dados de golpe gastados por tipo de dado ('d8': 2…). El total sigue en dgUsados; si no cuadra, se recuperan primero los grandes. */
  dgPor?: Record<string, number>;
  /** Subidas de nivel cuyo dado de golpe aún no se ha tirado (al tirar se suma a los PG máximos). */
  subidasPendientes: number;
  /** PG ganados en la tirada de cada nivel (nivel → PG), para quitarlos al bajar de nivel. */
  pgSubidas?: Record<number, number>;
  /** PG máximos por defecto a nivel 1 (dado + CON + 1 + dotes) la última vez que se pusieron solos; si el máximo sigue igual, se recalcula al cambiar CON o dotes. */
  pgDefNivel1?: number;
  /** Las subidas pendientes ya no están sumadas en `nivel` (se suben de una en una). */
  nivelV2?: boolean;
  nivelV3?: boolean;
  caracteristicas: Record<Atributo, number>;
  bonusIniciativa: number;
  velocidad: { andando: number; corriendo: number; trepando: string; nadando: string; volando: string };
  /** Antiguo campo de CA a mano (ya no se usa: la CA se calcula). */
  ca: string;
  /** Ajuste a la CA calculada (anillos, Defensa sin armadura, magia…). */
  bonusCA: number;
  caV2?: boolean;
  /** PG de nivel 1 ya con el +1 de la mesa. */
  pgV2?: boolean;
  /** PG máximos extra ya sumados por dotes/rasgos (Duro, Don de la fortaleza…), para sumar solo la diferencia. */
  pgExtra?: number;
  /** Asistente de creación: paso en el que va (sin valor = hoja completa). */
  asistente?: number;
  /** Subida de nivel en curso: niveles de cada clase antes de subir, pasos a recorrer y en cuál va. */
  subida?: { antes: Record<string, number>; pasos?: string[]; i: number; /** Clases cuya clase o subclase se ha cambiado: se enseñan todos sus rasgos y se vuelve a elegir. */ cambio?: string[] };
  /** Bonificador de raza a características: [la de +2, la de +1]. */
  bonoRaza?: Atributo[];
  /** Cómo se generaron las características en la creación (PDF, paso 3). */
  metodoCar?: 'estandar' | 'aleatorio' | 'puntos';
  /** Tiradas de 4d6 de la generación aleatoria (una sola vez). */
  tiradasCar?: number[][];
  bonusPercepcionPasiva: number;
  recursos: string;
  /** Usos gastados de cada recurso de clase (claves de src/recursos.ts); el descanso largo lo vacía. */
  recursosUsados: Record<string, number>;
  /** Descansos cortos hechos desde el último descanso largo. */
  descansosCortos: number;
  /** Cambios temporales de características que pone el máster (veneno, maldición…), con su nota de cómo se quitan. */
  efectosCar?: EfectoCar[];
  /** Bonus puestos a mano en una característica o en la CA (anillo, bendición…), con de dónde salen. */
  /** donde: característica, 'CA', `hab:<id>` (habilidad) o `salv:<Atributo>` (salvación). */
  bonosExtra?: { id: string; donde: string; valor: number; origen: string; /** Dado temporal en vez de número (p. ej. «1d4» o «-1d4»), solo en ataque/daño de armas. */ dado?: string; /** Tipo de daño de este bonus (si no, el del arma o el conjuro). */ tipoDano?: string; /** Se quita solo después de la siguiente tirada que lo usa. */ unUso?: boolean; /** Bonus de conjuros: solo para los de ese tipo de daño, escuela o clase. */ filtro?: { tipos?: string[]; escuelas?: string[]; clases?: string[] } }[];
  /** Potenciadores de combate encendidos (Furia, Ataque furtivo…), ids de potenciadores.ts. */
  potenciadores?: string[];
  /** Característica elegida para el ataque y el daño de cada arma (id del objeto o «nat:…»). Sin valor: automática. */
  atrArmas?: Record<string, { ataque?: Atributo; dano?: Atributo }>;
  /** Recursos con usos que el jugador añade a mano (del catálogo o personalizados). */
  recursosExtra?: RecursoExtra[];
  // Hoja 4
  ataquesTurno: { habil: number; torpe: number };
  ataques: { nombre: string; ataque: string; dano: string }[];
  conjuroCaracteristica: '' | Atributo;
  /** Característica cambiada a mano por grupo de conjuros (id de src/gruposConjuros.ts), salvo la clase principal. */
  caracteristicaGrupos?: Record<string, Atributo>;
  /** Textos editados de los conjuros mejorados («Bola de fuego +», «++»…): nombre en minúsculas → texto por nivel de «+». */
  mejorasConjuro?: Record<string, string[]>;
  /** Conjuros mejorados con empate de ataque/CD: grupo elegido para mostrarlos (nombre en minúsculas → id de grupo). */
  ubicacionMejorados?: Record<string, string>;
  conjurosTurno: { estandar: string; adicional: string };
  salvaciones: Record<Atributo, { comp: boolean; bonus: number }>;
  muerte: { exitos: number; fallos: number };
  habilidades: Record<string, Habilidad>;
  /** Orden en que se marcaron competencias y pericias (las últimas, si pasan del límite, salen en rojo). */
  ordenHabilidades?: { comp: string[]; pericia: string[] };
  // Rasgos y dotes
  rasgosRaza: string[];
  /** Conjuros elegidos para los rasgos/dotes que dan a escoger (id de concesión → nombres). */
  eleccionesConjuros: Record<string, string[]>; // nombres de rasgos elegidos (únicos o genéricos)
  rasgos: EntradaTexto[]; // rasgos manuales extra
  dotes: EntradaTexto[];
  conjuros: ConjuroPersonaje[];
  /** Conjuros fijos de raza/dote/subclase quitados a mano en modo editar («origen|nombre»): no se vuelven a poner solos. */
  conjurosQuitados?: string[];
  /** Lo oculto: no existe a todos los efectos, pero se puede volver a mostrar (los guardados se sacan de su lista). */
  ocultos?: { dotes?: EntradaTexto[]; rasgos?: EntradaTexto[]; rasgosRaza?: string[]; conjuros?: ConjuroPersonaje[]; derivados?: string[];
    /** Lo que dependía de cada cosa oculta (lo elegido gracias a ella y sus dotes), por su clave: vuelve al mostrarla. */
    dependientes?: Record<string, { elecciones: Record<string, string[]>; dotes: EntradaTexto[] }> };
  /** Rasgos fijos de raza o de clase quitados en modo editar (claves de src/ocultos.ts). */
  eliminados?: string[];
  /** Resistencias, inmunidades… añadidas a mano (las de los rasgos salen solas: src/defensas.ts). */
  defensas?: import('./defensas').DefensaManual[];
  // Equipo e inventario
  equipo: Record<RanuraEquipo, Item | null>;
  mochila: Item[];
  /** Objetos tirados al suelo cuando el personaje no está en ninguna partida (en partida, el suelo es compartido). */
  suelo?: Item[];
  /** `tamano` es de versiones antiguas: ahora el tamaño lo da el cinturón equipado (equipo.cinto). */
  cinturon: { tamano?: TamanoCinturon; items: Item[] };
  /** Combate: desde qué contenedor de munición dispara cada arma (id del arma → id del contenedor). */
  contenedorArma?: Record<string, string>;
  /** Armas arrojadizas en modo «Arrojar» (en vez de atacar cuerpo a cuerpo). */
  arrojar?: string[];
  /** Armas versátiles que se usan a dos manos (interruptor ✋/🙌 en Combate). */
  versatilDos?: string[];
  viaje: Viaje;
  monedas: Record<Moneda, number>;
  monturas: Montura[];
  notas: string;
  // Partida
  /** Estados (condiciones) activos: claves de ESTADOS en src/estados.tsx. */
  estados: string[];
  /** Duración y daño personalizado de los estados activos (ver DetallesEstados en src/estados.tsx). */
  estadosDetalle: Record<string, DetalleEstado>;
  /** Nivel de agotamiento 0-6. */
  agotamiento: number;
  /** Última tirada de iniciativa (para el orden del combate); null si no hay combate. */
  iniciativaActual: number | null;
  /** En partida los datos de creación (raza, clase, características, PG máx…) quedan bloqueados; el lápiz de la lista los desbloquea. */
  bloqueado: boolean;
}

/** Montura del personaje: una mini ficha con vida, CA, velocidad, características, rasgos e inventario propio. */
export interface Montura {
  id: string;
  nombre: string;
  tipo: string; // p. ej. «Caballo de guerra» (de la base de monturas cuando la tengamos)
  foto: string;
  pg: { max: number; actual: number };
  ca: string;
  velocidad: { andando: number; volando: string; nadando: string; trepando: string };
  caracteristicas: Record<Atributo, number>;
  rasgos: EntradaTexto[];
  /** Lo que lleva puesto: barda (armadura), silla, bolsas laterales… */
  equipo: Item[];
  espaciosEquipo: number;
  /** Lo que va dentro de las bolsas laterales / alforjas. */
  carga: Item[];
  espaciosCarga: number;
  notas: string;
}
