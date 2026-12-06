import type { FormatId } from '../types/formats';

const BY_EXTENSION: Record<string, FormatId> = {
  json: 'json',
  xml: 'xml',
  csv: 'csv',
  ekv: 'ekv',
  mdl: 'mdl',
};

// Определяет формат по расширению файла, а если его нет — по содержимому.
export function detectFormat(text: string, fileName?: string): FormatId | null {
  if (fileName) {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext && Object.hasOwn(BY_EXTENSION, ext)) return BY_EXTENSION[ext];
  }

  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (trimmed === '') return null;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (trimmed.startsWith('<')) return 'xml';
  if (/^\(object\s+Petal/i.test(trimmed)) return 'mdl';
  if (/^\s*(КЛАСС|СВЯЗЬ)\s/im.test(trimmed)) return 'ekv';

  const lines = trimmed.split(/\r?\n/);
  if (lines.length >= 2 && /[,;\t|]/.test(lines[0])) return 'csv';

  return null;
}
