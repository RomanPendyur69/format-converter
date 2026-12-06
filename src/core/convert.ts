import { getHandler } from '../formats';
import { ConversionError } from '../types/errors';
import type { ConvertResult, FormatId } from '../types/formats';
import { MAX_INPUT_BYTES } from './limits';

// Главная функция: текст в формате `from` -> текст в формате `to`.
// Не бросает исключений: любая проблема возвращается как { ok: false, error }.
export function convert(text: string, from: FormatId, to: FormatId): ConvertResult {
  const started = performance.now();
  try {
    const clean = text.replace(/^\uFEFF/, '');
    if (clean.trim() === '') {
      throw new ConversionError('Исходный файл пуст');
    }
    if (new TextEncoder().encode(clean).length > MAX_INPUT_BYTES) {
      throw new ConversionError(`Файл больше ${MAX_INPUT_BYTES / 1024 / 1024} МБ`);
    }

    const parsed = getHandler(from).parse(clean);
    const output = getHandler(to).serialize(parsed);
    return { ok: true, output, ms: Math.round(performance.now() - started) };
  } catch (error) {
    if (error instanceof ConversionError) return { ok: false, error };
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: new ConversionError(`Непредвиденная ошибка: ${message}`) };
  }
}
