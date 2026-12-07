// Шаблон имени в ЕКВ: буквы, цифры, «_», «.», «-»; начинается с буквы или «_».
export const NAME_PATTERN = '[\\p{L}_][\\p{L}\\p{N}_.-]*';

// Приводит произвольный ключ к допустимому имени (пробелы и спецсимволы заменяются на «_»).
export function toIdentifier(raw: string): string {
  let name = raw.replace(/^@_/, '').replace(/^#text$/, 'text').trim();
  name = name.replace(/[^\p{L}\p{N}_.-]+/gu, '_');
  if (name === '') return '_';
  if (!/^[\p{L}_]/u.test(name)) name = `_${name}`;
  return name;
}

export function capitalize(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
