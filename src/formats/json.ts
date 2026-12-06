import { offsetToLineColumn } from '../core/position';
import { ensureTree } from '../model/modelToData';
import type { DataValue } from '../types/dataTree';
import { ConversionError } from '../types/errors';
import type { FormatHandler } from '../types/formats';

// Разные браузеры пишут место ошибки по-разному, поэтому поддерживаем оба вида сообщений.
function explainJsonError(text: string, error: unknown): ConversionError {
  const message = error instanceof Error ? error.message : String(error);
  let line: number | undefined;
  let column: number | undefined;

  const lineColumn = /line (\d+) column (\d+)/i.exec(message);
  const position = /position (\d+)/i.exec(message);
  if (lineColumn) {
    line = Number(lineColumn[1]);
    column = Number(lineColumn[2]);
  } else if (position) {
    ({ line, column } = offsetToLineColumn(text, Number(position[1])));
  }

  // Место ошибки выводится отдельно, поэтому убираем его из текста движка.
  const reason = message
    .replace(/\s*in JSON at position \d+( \(line \d+ column \d+\))?/i, '')
    .replace(/\s*at line \d+ column \d+ of the JSON data/i, '');
  return new ConversionError(`Некорректный JSON: ${reason}`, line, column);
}

export const jsonFormat: FormatHandler = {
  id: 'json',
  label: 'JSON',
  extensions: ['.json'],

  parse(text) {
    try {
      return { kind: 'tree', value: JSON.parse(text) as DataValue };
    } catch (error) {
      throw explainJsonError(text, error);
    }
  },

  serialize(data) {
    return JSON.stringify(ensureTree(data), null, 2);
  },
};
