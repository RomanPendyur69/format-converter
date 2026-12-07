import { toModel } from '../model/toModel';
import { NAME_PATTERN, toIdentifier } from '../model/names';
import type { ClassDef, Relation } from '../types/classModel';
import { ConversionError } from '../types/errors';
import type { FormatHandler } from '../types/formats';

// Рабочая спецификация ЕКВ (допущение, см. отчёт):
//   КЛАСС Имя [НАСЛЕДУЕТ Родитель]
//   АТРИБУТ имя : тип            (относится к последнему объявленному классу)
//   СВЯЗЬ Откуда -> Куда [: имя] [[вид связи]]
//   // комментарий
const NAME = NAME_PATTERN;
const CLASS_RE = new RegExp(`^КЛАСС\\s+(${NAME})(?:\\s+НАСЛЕДУЕТ\\s+(${NAME}))?$`, 'iu');
const ATTRIBUTE_RE = new RegExp(`^АТРИБУТ\\s+(${NAME})\\s*:\\s*(\\S.*)$`, 'iu');
const RELATION_RE = new RegExp(
  `^СВЯЗЬ\\s+(${NAME})\\s*->\\s*(${NAME})(?:\\s*:\\s*(${NAME}))?(?:\\s*\\[([^\\]]+)\\])?$`,
  'iu',
);

export const ekvFormat: FormatHandler = {
  id: 'ekv',
  label: 'ЕКВ',
  extensions: ['.ekv'],

  parse(text) {
    const classes: ClassDef[] = [];
    const classLines: number[] = [];
    const relations: Relation[] = [];
    const relationLines: number[] = [];
    let current: ClassDef | undefined;

    const lines = text.split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const raw = lines[index];
      const lineNo = index + 1;
      const line = raw.trim();
      if (line === '' || line.startsWith('//')) continue;

      const column = raw.length - raw.trimStart().length + 1;
      const keyword = line.split(/\s+/)[0].toUpperCase();
      const fail = (message: string): ConversionError =>
        new ConversionError(`Некорректный ЕКВ: ${message}`, lineNo, column);

      if (keyword === 'КЛАСС') {
        const match = CLASS_RE.exec(line);
        if (!match) throw fail('ожидается «КЛАСС Имя [НАСЛЕДУЕТ Родитель]»');
        const name = match[1];
        if (classes.some((c) => c.name === name)) throw fail(`класс «${name}» уже объявлен`);
        current = { name, attributes: [] };
        if (match[2]) current.parent = match[2];
        classes.push(current);
        classLines.push(lineNo);
      } else if (keyword === 'АТРИБУТ') {
        if (!current) throw fail('АТРИБУТ должен идти после объявления КЛАСС');
        const match = ATTRIBUTE_RE.exec(line);
        if (!match) throw fail('ожидается «АТРИБУТ имя : тип»');
        current.attributes.push({ name: match[1], type: match[2].trim() });
      } else if (keyword === 'СВЯЗЬ') {
        const match = RELATION_RE.exec(line);
        if (!match) throw fail('ожидается «СВЯЗЬ Откуда -> Куда [: имя] [[вид]]»');
        const relation: Relation = { from: match[1], to: match[2], name: match[3] ?? '' };
        if (match[4]) relation.kind = match[4].trim();
        relations.push(relation);
        relationLines.push(lineNo);
        current = undefined;
      } else {
        throw fail(`неизвестная конструкция «${line.split(/\s+/)[0]}»`);
      }
    }

    if (classes.length === 0) throw new ConversionError('Некорректный ЕКВ: не найдено ни одного класса');

    const names = new Set(classes.map((c) => c.name));
    classes.forEach((c, i) => {
      if (!c.parent) return;
      if (!names.has(c.parent)) {
        throw new ConversionError(
          `Некорректный ЕКВ: родительский класс «${c.parent}» не объявлен`,
          classLines[i],
        );
      }
      // защита от циклов наследования
      const seen = new Set<string>([c.name]);
      let parent: string | undefined = c.parent;
      while (parent) {
        if (seen.has(parent)) {
          throw new ConversionError(
            `Некорректный ЕКВ: циклическое наследование (класс «${c.name}»)`,
            classLines[i],
          );
        }
        seen.add(parent);
        parent = classes.find((x) => x.name === parent)?.parent;
      }
    });
    relations.forEach((r, i) => {
      for (const end of [r.from, r.to]) {
        if (!names.has(end)) {
          throw new ConversionError(
            `Некорректный ЕКВ: в связи указан необъявленный класс «${end}»`,
            relationLines[i],
          );
        }
      }
    });

    return { kind: 'model', value: { classes, relations } };
  },

  serialize(data) {
    const model = toModel(data);
    const out: string[] = [];

    for (const c of model.classes) {
      const parent = c.parent ? ` НАСЛЕДУЕТ ${toIdentifier(c.parent)}` : '';
      out.push(`КЛАСС ${toIdentifier(c.name)}${parent}`);
      for (const a of c.attributes) {
        out.push(`  АТРИБУТ ${toIdentifier(a.name)} : ${a.type.trim() || 'строка'}`);
      }
    }

    if (model.relations.length > 0) {
      out.push('');
      for (const r of model.relations) {
        const name = r.name ? ` : ${toIdentifier(r.name)}` : '';
        const kind = r.kind ? ` [${r.kind.replace(/[[\]]/g, '')}]` : '';
        out.push(`СВЯЗЬ ${toIdentifier(r.from)} -> ${toIdentifier(r.to)}${name}${kind}`);
      }
    }

    return `${out.join('\n')}\n`;
  },
};
