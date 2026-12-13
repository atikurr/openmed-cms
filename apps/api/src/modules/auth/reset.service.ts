import { z } from "zod";

import { digest, limits, randomToken, validToken } from "./auth.tokens.js";
import { email } from "./auth.validation.js";
import { PasswordReset } from "./credential.model.js";
import { disposableGuard } from "./disposable.js";
import { User } from "./identity.model.js";
import { hashPassword, passwordInput } from "./password.js";
import {
  atomic,
  eligibleAccount,
  lockAccount,
  revokeRecords,
  securityEvent,
} from "./session.repository.js";

import type { ClientSession, Types } from "mongoose";

export interface ResetDelivery {
  send(recipient: string, link: URL): Promise<void>;
}

export const forgotInput = z.strictObject({ email });
export const resetInput = z.strictObject({
  token: z.string().refine(validToken),
  password: passwordInput,
});

function pending(now: Date) {
  return {
    consumedAt: null,
    expiresAt: { $gt: now },
    createdAt: { $lte: now },
  };
}

async function invalidatePending(
  userId: Types.ObjectId,
  now: Date,
  transaction: ClientSession,
) {
  const records = await PasswordReset.find({ userId, ...pending(now) })
    .select("+tokenHash")
    .session(transaction);
  for (const record of records) {
    record.consumedAt = now;
    await record.save({ session: transaction });
  }
}

const eligible = { ...eligibleAccount(), roleIds: { $size: 0 } };

export function disposableResets(
  replica: string,
  owned: () => void,
  delivery: ResetDelivery,
  origin: string,
) {
  const guard = disposableGuard(replica, owned);
  // No real delivery origin is authorized in Batch B.
  if (origin !== "https://example.test") throw new Error("Unapproved frontend");
  const receipt = { accepted: true } as const;

  async function request(input: unknown, requestId: string) {
    guard();
    const parsed = forgotInput.safeParse(input);
    if (!parsed.success || !parsed.data.email.endsWith("@example.test"))
      return receipt;
    const recipient = parsed.data.email;
    const token = randomToken();
    const tokenHash = digest(token);

    const issued = await atomic(async (transaction) => {
      const account = await User.exists({
        ...eligible,
        email: recipient,
      }).session(transaction);
      if (!account) return null;
      await lockAccount(account._id, transaction);
      const now = new Date();
      await invalidatePending(account._id, now, transaction);
      await new PasswordReset({
        userId: account._id,
        tokenHash,
        createdAt: now,
        expiresAt: new Date(now.getTime() + limits.reset),
      }).save({ session: transaction });
      await securityEvent(
        account._id,
        "reset_requested",
        requestId,
        transaction,
      );
      return account._id;
    });
    if (!issued) return receipt;

    const link = new URL("/admin/reset-password", origin);
    link.hash = token;
    try {
      await delivery.send(recipient, link);
    } catch {
      // A failed delivery must not invalidate a newer request.
      await atomic(async (transaction) => {
        const now = new Date();
        const failed = await PasswordReset.findOne({
          tokenHash,
          ...pending(now),
        })
          .select("+tokenHash")
          .session(transaction);
        if (failed) {
          failed.consumedAt = now;
          await failed.save({ session: transaction });
        }
        await securityEvent(
          issued,
          "reset_delivery_failed",
          requestId,
          transaction,
        );
      });
    }
    return receipt;
  }

  async function consume(input: unknown, requestId: string) {
    guard();
    const parsed = resetInput.safeParse(input);
    if (!parsed.success) return false;
    const tokenHash = digest(parsed.data.token);
    // Keep native work outside retries. Recheck token and account together.
    const candidate = await atomic((transaction) =>
      PasswordReset.findOne({ tokenHash, ...pending(new Date()) })
        .select("userId")
        .session(transaction)
        .exec(),
    );
    if (!candidate) return false;
    const passwordHash = await hashPassword(parsed.data.password);
    return atomic(async (transaction) => {
      // The password write itself conflicts with concurrent account changes.
      // Rejected requests must not even increment the account version key.
      const account = await User.findOne({
        _id: candidate.userId,
        ...eligible,
        email: /@example\.test$/,
      })
        .select("+credentialVersion +passwordHash")
        .session(transaction);
      if (!account) return false;
      const now = new Date();
      const valid = await PasswordReset.exists({
        _id: candidate._id,
        userId: account._id,
        tokenHash,
        ...pending(now),
      }).session(transaction);
      if (!valid) return false;
      await invalidatePending(account._id, now, transaction);
      account.passwordHash = passwordHash;
      account.passwordChangedAt = now;
      account.credentialVersion++;
      await account.save({ session: transaction });
      await revokeRecords(account._id, now, transaction);
      await securityEvent(
        account._id,
        "reset_completed",
        requestId,
        transaction,
      );
      return true;
    });
  }

  return { request, consume };
}

export type ResetService = ReturnType<typeof disposableResets>;
