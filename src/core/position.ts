// Переводит смещение в тексте в номер строки и позиции (с 1).
export function offsetToLineColumn(
  text: string,
  offset: number,
): { line: number; column: number } {
  const lines = text.slice(0, offset).split('\n');
  const last = lines[lines.length - 1];
  return { line: lines.length, column: last.length + 1 };
}
