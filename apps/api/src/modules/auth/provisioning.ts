import mongoose from "mongoose";
import { z } from "zod";

import { displayName, email, systemRoles } from "./auth.validation.js";
import { disposableGuard } from "./disposable.js";
import { AuditLog } from "./history.model.js";
import { Role, User } from "./identity.model.js";
import { hashPassword, passwordInput } from "./password.js";

const syntheticRequest = z.strictObject({
  email: email.refine((value) => value.endsWith("@example.test")),
  displayName,
  password: passwordInput,
  requestId: z.uuidv4(),
  role: z.literal("super-admin"),
  activate: z.boolean(),
  authorization: z.literal("disposable-only"),
});

/** Only the isolated runner may exercise disabled account preparation. */
export async function prepareAdministrator(
  input: unknown,
  replica: string,
  checkOwnership: () => void,
) {
  const parsed = syntheticRequest.safeParse(input);
  if (!parsed.success) throw new Error("Invalid provisioning request");
  const guard = disposableGuard(replica, checkOwnership);
  const request = parsed.data;
  if (request.activate)
    throw new Error("Activation pending permission approval");
  try {
    const passwordHash = await hashPassword(request.password);
    return await mongoose.connection.transaction(async (session) => {
      guard();
      const role = await Role.findOne({
        slug: request.role,
        isSystem: true,
        disabledAt: null,
        deletedAt: null,
        name: systemRoles[request.role],
      }).session(session);
      if (!role || role.permissionIds.length !== 0)
        throw new Error("Unexpected role");
      if (await User.exists({ email: request.email }).session(session))
        return "existing";

      const user = await new User({
        email: request.email,
        displayName: request.displayName,
        passwordHash,
        passwordChangedAt: new Date(),
        status: "disabled",
        roleIds: [role._id],
      }).save({ session });
      await new AuditLog({
        requestId: request.requestId,
        resourceType: "users",
        resourceId: user._id,
        action: "users.prepare",
        outcome: "success",
        metadata: { channel: "system", reason: "policy" },
      }).save({ session });
      return "prepared";
    });
  } catch {
    throw new Error("Administrator preparation failed");
  }
}
