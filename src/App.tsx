import './App.css';
import { ErrorBox } from './components/ErrorBox';
import { FileInput } from './components/FileInput';
import { FormatSelect } from './components/FormatSelect';
import { ResultView } from './components/ResultView';
import { FORMAT_LABELS, SUPPORTED_FORMATS } from './formats';
import { useConverter } from './hooks/useConverter';

export default function App() {
  const c = useConverter();
  const baseName = c.fileName ? c.fileName.replace(/\.[^.]+$/, '') : 'result';
  const supported = SUPPORTED_FORMATS.map((id) => FORMAT_LABELS[id]).join(', ');

  return (
    <main className="app">
      <header className="app__header">
        <h1>Конвертер форматов</h1>
        <p>
          Поддерживаются: {supported}. Данные обрабатываются в браузере и никуда не отправляются.
        </p>
      </header>

      <div className="workspace">
        <section className="panel" aria-labelledby="input-title">
          <h2 id="input-title">Исходные данные</h2>
          <FileInput fileName={c.fileName} onFile={c.loadFile} />
          <textarea
            className="text-area"
            value={c.input}
            onChange={(event) => c.setInput(event.target.value)}
            placeholder="Вставьте текст или загрузите файл"
            aria-label="Исходный текст"
            spellCheck={false}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={c.autoDetect}
              onChange={(event) => c.setAutoDetect(event.target.checked)}
            />
            Определять формат автоматически
          </label>
          <FormatSelect
            label="Исходный формат"
            value={c.from}
            options={SUPPORTED_FORMATS}
            disabled={c.isAutoDetected}
            hint={c.isAutoDetected ? 'Определён автоматически' : undefined}
            onChange={c.setFrom}
          />
          <div className="actions">
            <button type="button" onClick={c.clear} disabled={c.input === ''}>
              Очистить
            </button>
          </div>
        </section>

        <section className="controls" aria-label="Управление преобразованием">
          <FormatSelect
            label="Целевой формат"
            value={c.to}
            options={SUPPORTED_FORMATS}
            onChange={c.setTo}
          />
          <button
            type="button"
            className="primary"
            onClick={c.run}
            disabled={c.input.trim() === ''}
          >
            Конвертировать
          </button>
          <button type="button" onClick={c.swap} disabled={!c.result || !c.result.ok}>
            ⇄ Поменять местами
          </button>
        </section>

        <section className="panel" aria-labelledby="output-title">
          <h2 id="output-title">Результат</h2>
          {c.fileError && <ErrorBox error={c.fileError} />}
          {c.result && !c.result.ok && <ErrorBox error={c.result.error} />}
          {c.result && c.result.ok && (
            <ResultView
              output={c.result.output}
              ms={c.result.ms}
              format={c.to}
              baseName={baseName}
            />
          )}
          {!c.result && !c.fileError && (
            <p className="placeholder">Здесь появится результат преобразования.</p>
          )}
        </section>
      </div>
    </main>
  );
}
