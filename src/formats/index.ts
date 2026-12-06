import { ConversionError } from '../types/errors';
import type { FormatHandler, FormatId } from '../types/formats';
import { csvFormat } from './csv';
import { jsonFormat } from './json';
import { xmlFormat } from './xml';

// Реестр форматов. ЕКВ и MDL будут добавлены в следующих блоках.
const handlers: Partial<Record<FormatId, FormatHandler>> = {
  json: jsonFormat,
  xml: xmlFormat,
  csv: csvFormat,
};

export const FORMAT_LABELS: Record<FormatId, string> = {
  json: 'JSON',
  xml: 'XML',
  csv: 'CSV',
  ekv: 'ЕКВ',
  mdl: 'MDL',
};

// Форматы, которые сейчас можно выбрать в интерфейсе.
export const SUPPORTED_FORMATS = Object.keys(handlers) as FormatId[];

export function getHandler(id: FormatId): FormatHandler {
  const handler = handlers[id];
  if (!handler) {
    throw new ConversionError(`Формат ${FORMAT_LABELS[id]} пока не поддерживается`);
  }
  return handler;
}
