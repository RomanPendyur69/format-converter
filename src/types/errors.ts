// Ошибка преобразования с указанием места в исходном файле.
export class ConversionError extends Error {
  line?: number;
  column?: number;

  constructor(message: string, line?: number, column?: number) {
    super(message);
    this.name = 'ConversionError';
    this.line = line;
    this.column = column;
  }

  // Сообщение вместе с местом ошибки, например: «Ошибка (строка 3, позиция 7)».
  describe(): string {
    if (this.line === undefined) return this.message;
    const place =
      this.column === undefined
        ? `строка ${this.line}`
        : `строка ${this.line}, позиция ${this.column}`;
    return `${this.message} (${place})`;
  }
}
