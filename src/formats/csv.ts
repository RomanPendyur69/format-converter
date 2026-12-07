import Papa from 'papaparse';
import { isDataObject } from '../core/guards';
import { inferValue } from '../core/infer';
import { ensureTree, modelToRows } from '../model/modelToData';
import type { DataObject, DataValue } from '../types/dataTree';
import { ConversionError } from '../types/errors';
import type { FormatHandler } from '../types/formats';

const CSV_ERRORS: Record<string, string> = {
  TooFewFields: 'в строке меньше полей, чем в заголовке',
  TooManyFields: 'в строке больше полей, чем в заголовке',
  MissingQuotes: 'не закрыты кавычки',
  InvalidQuotes: 'неверное использование кавычек',
};

// Ищем строки таблицы: сам массив или первый массив внутри цепочки одиночных ключей.
function findRows(value: DataValue): DataValue[] {
  if (Array.isArray(value)) return value;
  if (isDataObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1) {
      const child = value[keys[0]];
      if (Array.isArray(child) || isDataObject(child)) return findRows(child);
    }
  }
  return [value];
}

// Разворачивает вложенность в плоские ключи: a.b, tags.0, tags.1
function flatten(value: DataValue, prefix: string, out: Record<string, DataValue>): void {
  if (Array.isArray(value)) {
    if (value.length === 0) out[prefix] = '';
    value.forEach((item, index) => flatten(item, `${prefix}.${index}`, out));
  } else if (isDataObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) out[prefix] = '';
    for (const key of keys) flatten(value[key], prefix ? `${prefix}.${key}` : key, out);
  } else {
    out[prefix] = value;
  }
}

function toRow(row: DataValue): Record<string, DataValue> {
  const out: Record<string, DataValue> = {};
  if (isDataObject(row) && Object.keys(row).length > 0) flatten(row, '', out);
  else flatten(row, 'value', out);
  return out;
}

function toCell(value: DataValue | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

export const csvFormat: FormatHandler = {
  id: 'csv',
  label: 'CSV',
  extensions: ['.csv'],

  parse(text) {
    const result = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    });

    const problem = result.errors.find((e) => String(e.code) !== 'UndetectableDelimiter');
    if (problem) {
      const code = String(problem.code);
      const reason = CSV_ERRORS[code] ?? problem.message;
      // Строка данных №0 находится на 2-й строке файла (после заголовка).
      const line = typeof problem.row === 'number' ? problem.row + 2 : undefined;
      throw new ConversionError(`Некорректный CSV: ${reason}`, line);
    }
    if (result.data.length === 0) {
      throw new ConversionError('В CSV нет строк с данными: есть только заголовок или файл пуст');
    }

    const rows = result.data.map((record) => {
      const item: DataObject = {};
      for (const key of Object.keys(record)) item[key] = inferValue(String(record[key]));
      return item;
    });
    return { kind: 'tree', value: rows };
  },

  serialize(data) {
    const source: DataValue[] =
      data.kind === 'model' ? modelToRows(data.value) : findRows(ensureTree(data));
    const rows = source.map(toRow);
    if (rows.length === 0) throw new ConversionError('Нет данных для записи в CSV');

    const headers: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          headers.push(key);
        }
      }
    }

    return Papa.unparse(
      { fields: headers, data: rows.map((row) => headers.map((h) => toCell(row[h]))) },
      { newline: '\n' },
    );
  },
};
