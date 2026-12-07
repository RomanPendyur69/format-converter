import { toModel } from '../model/toModel';
import type { ClassDef, Relation } from '../types/classModel';
import { ConversionError } from '../types/errors';
import type { FormatHandler } from '../types/formats';

// Упрощённый формат MDL в стиле Rational Rose (Petal): вложенные формы в скобках.
//   (object Тип "Имя" ключ значение ...)      — объект с атрибутами
//   (list имя_списка элемент ...)             — список
// Из файла извлекаются классы (Class), их атрибуты (ClassAttribute),
// наследование (Inheritance_Relationship) и связи (Association с двумя Role).

const CATEGORY = 'Logical View';

// ---------- структура разобранного файла ----------

interface MdlAtom {
  kind: 'atom';
  value: string;
}
interface MdlObject {
  kind: 'object';
  type: string;
  name?: string;
  attrs: [string, MdlValue][];
  line: number;
  column: number;
}
interface MdlList {
  kind: 'list';
  head: string;
  name?: string;
  items: MdlValue[];
}
type MdlValue = string | MdlAtom | MdlObject | MdlList;

// ---------- 1. Разбиение на лексемы ----------

interface Token {
  kind: 'open' | 'close' | 'string' | 'atom';
  value: string;
  line: number;
  column: number;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let column = 1;

  const advance = () => {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
    i++;
  };

  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      advance();
    } else if (ch === '-' && text[i + 1] === '-') {
      while (i < text.length && text[i] !== '\n') advance(); // комментарий до конца строки
    } else if (ch === '(' || ch === ')') {
      tokens.push({ kind: ch === '(' ? 'open' : 'close', value: ch, line, column });
      advance();
    } else if (ch === '"') {
      const start = { line, column };
      let value = '';
      advance();
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\' && (text[i + 1] === '"' || text[i + 1] === '\\')) {
          advance();
        }
        value += text[i];
        advance();
      }
      if (i >= text.length) {
        throw new ConversionError('Некорректный MDL: не закрыта строка (нет закрывающей «"»)', start.line, start.column);
      }
      advance(); // закрывающая кавычка
      tokens.push({ kind: 'string', value, ...start });
    } else {
      const start = { line, column };
      let value = '';
      while (i < text.length && !/[\s()"]/.test(text[i])) {
        value += text[i];
        advance();
      }
      tokens.push({ kind: 'atom', value, ...start });
    }
  }
  return tokens;
}

// ---------- 2. Разбор скобочной структуры ----------

function parseTokens(tokens: Token[]): MdlValue[] {
  let pos = 0;

  function fail(message: string, token?: Token): never {
    throw new ConversionError(`Некорректный MDL: ${message}`, token?.line, token?.column);
  }

  function parseValue(): MdlValue {
    const token = tokens[pos];
    if (!token) return fail('неожиданный конец файла', tokens[tokens.length - 1]);
    switch (token.kind) {
      case 'string':
        pos++;
        return token.value;
      case 'atom':
        pos++;
        return { kind: 'atom', value: token.value };
      case 'close':
        return fail('лишняя закрывающая скобка «)»', token);
      case 'open':
        return parseForm();
    }
  }

  function parseForm(): MdlObject | MdlList {
    const open = tokens[pos];
    pos++;
    const head = tokens[pos];
    if (!head || head.kind !== 'atom') {
      return fail('после «(» ожидалось слово object или list', head ?? open);
    }
    pos++;

    if (head.value === 'object') {
      const typeToken = tokens[pos];
      if (!typeToken || typeToken.kind !== 'atom') return fail('у object не указан тип', typeToken ?? head);
      pos++;
      const object: MdlObject = {
        kind: 'object',
        type: typeToken.value,
        attrs: [],
        line: head.line,
        column: head.column,
      };
      const nameToken = tokens[pos];
      if (nameToken && nameToken.kind === 'string') {
        object.name = nameToken.value;
        pos++;
      }
      for (;;) {
        const token = tokens[pos];
        if (!token) return fail(`не закрыта скобка «(» объекта ${object.type}`, open);
        if (token.kind === 'close') {
          pos++;
          return object;
        }
        if (token.kind !== 'atom') return fail('ожидалось имя атрибута', token);
        pos++;
        object.attrs.push([token.value, parseValue()]);
      }
    }

    // (list имя ...) или любая другая форма, например (value Text "...")
    const list: MdlList = { kind: 'list', head: head.value, items: [] };
    if (head.value === 'list') {
      const nameToken = tokens[pos];
      if (nameToken && nameToken.kind === 'atom') {
        list.name = nameToken.value;
        pos++;
      }
    }
    for (;;) {
      const token = tokens[pos];
      if (!token) return fail(`не закрыта скобка «(» списка ${head.value}`, open);
      if (token.kind === 'close') {
        pos++;
        return list;
      }
      list.items.push(parseValue());
    }
  }

  const forms: MdlValue[] = [];
  while (pos < tokens.length) {
    const token = tokens[pos];
    if (token.kind === 'close') fail('лишняя закрывающая скобка «)»', token);
    if (token.kind !== 'open') fail('ожидалась «(»', token);
    forms.push(parseForm());
  }
  return forms;
}

