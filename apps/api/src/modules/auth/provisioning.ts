import mongoose from "mongoose";
import { z } from "zod";

import { displayName, email, systemRoles } from "./auth.validation.js";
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

function verifyTarget(replica: string) {
  const connection = mongoose.connection;
  if (
    process.env.NODE_ENV !== "test" ||
    process.argv[2] !== "--disposable" ||
    connection.host !== "127.0.0.1" ||
    connection.port !== 37017 ||
    connection.db?.databaseName !== "openmed_isolated" ||
    !/^isolated-[a-f0-9-]{36}$/.test(replica) ||
    connection.getClient().options.replicaSet !== replica ||
    !connection.getClient().options.directConnection
  ) {
    throw new Error("Unapproved provisioning target");
  }
}

/** Only the isolated runner may exercise disabled account preparation. */
export async function prepareAdministrator(
  input: unknown,
  replica: string,
  checkOwnership: () => void,
) {
  const parsed = syntheticRequest.safeParse(input);
  if (!parsed.success) throw new Error("Invalid provisioning request");
  verifyTarget(replica);
  checkOwnership();
  const request = parsed.data;
  if (request.activate)
    throw new Error("Activation pending permission approval");
  try {
    const passwordHash = await hashPassword(request.password);
    return await mongoose.connection.transaction(async (session) => {
      checkOwnership();
      verifyTarget(replica);
      const role = await Role.findOne({
        slug: request.role,
        isSystem: true,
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
