import { Types } from "mongoose";

import { digest, validToken } from "./auth.tokens.js";
import { systemRoles } from "./auth.validation.js";
import { MfaCredential } from "./credential.model.js";
import { disposableGuard } from "./disposable.js";
import { AuditLog } from "./history.model.js";
import { Permission, Role, User } from "./identity.model.js";
import { allowed, known, matrix, roleAllows } from "./permissions.js";
import {
  atomic,
  eligibleAccount,
  findSession,
  lockAccount,
  revokeRecords,
} from "./session.repository.js";

import type { ClientSession } from "mongoose";
import type { Principal, PermissionKey } from "./permissions.js";

export async function resolveRoles(
  ids: Types.ObjectId[],
  transaction: ClientSession,
) {
  const roles = await Role.find({
    _id: { $in: ids },
    disabledAt: null,
    deletedAt: null,
  }).session(transaction);
  if (!ids.length || roles.length !== ids.length) return null;
  const keys = new Set<PermissionKey>();
  for (const role of roles) {
    const grants = await Permission.find({
      _id: { $in: role.permissionIds },
      isSystem: true,
    }).session(transaction);
    if (!grants.length || grants.length !== role.permissionIds.length)
      return null;
    if (new Set(grants.map((grant) => grant.key)).size !== grants.length)
      return null;
    if (role.disabledAt || role.deletedAt) return null;
    if (role.isSystem) {
      if (!Object.hasOwn(systemRoles, role.slug)) return null;
      const system = role.slug as keyof typeof matrix;
      if (
        role.name !== systemRoles[system] ||
        grants.length !== matrix[system].length
      )
        return null;
    } else if (Object.hasOwn(systemRoles, role.slug)) return null;
    for (const grant of grants) {
      if (!known(grant.key) || !roleAllows(role.slug, role.isSystem, grant.key))
        return null;
      keys.add(grant.key);
    }
  }
  return {
    roles: roles.map((role) => role.slug),
    permissions: [...keys].sort(),
  };
}

export async function principal(
  token: string,
  transaction: ClientSession,
): Promise<Principal | null> {
  if (!validToken(token)) return null;
  const record = await findSession(digest(token), new Date(), transaction);
  if (!record || record.assurance === "synthetic-mfa") return null;
  const enrolled = await MfaCredential.exists({
    userId: record.userId,
    state: "verified",
  }).session(transaction);
  if (!enrolled) return null;
  const user = await User.findById(record.userId).session(transaction);
  if (!user) return null;
  const rights = await resolveRoles(user.roleIds, transaction);
  if (!rights) return null;
  return {
    ...rights,
    id: String(user._id),
    recent:
      record.assurance === "totp" &&
      Date.now() - record.createdAt.getTime() < 300000,
  };
}

// The shared system role serializes concurrent changes to different administrators.
export function accountChanges(replica: string, owned: () => void) {
  const guard = disposableGuard(replica, owned);
  return async (
    token: string,
    target: Types.ObjectId,
    change: "disable" | Types.ObjectId[],
    requestId: string,
  ) => {
    guard();
    return atomic(async (transaction) => {
      const root = await Role.findOne({
        slug: "super-admin",
        isSystem: true,
        disabledAt: null,
        deletedAt: null,
      })
        .session(transaction)
        .orFail();
      await Role.collection.updateOne(
        { _id: root._id },
        { $inc: { __v: 1 } },
        { session: transaction },
      );
      const actor = await principal(token, transaction);
      const user = await User.findById(target)
        .select("+credentialVersion")
        .session(transaction);
      const protectedAccount = user?.roleIds.some((id) => id.equals(root._id));
      let permitted = Boolean(
        actor &&
        user &&
        allowed(actor, "users.manage", {
          resource: "users",
          inScope: true,
          target: String(target),
          protectedAccount,
        }),
      );
      if (permitted && change !== "disable") {
        permitted = Boolean(
          actor?.permissions.includes("roles.manage") &&
          (await resolveRoles(change, transaction)),
        );
      }
      if (
        permitted &&
        protectedAccount &&
        (change === "disable" || !change.some((id) => id.equals(root._id)))
      ) {
        permitted = Boolean(
          await User.exists({
            ...eligibleAccount(),
            roleIds: root._id,
            _id: { $ne: target },
          }).session(transaction),
        );
      }
      if (permitted && user && actor) {
        await lockAccount(new Types.ObjectId(actor.id), transaction);
        if (change === "disable") user.status = "disabled";
        else user.roleIds.splice(0, user.roleIds.length, ...change);
        user.credentialVersion++;
        await user.save({ session: transaction });
        await revokeRecords(target, new Date(), transaction);
      }
      await new AuditLog({
        requestId,
        actorId: actor?.id,
        resourceId: target,
        resourceType: "users",
        action: change === "disable" ? "users.disable" : "users.assign_roles",
        outcome: permitted ? "success" : "denied",
        metadata: { channel: "admin", reason: "policy" },
      }).save({ session: transaction });
      return permitted;
    });
  };
}
