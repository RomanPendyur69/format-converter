import { describe, expect, it } from 'vitest';
import { convert } from '../src/core/convert';
import { detectFormat } from '../src/core/detect';
import type { FormatId } from '../src/types/formats';

// Возвращает результат или бросает ошибку с понятным текстом (чтобы тест показал причину).
function run(text: string, from: FormatId, to: FormatId): string {
  const result = convert(text, from, to);
  if (!result.ok) throw new Error(result.error.describe());
  return result.output;
}

const studentsJson = JSON.stringify([
  { name: 'Иван', age: 20, active: true },
  { name: 'Мария', age: 21, active: false },
]);

const studentsXml =
  '<students>' +
  '<student><name>Иван</name><age>20</age></student>' +
  '<student><name>Мария</name><age>21</age></student>' +
  '</students>';

describe('Преобразования между JSON, XML и CSV', () => {
  it('JSON -> CSV: заголовок и строки', () => {
    const lines = run(studentsJson, 'json', 'csv').split('\n');
    expect(lines[0]).toBe('name,age,active');
    expect(lines[1]).toBe('Иван,20,true');
    expect(lines[2]).toBe('Мария,21,false');
  });

  it('CSV -> JSON: числа и логические значения распознаются', () => {
    const output = run('name,age,active\nИван,20,true\nМария,21,false', 'csv', 'json');
    expect(JSON.parse(output)).toEqual(JSON.parse(studentsJson));
  });

  it('CSV с разделителем «;» определяется автоматически', () => {
    const output = run('name;age\nИван;20', 'csv', 'json');
    expect(JSON.parse(output)).toEqual([{ name: 'Иван', age: 20 }]);
  });

  it('JSON -> XML: массив оборачивается в root/item', () => {
    const output = run(studentsJson, 'json', 'xml');
    expect(output.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(output).toContain('<root>');
    expect(output).toContain('<item>');
    expect(output).toContain('<name>Иван</name>');
  });

  it('XML -> JSON: повторяющиеся теги превращаются в массив', () => {
    const output = run(studentsXml, 'xml', 'json');
    expect(JSON.parse(output)).toEqual({
      students: {
        student: [
          { name: 'Иван', age: 20 },
          { name: 'Мария', age: 21 },
        ],
      },
    });
  });

  it('XML -> JSON: атрибуты получают префикс @_', () => {
    const output = run('<a id="5"><b>x</b></a>', 'xml', 'json');
    expect(JSON.parse(output)).toEqual({ a: { '@_id': 5, b: 'x' } });
  });

  it('XML -> CSV: строки берутся из повторяющихся элементов', () => {
    const lines = run(studentsXml, 'xml', 'csv').split('\n');
    expect(lines[0]).toBe('name,age');
    expect(lines[1]).toBe('Иван,20');
  });

  it('JSON -> CSV: вложенные поля разворачиваются в a.b и tags.0', () => {
    const lines = run('[{"a":{"b":1},"tags":["x","y"]}]', 'json', 'csv').split('\n');
    expect(lines[0]).toBe('a.b,tags.0,tags.1');
    expect(lines[1]).toBe('1,x,y');
  });

  it('JSON -> XML -> JSON возвращает исходные данные', () => {
    const original = { library: { book: [{ title: 'A', year: 2001 }, { title: 'B', year: 2002 }] } };
    const xml = run(JSON.stringify(original), 'json', 'xml');
    const back = run(xml, 'xml', 'json');
    expect(JSON.parse(back)).toEqual(original);
  });

  it('BOM в начале файла игнорируется', () => {
    expect(JSON.parse(run('\uFEFF{"a":1}', 'json', 'json'))).toEqual({ a: 1 });
  });
});

describe('Ошибки не роняют программу', () => {
  it('битый JSON', () => {
    const result = convert('{"a": 1,,}', 'json', 'xml');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('Некорректный JSON');
  });

  it('незакрытый тег XML', () => {
    const result = convert('<a><b></a>', 'xml', 'json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('Некорректный XML');
  });

  it('лишнее поле в строке CSV', () => {
    const result = convert('a,b\n1,2,3', 'csv', 'json');
    expect(result.ok).toBe(false);
  });

  it('пустой файл', () => {
    const result = convert('   \n  ', 'json', 'xml');
    expect(result.ok).toBe(false);
  });

  it('файл больше 10 МБ', () => {
    const huge = '"' + 'a'.repeat(10 * 1024 * 1024 + 1) + '"';
    const result = convert(huge, 'json', 'xml');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('10');
  });

  it('ключ JSON, недопустимый как имя XML-тега', () => {
    const result = convert('{"first name": 1}', 'json', 'xml');
    expect(result.ok).toBe(false);
  });
});

describe('Автоопределение формата', () => {
  it('по расширению', () => {
    expect(detectFormat('', 'data.XML')).toBe('xml');
    expect(detectFormat('', 'model.ekv')).toBe('ekv');
  });

  it('по содержимому', () => {
    expect(detectFormat('{"a":1}')).toBe('json');
    expect(detectFormat('[1,2]')).toBe('json');
    expect(detectFormat('<a/>')).toBe('xml');
    expect(detectFormat('name,age\nИван,20')).toBe('csv');
    expect(detectFormat('КЛАСС Студент\n  АТРИБУТ имя : строка')).toBe('ekv');
    expect(detectFormat('(object Petal\n version 50)')).toBe('mdl');
    expect(detectFormat('просто текст')).toBe(null);
  });
});
