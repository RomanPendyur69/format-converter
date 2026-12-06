import { useId } from 'react';
import type { ChangeEvent } from 'react';
import { FORMAT_LABELS } from '../formats';
import type { FormatId } from '../types/formats';

interface Props {
  label: string;
  value: FormatId;
  options: FormatId[];
  disabled?: boolean;
  hint?: string;
  onChange: (value: FormatId) => void;
}

export function FormatSelect({ label, value, options, disabled, hint, onChange }: Props) {
  const id = useId();

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          onChange(event.target.value as FormatId)
        }
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {FORMAT_LABELS[option]}
          </option>
        ))}
      </select>
      {hint && <small>{hint}</small>}
    </div>
  );
}
