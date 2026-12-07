import type { ClassModel } from '../types/classModel';
import type { ParsedData } from '../types/dataTree';
import { dataToModel } from './dataToModel';

// Любой результат разбора приводит к модели классов.
export function toModel(data: ParsedData): ClassModel {
  return data.kind === 'model' ? data.value : dataToModel(data.value);
}
