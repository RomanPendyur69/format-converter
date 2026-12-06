import { MAX_INPUT_BYTES } from '../core/limits';
import { ConversionError } from '../types/errors';

// Читает файл как текст в кодировке UTF-8. Файлы больше 10 МБ отклоняются.
export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new ConversionError(
      `Файл «${file.name}» больше ${MAX_INPUT_BYTES / 1024 / 1024} МБ и не будет загружен`,
    );
  }
  try {
    return await file.text();
  } catch {
    throw new ConversionError(`Не удалось прочитать файл «${file.name}»`);
  }
}
