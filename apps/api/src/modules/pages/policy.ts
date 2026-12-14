import { AppError } from "../../errors/app.error.js";
import { allowed, type Principal } from "../auth/permissions.js";
import type { Command } from "./validation.js";

export function authorize(
  actor: Principal | null,
  action: Command["action"] | "read",
) {
  if (!actor)
    throw new AppError("Authentication required.", {
      statusCode: 401,
      code: "AUTHENTICATION_REQUIRED",
    });
  const publish = action === "publish" || action === "unpublish";
  const scope = { resource: "pages", inScope: true, approved: publish };
  const permission = publish ? "pages.publish" : "pages.edit";
  if (
    !allowed(actor, "pages.read", scope) ||
    (action !== "read" && !allowed(actor, permission, scope))
  ) {
    throw new AppError("Access denied.", {
      statusCode: 403,
      code: "INSUFFICIENT_PERMISSIONS",
    });
  }
  return actor;
}
export function conflict(): never {
  throw new AppError("Page changed or unavailable. Reload before continuing.", {
    statusCode: 409,
    code: "CONFLICT",
  });
}
export function missing(): never {
  throw new AppError("Page not found.", { statusCode: 404, code: "NOT_FOUND" });
}
