
import type { ZodType } from "zod";

// ==========================================
// REQUEST VALIDATION SCHEMA
// ==========================================

export interface RequestValidationSchema {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

// ==========================================
// VALIDATED REQUEST DATA
// ==========================================

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

// ==========================================
// VALIDATION SOURCE
// ==========================================

export type ValidationSource =
  | "body"
  | "query"
  | "params";
