import { useMemo, useState } from 'react';
import { convert } from '../core/convert';
import { detectFormat } from '../core/detect';
import { SUPPORTED_FORMATS } from '../formats';
import { ConversionError } from '../types/errors';
import type { ConvertResult, FormatId } from '../types/formats';
import { readTextFile } from '../utils/fileReader';

// Всё состояние экрана в одном месте: ввод, форматы, результат, ошибки.
export function useConverter() {
  const [input, setInputState] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [manualFrom, setManualFrom] = useState<FormatId>('json');
  const [to, setTo] = useState<FormatId>('xml');
  const [autoDetect, setAutoDetect] = useState(true);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);

  const detected = useMemo(() => detectFormat(input, fileName), [input, fileName]);
  const isAutoDetected =
    autoDetect && detected !== null && SUPPORTED_FORMATS.includes(detected);
  const from: FormatId = isAutoDetected && detected ? detected : manualFrom;

  function setInput(text: string) {
    setInputState(text);
    setFileName(undefined);
    setResult(null);
    setFileError(null);
  }

  async function loadFile(file: File) {
    setResult(null);
    setFileError(null);
    try {
      setInputState(await readTextFile(file));
      setFileName(file.name);
    } catch (error) {
      setFileError(
        error instanceof ConversionError ? error : new ConversionError('Не удалось загрузить файл'),
      );
    }
  }

  function run() {
    setFileError(null);
    setResult(convert(input, from, to));
  }

  // Результат становится новым входом, форматы меняются местами.
  function swap() {
    if (!result || !result.ok) return;
    setInputState(result.output);
    setFileName(undefined);
    setManualFrom(to);
    setTo(from);
    setResult(null);
  }

  function clear() {
    setInput('');
  }

  return {
    input,
    setInput,
    fileName,
    loadFile,
    from,
    setFrom: setManualFrom,
    to,
    setTo,
    autoDetect,
    setAutoDetect,
    isAutoDetected,
    result,
    fileError,
    run,
    swap,
    clear,
  };
}
