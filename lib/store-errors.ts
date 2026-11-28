import type { CartQuote } from "./commerce";

export class StoreError extends Error {
  constructor(message: string, public status = 400, public quote?: CartQuote) {
    super(message);
    this.name = "StoreError";
  }
}

export function asRecord(value: unknown, message = "Invalid request data") {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new StoreError(message);
  return value as Record<string, unknown>;
}

export function textField(value: unknown, label: string, max: number, required = true) {
  if (value == null && !required) return "";
  if (typeof value !== "string") throw new StoreError(`${label} must be text`);
  const text = value.trim();
  if ((required && !text) || text.length > max || text.includes("\0")) {
    throw new StoreError(`${label} must ${required ? "be present and " : ""}use at most ${max} characters`);
  }
  return text;
}

export function wholeNumber(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new StoreError(`${label} must be a whole number between ${min} and ${max}`);
  }
  return value;
}

export function isUuid(value: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
}
