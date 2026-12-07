import { isDataObject } from '../core/guards';
import type { ClassDef, ClassModel, Relation } from '../types/classModel';
import type { DataObject, DataValue } from '../types/dataTree';
import { ConversionError } from '../types/errors';
import { capitalize, toIdentifier } from './names';

// ---------- вспомогательные функции ----------

function asList(value: DataValue | undefined): DataValue[] {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return [value];
}

function text(value: DataValue | undefined): string | undefined {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : undefined;
}

function cell(value: DataValue | undefined): string {
  return value === undefined || value === null ? '' : String(value);
}

// Если связь или родитель указывают на несуществующий класс, добавляем его в модель.
function completeModel(model: ClassModel): ClassModel {
  const known = new Set(model.classes.map((c) => c.name));
  const need = (name: string) => {
    if (name !== '' && !known.has(name)) {
      known.add(name);
      model.classes.push({ name, attributes: [] });
    }
  };
  for (const c of [...model.classes]) if (c.parent) need(c.parent);
  for (const r of model.relations) {
    need(r.from);
    need(r.to);
  }
  return model;
}

// ---------- 1. Данные уже имеют вид модели (JSON/XML, полученные из ЕКВ или MDL) ----------

function modelFromStructure(tree: DataValue): ClassModel | null {
  let node: DataValue = tree;
  // XML добавляет внешний элемент root
  if (isDataObject(node) && !('classes' in node)) {
    const keys = Object.keys(node);
    if (keys.length === 1) node = node[keys[0]];
  }
  if (!isDataObject(node) || !('classes' in node)) return null;
  if (Object.keys(node).some((key) => key !== 'classes' && key !== 'relations')) return null;

  const classes: ClassDef[] = [];
  for (const raw of asList(node.classes)) {
    if (!isDataObject(raw)) return null;
    const name = text(raw.name);
    if (name === undefined) return null;
    const attributes: ClassDef['attributes'] = [];
    for (const item of asList(raw.attributes)) {
      if (!isDataObject(item)) return null;
      const attrName = text(item.name);
      if (attrName === undefined) return null;
      attributes.push({ name: attrName, type: text(item.type) || 'строка' });
    }
    const def: ClassDef = { name, attributes };
    const parent = text(raw.parent);
    if (parent) def.parent = parent;
    classes.push(def);
  }
  if (classes.length === 0) return null;

  const relations: Relation[] = [];
  for (const raw of asList(node.relations)) {
    if (!isDataObject(raw)) return null;
    const from = text(raw.from);
    const to = text(raw.to);
    if (from === undefined || to === undefined) return null;
    const relation: Relation = { from, to, name: text(raw.name) ?? '' };
    const kind = text(raw.kind);
    if (kind) relation.kind = kind;
    relations.push(relation);
  }
  return completeModel({ classes, relations });
}

// ---------- 2. Таблица CSV, полученная из модели ----------

function modelFromRows(tree: DataValue): ClassModel | null {
  if (!Array.isArray(tree) || tree.length === 0) return null;
  const rows = tree.filter((item): item is DataObject => isDataObject(item));
  if (rows.length !== tree.length) return null;
  if (!rows.every((row) => 'вид' in row && 'класс' in row)) return null;

  const classes = new Map<string, ClassDef>();
  const relations: Relation[] = [];
  const ensure = (name: string): ClassDef => {
    let def = classes.get(name);
    if (!def) {
      def = { name, attributes: [] };
      classes.set(name, def);
    }
    return def;
  };

  rows.forEach((row, index) => {
    const kind = cell(row['вид']);
    const owner = cell(row['класс']);
    switch (kind) {
      case 'класс': {
        const def = ensure(owner);
        const parent = cell(row['родитель_или_цель']);
        if (parent) def.parent = parent;
        break;
      }
      case 'атрибут':
        ensure(owner).attributes.push({
          name: cell(row['имя']),
          type: cell(row['тип']) || 'строка',
        });
        break;
      case 'связь': {
        const relation: Relation = {
          from: owner,
          to: cell(row['родитель_или_цель']),
          name: cell(row['имя']),
        };
        const relKind = cell(row['вид_связи']);
        if (relKind) relation.kind = relKind;
        relations.push(relation);
        break;
      }
      default:
        throw new ConversionError(`Неизвестный вид строки «${kind}»`, index + 2);
    }
  });

  return completeModel({ classes: [...classes.values()], relations });
}

// ---------- 3. Обычные данные: строим модель из структуры ----------

function typeOf(value: DataValue): string {
  if (typeof value === 'number') return 'число';
  if (typeof value === 'boolean') return 'логический';
  if (Array.isArray(value)) return 'список';
  return 'строка';
}

function className(key: string): string {
  return capitalize(toIdentifier(key));
}

function buildModel(tree: DataValue): ClassModel {
  const classes = new Map<string, ClassDef>();
  const relations: Relation[] = [];

  const addRelation = (relation: Relation) => {
    const exists = relations.some(
      (r) => r.from === relation.from && r.to === relation.to && r.name === relation.name,
    );
    if (!exists) relations.push(relation);
  };

  const addClass = (name: string, objects: DataObject[]): void => {
    let def = classes.get(name);
    if (!def) {
      def = { name, attributes: [] };
      classes.set(name, def);
    }
    const nested = new Map<string, { items: DataObject[]; many: boolean }>();

    for (const object of objects) {
      for (const key of Object.keys(object)) {
        const value = object[key];
        const group = nested.get(key) ?? { items: [], many: false };

        if (isDataObject(value)) {
          group.items.push(value);
          nested.set(key, group);
        } else if (Array.isArray(value) && value.some((item) => isDataObject(item))) {
          group.items.push(...value.filter((item): item is DataObject => isDataObject(item)));
          group.many = true;
          nested.set(key, group);
        } else {
          const attrName = toIdentifier(key);
          const type = typeOf(value);
          const existing = def.attributes.find((a) => a.name === attrName);
          if (!existing) def.attributes.push({ name: attrName, type });
          else if (existing.type !== type) existing.type = 'строка';
        }
      }
    }

    for (const [key, group] of nested) {
      const childName = className(key);
      addClass(childName, group.items);
      addRelation({
        from: name,
        to: childName,
        name: toIdentifier(key),
        kind: group.many ? 'один-ко-многим' : 'один-к-одному',
      });
    }
  };

  // Корень: массив объектов -> класс Item; объект -> разворачиваем цепочку одиночных ключей.
  let node: DataValue = tree;
  let rootName = 'Item';
  if (isDataObject(node)) {
    rootName = 'Root';
    while (isDataObject(node)) {
      const keys: string[] = Object.keys(node);
      if (keys.length !== 1) break;
      const child: DataValue = node[keys[0]];
      if (!Array.isArray(child) && !isDataObject(child)) break;
      rootName = className(keys[0]);
      node = child;
    }
  }

  if (Array.isArray(node)) {
    const objects = node.filter((item): item is DataObject => isDataObject(item));
    if (objects.length === 0) {
      throw new ConversionError('Не удалось построить модель классов: в данных нет объектов');
    }
    addClass(rootName, objects);
  } else if (isDataObject(node)) {
    addClass(rootName, [node]);
  } else {
    throw new ConversionError('Не удалось построить модель классов из простого значения');
  }

  return { classes: [...classes.values()], relations };
}

// Главная функция: дерево данных -> модель классов.
export function dataToModel(tree: DataValue): ClassModel {
  return modelFromStructure(tree) ?? modelFromRows(tree) ?? buildModel(tree);
}
