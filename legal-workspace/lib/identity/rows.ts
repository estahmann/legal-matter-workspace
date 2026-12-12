/**
 * Runtime readers for rows returned by the identity SQL functions. Raw
 * function calls return untyped rows; these check each value instead of
 * casting, so a schema mismatch fails loudly rather than flowing on as a lie.
 */
import type { LegalRole } from "../db/schema";
import { isLegalRole } from "./roles";

export type Row = Readonly<Record<string, unknown>>;

export class RowShapeError extends Error {
  constructor(column: string) {
    super(`Unexpected value in column ${column}.`);
    this.name = "RowShapeError";
  }
}

export function firstRow(rows: readonly Row[]): Row {
  const row = rows[0];
  if (row === undefined) throw new RowShapeError("(no row)");
  return row;
}

export function readString(row: Row, column: string): string {
  const value = row[column];
  if (typeof value !== "string") throw new RowShapeError(column);
  return value;
}

export function readNullableString(row: Row, column: string): string | null {
  const value = row[column];
  if (value === null) return null;
  if (typeof value !== "string") throw new RowShapeError(column);
  return value;
}

export function readBoolean(row: Row, column: string): boolean {
  const value = row[column];
  if (typeof value !== "boolean") throw new RowShapeError(column);
  return value;
}

export function readDate(row: Row, column: string): Date {
  const value = row[column];
  if (!(value instanceof Date)) throw new RowShapeError(column);
  return value;
}

export function readRoles(row: Row, column: string): LegalRole[] {
  const value = row[column];
  if (!Array.isArray(value)) throw new RowShapeError(column);
  const roles: LegalRole[] = [];
  for (const item of value) {
    if (!isLegalRole(item)) throw new RowShapeError(column);
    roles.push(item);
  }
  return roles;
}
