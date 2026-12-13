import { API_ENDPOINTS, API_VERSION } from "../constants/api.constants.js";
import { APP_CONSTANTS } from "../constants/app.constants.js";
import { PAGINATION_CONSTANTS as limits } from "../constants/pagination.constants.js";
import { SECURITY_CONSTANTS } from "../constants/security.constants.js";

import type { OpenAPIV3 as OAS } from "openapi-types";

const schema = (name: string) => ({ $ref: "#/components/schemas/" + name });
const response = (name: string) => ({ $ref: "#/components/responses/" + name });
const text = { type: "string" } as const;
const timestamp = { ...text, format: "date-time" };

function object(
  properties: NonNullable<OAS.SchemaObject["properties"]>,
  required = Object.keys(properties),
): OAS.SchemaObject {
  return { type: "object", required, properties };
}

function success(data: OAS.SchemaObject): OAS.SchemaObject {
  return object(
    {
      success: { type: "boolean", enum: [true] },
      data,
      message: text,
    },
    ["success", "data"],
  );
}

const schemas: Record<string, OAS.SchemaObject> = {
  Success: success({}),
  Health: success(
    object({
      service: { ...text, enum: [APP_CONSTANTS.API_NAME] },
      status: { ...text, enum: ["healthy"] },
      timestamp,
    }),
  ),
  Readiness: success(
    object({
      service: { ...text, enum: [APP_CONSTANTS.API_NAME] },
      status: { ...text, enum: ["ready"] },
      database: { ...text, enum: ["connected"] },
      timestamp,
    }),
  ),
  ValidationIssue: object({ field: text, message: text }),
  Error: object({
    success: { type: "boolean", enum: [false] },
    error: object(
      {
        code: text,
        message: text,
        details: {
          type: "array",
          minItems: 1,
          items: schema("ValidationIssue"),
        },
      },
      ["code", "message"],
    ),
  }),
  Pagination: object({
    page: {
      type: "integer",
      minimum: limits.MIN_PAGE,
      maximum: limits.MAX_PAGE,
    },
    limit: {
      type: "integer",
      minimum: limits.MIN_LIMIT,
      maximum: limits.MAX_LIMIT,
    },
    total: { type: "integer", minimum: 0 },
    totalPages: { type: "integer", minimum: 0 },
    hasNextPage: { type: "boolean" },
    hasPreviousPage: { type: "boolean" },
  }),
  PaginatedSuccess: {
    allOf: [
      success({ type: "array", items: {} }),
      object({ pagination: schema("Pagination") }),
    ],
  },
};

function json(description: string, name = "Error"): OAS.ResponseObject {
  return {
    description,
    headers: {
      [SECURITY_CONSTANTS.REQUEST_ID.HEADER_NAME]: {
        $ref: "#/components/headers/RequestId",
      },
    },
    content: { "application/json": { schema: schema(name) } },
  };
}

const failures = {
  400: response("BadRequest"),
  403: response("Forbidden"),
  413: response("PayloadTooLarge"),
  415: response("UnsupportedMediaType"),
  429: response("RateLimited"),
  500: response("InternalError"),
};

export const openapi: OAS.Document = {
  openapi: "3.0.4",
  info: {
    title: APP_CONSTANTS.API_NAME,
    version: API_VERSION,
    description:
      "Service health and database readiness. Send GET requests without a body.",
  },
  paths: {
    [API_ENDPOINTS.HEALTH]: {
      get: {
        operationId: "getHealth",
        summary: "Check API liveness",
        responses: { 200: response("Healthy"), ...failures },
      },
    },
    [API_ENDPOINTS.READINESS]: {
      get: {
        operationId: "getReadiness",
        summary: "Check database readiness",
        responses: {
          200: response("Ready"),
          503: response("Unavailable"),
          ...failures,
        },
      },
    },
  },
  components: {
    schemas,
    headers: {
      RequestId: {
        description: "Server-generated correlation ID for this request.",
        required: true,
        schema: { type: "string", format: "uuid" },
      },
    },
    responses: {
      Healthy: json("API is healthy.", "Health"),
      Ready: json("Database is connected.", "Readiness"),
      BadRequest: json("Malformed request or invalid JSON."),
      Forbidden: json("Origin rejected."),
      NotFound: json("Route not found (404)."),
      PayloadTooLarge: json("Request body exceeds the allowed size."),
      UnsupportedMediaType: json("Unsupported content type or encoding."),
      ValidationFailed: json(
        "Request validation failed (422). See error.details.",
      ),
      RateLimited: json("Too many requests. Retry later."),
      InternalError: json("Unexpected server error."),
      Unavailable: json("Database is not ready (SERVICE_UNAVAILABLE)."),
    },
  },
};
