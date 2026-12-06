import { useState } from 'react';
import type { FormatId } from '../types/formats';
import { downloadText } from '../utils/download';

interface Props {
  output: string;
  ms: number;
  format: FormatId;
  baseName: string;
}

export function ResultView({ output, ms, format, baseName }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <textarea className="text-area" readOnly value={output} aria-label="Результат преобразования" />
      <p className="status" aria-live="polite">
        Готово за {ms} мс · {output.length} символов
      </p>
      <div className="actions">
        <button type="button" onClick={copy}>
          {copied ? 'Скопировано' : 'Копировать'}
        </button>
        <button type="button" className="primary" onClick={() => downloadText(output, format, baseName)}>
          Скачать .{format}
        </button>
      </div>
    </>
  );
}
