// Модель классов: общая для форматов ЕКВ и MDL.
export interface ClassAttribute {
  name: string;
  type: string;
}

export interface ClassDef {
  name: string;
  parent?: string;
  attributes: ClassAttribute[];
}

export interface Relation {
  from: string;
  to: string;
  name: string;
  kind?: string;
}

export interface ClassModel {
  classes: ClassDef[];
  relations: Relation[];
}