// ---------- 3. Извлечение модели классов ----------

function isObject(value: MdlValue | undefined): value is MdlObject {
  return typeof value === 'object' && value.kind === 'object';
}

function textOf(value: MdlValue | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value.kind === 'atom') return value.value;
  return undefined;
}

function attr(object: MdlObject, key: string): MdlValue | undefined {
  return object.attrs.find(([name]) => name === key)?.[1];
}

function itemsOf(value: MdlValue | undefined): MdlObject[] {
  if (value === undefined || typeof value === 'string' || value.kind !== 'list') return [];
  return value.items.filter(isObject);
}

function shortName(reference: string): string {
  const index = reference.lastIndexOf('::');
  return index >= 0 ? reference.slice(index + 2) : reference;
}

function walk(value: MdlValue, visit: (object: MdlObject) => void): void {
  if (typeof value === 'string') return;
  if (value.kind === 'object') {
    visit(value);
    for (const [, child] of value.attrs) walk(child, visit);
  } else if (value.kind === 'list') {
    for (const item of value.items) walk(item, visit);
  }
}

function extractModel(forms: MdlValue[]) {
  const first = forms[0];
  if (!isObject(first) || first.type !== 'Petal') {
    throw new ConversionError(
      'Некорректный MDL: файл должен начинаться с «(object Petal», как в Rational Rose',
      1,
      1,
    );
  }

  const classes: ClassDef[] = [];
  const associations: MdlObject[] = [];
  const lines = new Map<string, number>();

  for (const form of forms) {
    walk(form, (object) => {
      if (object.type === 'Class') {
        if (object.name === undefined) {
          throw new ConversionError('Некорректный MDL: у класса нет имени', object.line, object.column);
        }
        if (lines.has(object.name)) {
          throw new ConversionError(
            `Некорректный MDL: класс «${object.name}» объявлен дважды`,
            object.line,
            object.column,
          );
        }
        lines.set(object.name, object.line);

        const def: ClassDef = { name: object.name, attributes: [] };
        for (const item of itemsOf(attr(object, 'class_attributes'))) {
          if (item.type === 'ClassAttribute' && item.name !== undefined) {
            def.attributes.push({ name: item.name, type: textOf(attr(item, 'type')) || 'строка' });
          }
        }
        const inheritance = itemsOf(attr(object, 'superclasses')).find(
          (item) => item.type === 'Inheritance_Relationship',
        );
        const supplier = inheritance ? textOf(attr(inheritance, 'supplier')) : undefined;
        if (supplier) def.parent = shortName(supplier);
        classes.push(def);
      } else if (object.type === 'Association') {
        associations.push(object);
      }
    });
  }

  if (classes.length === 0) {
    throw new ConversionError('Некорректный MDL: в файле не найдено ни одного класса (object Class)');
  }

  const names = new Set(classes.map((c) => c.name));
  for (const def of classes) {
    if (def.parent && !names.has(def.parent)) {
      throw new ConversionError(
        `Некорректный MDL: родительский класс «${def.parent}» не найден`,
        lines.get(def.name),
      );
    }
  }

  const relations: Relation[] = associations.map((association) => {
    const roles = itemsOf(attr(association, 'roles')).filter((role) => role.type === 'Role');
    if (roles.length !== 2) {
      throw new ConversionError(
        'Некорректный MDL: у связи (Association) должно быть ровно две роли (Role)',
        association.line,
        association.column,
      );
    }
    const [fromRole, toRole] = roles;
    const from = shortName(textOf(attr(fromRole, 'supplier')) ?? '');
    const to = shortName(textOf(attr(toRole, 'supplier')) ?? '');
    for (const end of [from, to]) {
      if (!names.has(end)) {
        throw new ConversionError(
          `Некорректный MDL: связь ссылается на неизвестный класс «${end}»`,
          association.line,
          association.column,
        );
      }
    }
    const name = association.name ?? '';
    const relation: Relation = { from, to, name: name.startsWith('$UNNAMED$') ? '' : name };
    const kind = textOf(attr(association, 'kind'));
    if (kind) relation.kind = kind;
    return relation;
  });

  return { classes, relations };
}

