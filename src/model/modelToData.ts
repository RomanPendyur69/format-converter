import type { ClassModel } from '../types/classModel';
import type { DataObject, DataValue, ParsedData } from '../types/dataTree';

// Приводит любой результат разбора к дереву данных.
// Модель классов превращается в структуру { classes: [...], relations: [...] }.
export function ensureTree(data: ParsedData): DataValue {
  if (data.kind === 'tree') return data.value;

  const { classes, relations } = data.value;
  return {
    classes: classes.map((c) => {
      const item: DataObject = { name: c.name };
      if (c.parent) item.parent = c.parent;
      item.attributes = c.attributes.map((a) => ({ name: a.name, type: a.type }));
      return item;
    }),
    relations: relations.map((r) => {
      const item: DataObject = { from: r.from, to: r.to, name: r.name };
      if (r.kind) item.kind = r.kind;
      return item;
    }),
  };
}

// Модель в виде таблицы для CSV: одна строка на класс, атрибут или связь.
export function modelToRows(model: ClassModel): DataObject[] {
  const row = (
    kind: string,
    owner: string,
    name: string,
    type: string,
    target: string,
    relationKind: string,
  ): DataObject => ({
    'вид': kind,
    'класс': owner,
    'имя': name,
    'тип': type,
    'родитель_или_цель': target,
    'вид_связи': relationKind,
  });

  const rows: DataObject[] = [];
  for (const c of model.classes) {
    rows.push(row('класс', c.name, '', '', c.parent ?? '', ''));
    for (const a of c.attributes) rows.push(row('атрибут', c.name, a.name, a.type, '', ''));
  }
  for (const r of model.relations) rows.push(row('связь', r.from, r.name, '', r.to, r.kind ?? ''));
  return rows;
}
