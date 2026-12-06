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