// ---------- 4. Запись модели в текст ----------

const atom = (value: string): MdlAtom => ({ kind: 'atom', value });
const object = (type: string, name: string | undefined, attrs: [string, MdlValue][]): MdlObject => ({
  kind: 'object',
  type,
  name,
  attrs,
  line: 0,
  column: 0,
});
const list = (name: string, items: MdlValue[]): MdlList => ({ kind: 'list', head: 'list', name, items });

function quote(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function print(value: MdlValue, level: number): string {
  if (typeof value === 'string') return quote(value);
  if (value.kind === 'atom') return value.value;

  const pad = '    '.repeat(level + 1);
  if (value.kind === 'object') {
    let out = `(object ${value.type}${value.name === undefined ? '' : ` ${quote(value.name)}`}`;
    for (const [key, child] of value.attrs) out += `\n${pad}${key}  ${print(child, level + 1)}`;
    return `${out})`;
  }
  let out = `(${value.head}${value.name === undefined ? '' : ` ${value.name}`}`;
  for (const item of value.items) out += `\n${pad}${print(item, level + 1)}`;
  return `${out})`;
}

export const mdlFormat: FormatHandler = {
  id: 'mdl',
  label: 'MDL',
  extensions: ['.mdl'],

  parse(text) {
    const forms = parseTokens(tokenize(text));
    if (forms.length === 0) throw new ConversionError('Некорректный MDL: файл не содержит данных');
    return { kind: 'model', value: extractModel(forms) };
  },

  serialize(data) {
    const model = toModel(data);

    const classObjects = model.classes.map((c) => {
      const attrs: [string, MdlValue][] = [['exportControl', 'Public']];
      if (c.parent) {
        attrs.push([
          'superclasses',
          list('inheritance_relationship_list', [
            object('Inheritance_Relationship', undefined, [['supplier', `${CATEGORY}::${c.parent}`]]),
          ]),
        ]);
      }
      if (c.attributes.length > 0) {
        attrs.push([
          'class_attributes',
          list(
            'class_attribute_list',
            c.attributes.map((a) =>
              object('ClassAttribute', a.name, [
                ['type', a.type],
                ['exportControl', 'Public'],
              ]),
            ),
          ),
        ]);
      }
      return object('Class', c.name, attrs);
    });

    const associationObjects = model.relations.map((r, index) => {
      const attrs: [string, MdlValue][] = [];
      if (r.kind) attrs.push(['kind', r.kind]);
      attrs.push([
        'roles',
        list('role_list', [
          object('Role', r.from, [['supplier', `${CATEGORY}::${r.from}`]]),
          object('Role', r.to, [['supplier', `${CATEGORY}::${r.to}`]]),
        ]),
      ]);
      return object('Association', r.name || `$UNNAMED$${index}`, attrs);
    });

    const petal = object('Petal', undefined, [
      ['version', atom('50')],
      ['_written', 'format-converter'],
      ['charSet', atom('0')],
    ]);
    const design = object('Design', CATEGORY, [
      ['is_unit', atom('TRUE')],
      ['is_loaded', atom('TRUE')],
      [
        'root_category',
        object('Class_Category', CATEGORY, [
          ['is_unit', atom('TRUE')],
          ['is_loaded', atom('TRUE')],
          ['exportControl', 'Public'],
          ['global', atom('TRUE')],
          ['logical_models', list('unit_reference_list', [...classObjects, ...associationObjects])],
        ]),
      ],
    ]);

    return `${print(petal, 0)}\n\n${print(design, 0)}\n`;
  },
};
