import mongoose from "mongoose";

import { AuditLog, LoginHistory } from "./history.model.js";

import type { Types } from "mongoose";

export async function recordAttempt(
  requestId: string,
  userId: Types.ObjectId | undefined,
  verified: boolean,
) {
  await mongoose.connection.transaction(async (session) => {
    // Even a valid password cannot establish login in this batch.
    const attempt = await new LoginHistory({
      requestId,
      userId,
      outcome: "failure",
      failureCategory: verified ? "other" : "credentials",
    }).save({ session });

    await new AuditLog({
      requestId,
      resourceType: "login_history",
      resourceId: attempt._id,
      action: "login_history.password_check",
      outcome: verified ? "success" : "denied",
      metadata: { channel: "admin", reason: "security" },
    }).save({ session });
  });
}
