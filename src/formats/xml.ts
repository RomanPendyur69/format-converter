import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { isDataObject } from '../core/guards';
import { inferValue } from '../core/infer';
import { ensureTree } from '../model/modelToData';
import type { DataObject, DataValue } from '../types/dataTree';
import { ConversionError } from '../types/errors';
import type { FormatHandler } from '../types/formats';

const ATTR_PREFIX = '@_';
const TEXT_KEY = '#text';
const NAME_RE = /^[\p{L}_][\p{L}\p{N}_.-]*$/u;

// Строки из XML превращаем в числа и логические значения там, где это возможно.
function inferTree(value: DataValue): DataValue {
  if (typeof value === 'string') return inferValue(value);
  if (Array.isArray(value)) return value.map(inferTree);
  if (isDataObject(value)) {
    const result: DataObject = {};
    for (const key of Object.keys(value)) result[key] = inferTree(value[key]);
    return result;
  }
  return value;
}

// Проверяет, что дерево можно записать как XML, и приводит значения к строкам.
function prepareForXml(value: DataValue, path: string): DataValue {
  if (Array.isArray(value)) {
    return value.map((item, index) => {
      if (Array.isArray(item)) {
        throw new ConversionError(`Вложенные массивы нельзя записать в XML (${path}[${index}])`);
      }
      return prepareForXml(item, `${path}[${index}]`);
    });
  }
  if (isDataObject(value)) {
    const result: DataObject = {};
    for (const key of Object.keys(value)) {
      const isAttribute = key.startsWith(ATTR_PREFIX);
      const name = isAttribute ? key.slice(ATTR_PREFIX.length) : key;
      if (key !== TEXT_KEY && !NAME_RE.test(name)) {
        throw new ConversionError(`Ключ «${key}» нельзя использовать как имя XML-тега (${path})`);
      }
      const child = value[key];
      if (isAttribute && (Array.isArray(child) || isDataObject(child))) {
        throw new ConversionError(`Атрибут «${name}» должен быть простым значением (${path})`);
      }
      result[key] = prepareForXml(child, `${path}.${key}`);
    }
    return result;
  }
  if (value === null) return '';
  return String(value);
}

// У XML должен быть ровно один корневой элемент.
function wrapRoot(tree: DataValue): DataObject {
  if (isDataObject(tree)) {
    const keys = Object.keys(tree);
    const only = keys[0];
    if (
      keys.length === 1 &&
      !Array.isArray(tree[only]) &&
      !only.startsWith(ATTR_PREFIX) &&
      only !== TEXT_KEY
    ) {
      return tree;
    }
    return { root: tree };
  }
  if (Array.isArray(tree)) return { root: { item: tree } };
  return { root: tree };
}

export const xmlFormat: FormatHandler = {
  id: 'xml',
  label: 'XML',
  extensions: ['.xml'],

  parse(text) {
    const validation = XMLValidator.validate(text);
    if (validation !== true) {
      const { code, msg, line, col } = validation.err;
      throw new ConversionError(`Некорректный XML: ${msg} (${code})`, line, col);
    }

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: ATTR_PREFIX,
      parseTagValue: false,
      parseAttributeValue: false,
      trimValues: true,
    });
    const raw = parser.parse(text) as DataObject;
    delete raw['?xml'];
    return { kind: 'tree', value: inferTree(raw) };
  },

  serialize(data) {
    const document = wrapRoot(prepareForXml(ensureTree(data), 'root'));
    const builder = new XMLBuilder({
      ignoreAttributes: false,
      attributeNamePrefix: ATTR_PREFIX,
      format: true,
      indentBy: '  ',
    });
    const body = String(builder.build(document));
    return `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
  },
};
