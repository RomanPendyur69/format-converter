import type { DataObject, DataValue } from '../types/dataTree';

export function isDataObject(value: DataValue | undefined): value is DataObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
