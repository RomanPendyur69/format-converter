import type { ParsedData } from './dataTree';
import type { ConversionError } from './errors';

export type FormatId = 'json' | 'xml' | 'csv' | 'ekv' | 'mdl';

// Каждый формат умеет разобрать текст во внутреннюю модель и собрать текст из неё.
export interface FormatHandler {
  id: FormatId;
  label: string;
  extensions: string[];
  parse(text: string): ParsedData;
  serialize(data: ParsedData): string;
}

export type ConvertResult =
  | { ok: true; output: string; ms: number }
  | { ok: false; error: ConversionError };
