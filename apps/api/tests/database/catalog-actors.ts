import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { TOTP } from "otpauth";

import { randomToken } from "../../src/modules/auth/auth.tokens.js";
import { principal } from "../../src/modules/auth/authorization.js";
import { disposableGuard } from "../../src/modules/auth/disposable.js";
import { Role, User } from "../../src/modules/auth/identity.model.js";
import { mfaVault } from "../../src/modules/auth/mfa.crypto.js";
import { disposableMfa } from "../../src/modules/auth/mfa.service.js";
import { hashPassword } from "../../src/modules/auth/password.js";
import { matrix } from "../../src/modules/auth/permissions.js";
import { atomic } from "../../src/modules/auth/session.repository.js";

type CatalogRole = keyof typeof matrix;

export interface CatalogActor {
  userId: string;
  role: CatalogRole;
  token: string;
}

export interface CatalogActors {
  reviewer: CatalogActor;
  editor: CatalogActor;
  otherEditor: CatalogActor;
  seoManager: CatalogActor;
  salesManager: CatalogActor;
  supportAgent: CatalogActor;
}

export async function createCatalogActors(
  replica: string,
  owned: () => void,
  key: Buffer,
): Promise<CatalogActors> {
  const guard = disposableGuard(replica, owned);

  guard();

  const mfa = disposableMfa(replica, owned, mfaVault(key, 1));

  async function createActor(slug: CatalogRole): Promise<CatalogActor> {
    guard();

    const role = await Role.findOne({
      slug,
      isSystem: true,
    }).orFail();

    const email = `${randomUUID()}@example.test`;
    const password = randomUUID();
    const passwordHash = await hashPassword(password);
    const now = new Date();

    guard();

    const account = await new User({
      email,
      passwordHash,
      displayName: "Synthetic Catalog Reviewer",
      status: "active",
      emailVerifiedAt: now,
      passwordChangedAt: now,
      roleIds: [role._id],
    }).save();

    const browserToken = randomToken();

    const challenge = await mfa.begin(
      { email, password },
      browserToken,
      randomUUID(),
    );

    assert(challenge?.secret, "Expected an MFA enrollment challenge");

    const code = new TOTP({
      secret: challenge.secret,
    }).generate();

    const result = await mfa.finish(
      {
        id: challenge.id,
        proof: challenge.proof,
        code,
      },
      browserToken,
      "enroll",
      randomUUID(),
    );

    assert(result, "Expected an MFA-verified catalog session");

    guard();

    const actor = await atomic((transaction) =>
      principal(result.issued.token, transaction),
    );

    assert(actor, "Expected an authenticated catalog actor");

    assert.deepEqual(
      [...actor.permissions].sort(),
      [...matrix[slug]].sort(),
      `Unexpected permissions for ${slug}`,
    );

    return {
      userId: String(account._id),
      role: slug,
      token: result.issued.token,
    };
  }

  return {
    reviewer: await createActor("administrator"),
    editor: await createActor("content-editor"),
    otherEditor: await createActor("content-editor"),
    seoManager: await createActor("seo-manager"),
    salesManager: await createActor("sales-manager"),
    supportAgent: await createActor("support-agent"),
  };
}
