import { useId } from 'react';
import type { ChangeEvent } from 'react';

interface Props {
  fileName?: string;
  onFile: (file: File) => void;
}

export function FileInput({ fileName, onFile }: Props) {
  const id = useId();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onFile(file);
    event.target.value = ''; // чтобы можно было выбрать тот же файл ещё раз
  }

  return (
    <div className="file-input">
      <label htmlFor={id} className="button">
        Выбрать файл…
      </label>
      <input
        id={id}
        type="file"
        accept=".json,.xml,.csv,.ekv,.mdl,.txt"
        className="visually-hidden"
        onChange={handleChange}
      />
      <span className="file-input__name">{fileName ?? 'или вставьте текст ниже'}</span>
    </div>
  );
}
