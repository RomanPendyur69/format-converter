import type { DataValue } from '../types/dataTree';

const NUMBER_RE = /^-?(0|[1-9]\d*)(\.\d+)?$/;

// В XML и CSV все значения текстовые. Здесь определяем числа и логические значения.
// Числа с ведущими нулями («007») и слишком длинные целые остаются строками.
export function inferValue(raw: string): DataValue {
  const text = raw.trim();
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (NUMBER_RE.test(text)) {
    const num = Number(text);
    if (text.includes('.') || Number.isSafeInteger(num)) return num;
  }
  return raw;
}
