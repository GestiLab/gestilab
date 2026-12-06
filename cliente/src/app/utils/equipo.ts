// Ícono de la hoja de símbolos (index.html) para cada tipo de equipo.
// Se decide por el nombre, sin importar mayúsculas ni tildes, porque los tipos los crea el auxiliar
// y pueden llamarse "Multimetro digital" o "Fuente DC". Lo que no se reconoce usa el ícono genérico.
const ICONOS_POR_PALABRA: [string, string][] = [
  ['multi', 'e-multimetro'],
  ['osci', 'e-osciloscopio'],
  ['fuente', 'e-fuente'],
  ['protoboard', 'e-protoboard'],
  ['breadboard', 'e-protoboard'],
  ['camara', 'i-camara'],
  ['portatil', 'e-portatil'],
  ['laptop', 'e-portatil'],
];

export function iconoDeTipo(nombre: string | null | undefined): string {
  const limpio = (nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return ICONOS_POR_PALABRA.find(([palabra]) => limpio.includes(palabra))?.[1] ?? 'i-equipo';
}
