import type { ConversionError } from '../types/errors';

interface Props {
  error: ConversionError;
}

export function ErrorBox({ error }: Props) {
  return (
    <div className="error-box" role="alert">
      <strong>Ошибка</strong>
      <p>{error.describe()}</p>
    </div>
  );
}
