import { describe, expect, it } from 'vitest';
import { convert } from '../src/core/convert';
import type { FormatId } from '../src/types/formats';

function run(text: string, from: FormatId, to: FormatId): string {
  const result = convert(text, from, to);
  if (!result.ok) throw new Error(result.error.describe());
  return result.output;
}

function failure(text: string, from: FormatId, to: FormatId) {
  const result = convert(text, from, to);
  if (result.ok) throw new Error('Ожидалась ошибка, но преобразование прошло');
  return result.error;
}

const ekv = `// Учебная модель
КЛАСС Человек
  АТРИБУТ имя : строка
КЛАСС Студент НАСЛЕДУЕТ Человек
  АТРИБУТ возраст : число
КЛАСС Группа
  АТРИБУТ название : строка
СВЯЗЬ Студент -> Группа : входит_в [многие-к-одному]
`;

const expectedModel = {
  classes: [
    { name: 'Человек', attributes: [{ name: 'имя', type: 'строка' }] },
    { name: 'Студент', parent: 'Человек', attributes: [{ name: 'возраст', type: 'число' }] },
    { name: 'Группа', attributes: [{ name: 'название', type: 'строка' }] },
  ],
  relations: [{ from: 'Студент', to: 'Группа', name: 'входит_в', kind: 'многие-к-одному' }],
};

// Нормализованный вид ЕКВ (без комментариев) для сравнения.
const normalized = run(ekv, 'ekv', 'ekv');

describe('ЕКВ', () => {
  it('ЕКВ -> JSON: классы, атрибуты, наследование и связи', () => {
    expect(JSON.parse(run(ekv, 'ekv', 'json'))).toEqual(expectedModel);
  });

  it('ключевые слова не зависят от регистра', () => {
    const output = run('класс A\n  атрибут x : число', 'ekv', 'json');
    expect(JSON.parse(output).classes[0].attributes[0].type).toBe('число');
  });

  it('связь без имени и вида', () => {
    const output = run('КЛАСС A\nКЛАСС B\nСВЯЗЬ A -> B', 'ekv', 'json');
    expect(JSON.parse(output).relations).toEqual([{ from: 'A', to: 'B', name: '' }]);
  });
});

describe('MDL', () => {
  it('ЕКВ -> MDL: классы, наследование и связь записаны в стиле Rose', () => {
    const mdl = run(ekv, 'ekv', 'mdl');
    expect(mdl.startsWith('(object Petal')).toBe(true);
    expect(mdl).toContain('(object Class "Студент"');
    expect(mdl).toContain('"Logical View::Человек"');
    expect(mdl).toContain('(object Association "входит_в"');
  });

  it('MDL -> JSON даёт ту же модель, что и ЕКВ -> JSON', () => {
    const mdl = run(ekv, 'ekv', 'mdl');
    expect(JSON.parse(run(mdl, 'mdl', 'json'))).toEqual(expectedModel);
  });

  it('ЕКВ -> MDL -> ЕКВ без потерь', () => {
    const mdl = run(ekv, 'ekv', 'mdl');
    expect(run(mdl, 'mdl', 'ekv')).toBe(normalized);
  });
});

describe('Круговые преобразования модели', () => {
  it('ЕКВ -> JSON -> ЕКВ', () => {
    expect(run(run(ekv, 'ekv', 'json'), 'json', 'ekv')).toBe(normalized);
  });

  it('ЕКВ -> XML -> ЕКВ', () => {
    expect(run(run(ekv, 'ekv', 'xml'), 'xml', 'ekv')).toBe(normalized);
  });

  it('ЕКВ -> CSV -> ЕКВ', () => {
    const csv = run(ekv, 'ekv', 'csv');
    expect(csv.split('\n')[0]).toBe('вид,класс,имя,тип,родитель_или_цель,вид_связи');
    expect(run(csv, 'csv', 'ekv')).toBe(normalized);
  });
});

describe('Данные -> модель классов', () => {
  it('JSON -> ЕКВ: вложенные объекты и массивы становятся классами и связями', () => {
    const json = '[{"name":"Иван","age":20,"address":{"city":"Якутск"},"phones":[{"number":"1"}]}]';
    const out = run(json, 'json', 'ekv');
    expect(out).toContain('КЛАСС Item');
    expect(out).toContain('АТРИБУТ name : строка');
    expect(out).toContain('АТРИБУТ age : число');
    expect(out).toContain('КЛАСС Address');
    expect(out).toContain('СВЯЗЬ Item -> Address : address [один-к-одному]');
    expect(out).toContain('СВЯЗЬ Item -> Phones : phones [один-ко-многим]');
  });

  it('XML -> ЕКВ: имя класса берётся из тега', () => {
    const xml = '<students><student><name>Иван</name><age>20</age></student></students>';
    const out = run(xml, 'xml', 'ekv');
    expect(out).toContain('КЛАСС Student');
    expect(out).toContain('АТРИБУТ age : число');
  });

  it('CSV -> MDL', () => {
    const out = run('name,age\nИван,20', 'csv', 'mdl');
    expect(out).toContain('(object Class "Item"');
    expect(out).toContain('(object ClassAttribute "age"');
  });

  it('ключи с пробелами приводятся к допустимым именам', () => {
    const out = run('[{"first name":"Иван"}]', 'json', 'ekv');
    expect(out).toContain('АТРИБУТ first_name : строка');
  });

  it('простое значение нельзя превратить в модель', () => {
    expect(failure('42', 'json', 'ekv').message).toContain('модель');
  });
});

describe('Ошибки ЕКВ и MDL', () => {
  it('ЕКВ: неизвестная конструкция с номером строки', () => {
    const error = failure('КЛАСС A\nФУНКЦИЯ f', 'ekv', 'json');
    expect(error.message).toContain('неизвестная конструкция');
    expect(error.line).toBe(2);
  });

  it('ЕКВ: АТРИБУТ до объявления класса', () => {
    const error = failure('АТРИБУТ x : число', 'ekv', 'json');
    expect(error.line).toBe(1);
  });

  it('ЕКВ: родитель не объявлен', () => {
    const error = failure('КЛАСС A НАСЛЕДУЕТ B', 'ekv', 'json');
    expect(error.message).toContain('«B»');
  });

  it('ЕКВ: связь с необъявленным классом', () => {
    const error = failure('КЛАСС A\nСВЯЗЬ A -> Z', 'ekv', 'json');
    expect(error.message).toContain('«Z»');
    expect(error.line).toBe(2);
  });

  it('ЕКВ: циклическое наследование', () => {
    const error = failure('КЛАСС A НАСЛЕДУЕТ B\nКЛАСС B НАСЛЕДУЕТ A', 'ekv', 'json');
    expect(error.message).toContain('циклическое');
  });

  it('ЕКВ: повторное объявление класса', () => {
    expect(failure('КЛАСС A\nКЛАСС A', 'ekv', 'json').line).toBe(2);
  });

  it('MDL: не закрыта скобка', () => {
    const error = failure('(object Petal\n  version 50', 'mdl', 'json');
    expect(error.message).toContain('не закрыта скобка');
  });

  it('MDL: лишняя закрывающая скобка', () => {
    const error = failure('(object Petal version 50))', 'mdl', 'json');
    expect(error.message).toContain('закрывающая скобка');
  });

  it('MDL: файл не начинается с Petal', () => {
    const error = failure('(object Class "A")', 'mdl', 'json');
    expect(error.message).toContain('Petal');
  });

  it('MDL: нет ни одного класса', () => {
    const error = failure('(object Petal version 50)', 'mdl', 'json');
    expect(error.message).toContain('не найдено ни одного класса');
  });
});
