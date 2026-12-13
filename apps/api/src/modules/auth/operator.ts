import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

import { z } from "zod";

import { displayName, email, systemRoles } from "./auth.validation.js";
import { resolveRoles } from "./authorization.js";
import { disposableGuard } from "./disposable.js";
import { AuditLog } from "./history.model.js";
import { Permission, Role, User } from "./identity.model.js";
import { hashPassword } from "./password.js";
import { matrix } from "./permissions.js";
import { atomic, securityEvent } from "./session.repository.js";

// Explicit fixture plan, separate from the inert default seed definitions.
export function grantPlan() {
  return Object.entries(matrix).map(([slug, keys]) => ({
    slug,
    keys: [...keys],
  }));
}

export async function applyFixturePlan(replica: string, owned: () => void) {
  const guard = disposableGuard(replica, owned);
  return atomic(async (session) => {
    guard();
    for (const { slug, keys } of grantPlan()) {
      const role = await Role.findOne({
        slug,
        isSystem: true,
        deletedAt: null,
        disabledAt: null,
      })
        .select("_id permissionIds")
        .session(session)
        .orFail();
      if (role.permissionIds.length) {
        if (!(await resolveRoles([role._id], session)))
          throw new Error("Existing role conflict");
        continue;
      }
      const grants = await Permission.find({
        isSystem: true,
        key: { $in: keys },
      }).session(session);
      if (grants.length !== keys.length)
        throw new Error("Missing system permissions");
      role.set(
        "permissionIds",
        grants.map((grant) => grant._id),
      );
      await role.save({ session });
      await new AuditLog({
        resourceType: "roles",
        resourceId: role._id,
        requestId: randomUUID(),
        action: "roles.grants_applied",
        outcome: "success",
        metadata: { channel: "system", reason: "policy" },
      }).save({ session });
    }
  });
}

export async function readPassword() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("Interactive terminal required");
  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const terminal = createInterface({
    input: process.stdin,
    output: silent,
    terminal: true,
    historySize: 0,
  });
  try {
    process.stdout.write("Password (hidden): ");
    const password = await terminal.question("");
    process.stdout.write("\nRepeat (hidden): ");
    if (password !== (await terminal.question("")))
      throw new Error("Passwords differ");
    return password;
  } finally {
    terminal.close();
    process.stdout.write("\n");
  }
}

const approval = z.strictObject({
  email: email.refine((value) => value.endsWith("@example.test")),
  displayName,
  activate: z.literal(true),
  requestId: z.uuidv4(),
  authorization: z.literal("disposable-only"),
});

export async function provisionFixture(
  replica: string,
  owned: () => void,
  approved: unknown,
  prompt = readPassword,
) {
  const guard = disposableGuard(replica, owned);
  const identity = approval.safeParse(approved);
  if (!identity.success) throw new Error("Invalid approval");
  const input = identity.data;
  const passwordHash = await hashPassword(await prompt());
  return atomic(async (session) => {
    guard();
    const root = await Role.findOne({
      isSystem: true,
      slug: "super-admin",
      name: systemRoles["super-admin"],
    })
      .session(session)
      .orFail();
    await Role.collection.updateOne(
      { _id: root._id },
      { $inc: { __v: 1 } },
      { session },
    );
    if (!(await resolveRoles([root._id], session)))
      throw new Error("Incomplete matrix");
    if (await User.exists({ email: input.email }).session(session))
      return "existing";
    const user = await new User({
      email: input.email,
      displayName: input.displayName,
      passwordHash,
      status: "active",
      emailVerifiedAt: new Date(),
      passwordChangedAt: new Date(),
      roleIds: [root._id],
    }).save({ session });
    await securityEvent(user._id, "provision", input.requestId, session);
    return "created";
  });
}
