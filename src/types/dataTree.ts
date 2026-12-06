import type { ClassModel } from './classModel';

// Универсальное дерево данных: общее для JSON, XML и CSV.
export interface DataObject {
  [key: string]: DataValue;
}

export type DataValue = string | number | boolean | null | DataValue[] | DataObject;

// Результат разбора любого формата: либо дерево данных, либо модель классов.
export type ParsedData =
  | { kind: 'tree'; value: DataValue }
  | { kind: 'model'; value: ClassModel };
