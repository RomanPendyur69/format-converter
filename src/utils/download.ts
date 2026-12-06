import type { FormatId } from '../types/formats';

export const MIME_TYPES: Record<FormatId, string> = {
  json: 'application/json',
  xml: 'application/xml',
  csv: 'text/csv',
  ekv: 'text/plain',
  mdl: 'text/plain',
};

// Скачивает текст как файл. Для CSV добавляется BOM, чтобы Excel правильно показал кириллицу.
export function downloadText(text: string, format: FormatId, baseName: string): void {
  const content = format === 'csv' ? `\uFEFF${text}` : text;
  const blob = new Blob([content], { type: `${MIME_TYPES[format]};charset=utf-8` });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `${baseName}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
