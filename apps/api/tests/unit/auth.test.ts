import mongoose, { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import {
  User,
  Permission,
  Role,
} from "../../src/modules/auth/identity.model.js";
import {
  MfaCredential,
  PasswordReset,
  Session,
} from "../../src/modules/auth/credential.model.js";
import {
  LoginHistory,
  AuditLog,
} from "../../src/modules/auth/history.model.js";
import {
  profileInput,
  profileOutput,
  systemRoles,
} from "../../src/modules/auth/auth.validation.js";

const userId = new Types.ObjectId();
const passwordHash =
  "$argon2id$v=19$m=65536,t=3,p=1$" + "A".repeat(22) + "$" + "B".repeat(43);
const user = {
  displayName: " Sample ",
  email: " SAMPLE@Example.test ",
  passwordHash,
};
const createdAt = new Date(1000);
const tokenHash = "a".repeat(64);
const token = { userId, tokenHash, createdAt };
const session = {
  ...token,
  lastActivityAt: new Date(2000),
  idleExpiresAt: new Date(3000),
  absoluteExpiresAt: new Date(4000),
  credentialVersion: 1,
};
const reset = { ...token, expiresAt: new Date(3000) };
const encryptedTotp = {
  algorithm: "AES-256-GCM",
  keyVersion: 1,
  ciphertext: Buffer.alloc(20, 1).toString("base64url"),
  nonce: Buffer.alloc(12, 2).toString("base64url"),
  tag: Buffer.alloc(16, 3).toString("base64url"),
};
const mfa = {
  userId,
  encryptedTotp,
  state: "verified",
  verifiedAt: createdAt,
  recoveryCodes: [{ codeHash: passwordHash, consumedAt: new Date(2000) }],
};
const requestId = "b8fb177b-75ff-411a-bd77-69eff619bac9";
const audit = {
  requestId,
  actorId: userId,
  outcome: "success",
  action: "pages.publish",
  resourceType: "pages",
  resourceId: new Types.ObjectId(),
  metadata: { channel: "admin", reason: "user_request" },
};

it("registers offline with no automatic DDL or connection", () => {
  expect(mongoose.connect).not.toHaveBeenCalled();
  expect(mongoose.connection.readyState).toBe(0);
  for (const model of [
    User,
    Role,
    Permission,
    Session,
    PasswordReset,
    MfaCredential,
    LoginHistory,
    AuditLog,
  ]) {
    expect(model.schema.options).toMatchObject({
      autoCreate: false,
      autoIndex: false,
      strict: "throw",
    });
  }
});

it("normalizes identity and defaults to no access", async () => {
  const doc = new User(user);
  await doc.validate();
  expect(doc.email).toBe("sample@example.test");
  expect(doc.status).toBe("disabled");
  expect(doc.roleIds).toHaveLength(0);
  expect(
    profileOutput.parse({ ...user, id: String(userId), status: "active" }),
  ).toEqual({ displayName: "Sample", id: String(userId) });
  expect(() => new User({ ...user, password: "invalid" })).toThrow();
});

it.each([
  { email: "bad" },
  { passwordHash: undefined },
  { passwordHash: "plaintext" },
  { displayName: " " },
  { displayName: "a".repeat(101) },
  { status: "unlocked" },
  { roleIds: [null] },
  { roleIds: ["bad"] },
  { roleIds: [userId, userId] },
  { credentialVersion: 0 },
])("rejects invalid user %#", async (patch) => {
  await expect(new User({ ...user, ...patch }).validate()).rejects.toThrow();
});

it.each([
  "email",
  "passwordHash",
  "roleIds",
  "credentialVersion",
  "status",
  "emailVerifiedAt",
  "extra",
])("rejects profile assignment to %s", (key) => {
  expect(
    profileInput.safeParse({ displayName: "Test", [key]: true }).success,
  ).toBe(false);
});

it("allows custom roles and reserves all six system definitions", async () => {
  expect(Object.keys(systemRoles)).toHaveLength(6);
  for (const [slug, name] of Object.entries(systemRoles)) {
    await new Role({ name, slug, isSystem: true }).validate();
    await expect(new Role({ name, slug }).validate()).rejects.toThrow();
  }
  await new Role({
    name: "Review",
    slug: "page-review",
    permissionIds: [userId],
  }).validate();
  await expect(
    new Role({ name: "Test", slug: "Bad Role" }).validate(),
  ).rejects.toThrow();
  await expect(
    new Role({ name: "Test", slug: "test", permissionIds: ["bad"] }).validate(),
  ).rejects.toThrow();
  await new Permission({ key: "landing_pages.edit" }).validate();
  for (const key of ["read", "pages.*", "pages.read.all", "Pages.Edit"]) {
    await expect(new Permission({ key }).validate()).rejects.toThrow();
  }
});

it("validates token lifetimes and MFA storage formats", async () => {
  await new Session(session).validate();
  await new PasswordReset(reset).validate();
  await new MfaCredential(mfa).validate();
  await new MfaCredential({ userId, encryptedTotp }).validate();
});

it.each([
  { userId: "bad" },
  { tokenHash: "raw" },
  { credentialVersion: undefined },
  { lastActivityAt: new Date(0) },
  { idleExpiresAt: new Date(2000) },
  { absoluteExpiresAt: new Date(2500) },
  { revokedAt: createdAt },
  { idleExpiresAt: undefined },
])("rejects invalid session %#", async (patch) => {
  await expect(
    new Session({ ...session, ...patch }).validate(),
  ).rejects.toThrow();
});

it.each([
  { tokenHash: "raw" },
  { expiresAt: createdAt },
  { consumedAt: reset.expiresAt },
  { consumedAt: new Date(0) },
  { expiresAt: undefined },
])("rejects invalid reset %#", async (patch) => {
  await expect(
    new PasswordReset({ ...reset, ...patch }).validate(),
  ).rejects.toThrow();
});

it.each([
  { verifiedAt: undefined },
  { state: "pending" },
  { encryptedTotp: undefined },
  { encryptedTotp: { ...encryptedTotp, ciphertext: "raw" } },
  { encryptedTotp: { ...encryptedTotp, keyVersion: 0 } },
  { recoveryCodes: [{ codeHash: "raw" }] },
  { recoveryCodes: [...mfa.recoveryCodes, ...mfa.recoveryCodes] },
  { recoveryCodes: [{ codeHash: passwordHash, consumedAt: new Date(0) }] },
])("rejects invalid MFA %#", async (patch) => {
  await expect(
    new MfaCredential({ ...mfa, ...patch }).validate(),
  ).rejects.toThrow();
});

it("excludes secrets from default selection and document serialization", () => {
  for (const [doc, fields] of [
    [new User(user), ["passwordHash", "credentialVersion"]],
    [new Session(session), ["tokenHash", "credentialVersion"]],
    [new PasswordReset(reset), ["tokenHash"]],
    [new MfaCredential(mfa), ["recoveryCodes", "encryptedTotp"]],
  ] as const) {
    for (const field of fields) {
      expect(doc.schema.path(field).options.select).toBe(false);
      expect(doc.toObject()).not.toHaveProperty(field);
      expect(JSON.stringify(doc)).not.toContain(field);
    }
  }
  const doc = new MfaCredential(mfa);
  expect(JSON.stringify(doc.encryptedTotp)).toBe("{}");
  expect(JSON.stringify(doc.recoveryCodes?.[0])).toBe("{}");
});

it("forces a safe lean projection before the mocked driver call", async () => {
  const spy = vi.spyOn(User.collection, "findOne").mockResolvedValue(null);
  try {
    const query = User.findOne().schemaLevelProjections(false).lean();
    await query.exec();
    expect(query.projection()).toMatchObject({ displayName: 1 });
    expect(query.projection()).not.toHaveProperty("passwordHash");
    await expect(
      User.findOne().select("+passwordHash").lean().exec(),
    ).rejects.toThrow(/Unsafe/);
    await expect(
      User.findOne().select({ displayName: "$passwordHash" }).lean().exec(),
    ).rejects.toThrow(/Unsafe/);
    await expect(
      User.findOne().select({ displayName: "$passwordHash" }).exec(),
    ).rejects.toThrow(/Unsafe/);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

it("rejects credential projection and aggregation bypasses", async () => {
  await expect(
    Session.find().select("tokenHash").lean().exec(),
  ).rejects.toThrow(/Unsafe/);
  await expect(
    MfaCredential.find().select("recoveryCodes.codeHash").lean().exec(),
  ).rejects.toThrow(/Unsafe/);
  await expect(
    PasswordReset.aggregate([{ $match: {} }]).exec(),
  ).rejects.toThrow(/disabled/);
});

it("limits login details and associates successful logins with a user", async () => {
  await new LoginHistory({
    requestId,
    outcome: "failure",
    failureCategory: "credentials",
  }).validate();
  await new LoginHistory({
    requestId,
    userId,
    outcome: "success",
    deviceClass: "tablet",
  }).validate();
  for (const patch of [
    {},
    { userId, failureCategory: "account" },
    { userId, requestId: "bad" },
    { outcome: "failure", failureCategory: "raw error" },
  ]) {
    await expect(
      new LoginHistory({ requestId, outcome: "success", ...patch }).validate(),
    ).rejects.toThrow();
  }
});

it("limits audit metadata, validates references and blocks edits", async () => {
  await new AuditLog(audit).validate();
  for (const patch of [
    { metadata: { reason: "raw" } },
    { metadata: { headers: {} } },
    { action: "roles.edit" },
    { resourceId: "bad" },
    { requestId: undefined },
  ]) {
    await expect(async () =>
      new AuditLog({ ...audit, ...patch }).validate(),
    ).rejects.toThrow();
  }
  await expect(
    AuditLog.hydrate({ ...audit, createdAt }).save(),
  ).rejects.toThrow(/append-only/);
  await expect(
    LoginHistory.updateOne({}, { outcome: "failure" }).exec(),
  ).rejects.toThrow(/append-only/);
});

it("declares unique, TTL and lookup indexes without building them", () => {
  for (const [schema, key] of [
    [User.schema, "email"],
    [Role.schema, "slug"],
    [Permission.schema, "key"],
    [Session.schema, "tokenHash"],
    [PasswordReset.schema, "tokenHash"],
    [MfaCredential.schema, "userId"],
  ] as const) {
    expect(schema.indexes()).toContainEqual([
      { [key]: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  }
  for (const [schema, key] of [
    [Session.schema, "absoluteExpiresAt"],
    [PasswordReset.schema, "expiresAt"],
  ] as const) {
    expect(schema.indexes()).toContainEqual([
      { [key]: 1 },
      expect.objectContaining({ expireAfterSeconds: 0 }),
    ]);
  }
  expect(Session.schema.indexes().map(([fields]) => fields)).toContainEqual({
    userId: 1,
    revokedAt: 1,
    idleExpiresAt: 1,
  });
  expect(AuditLog.schema.indexes().map(([fields]) => fields)).toContainEqual({
    resourceType: 1,
    resourceId: 1,
    createdAt: -1,
  });
});

it("blocks unchecked authentication writes before the driver", async () => {
  const driver = vi
    .spyOn(User.collection, "updateOne")
    .mockImplementation(async () => {
      throw new Error("Unexpected driver call");
    });
  try {
    const patch = { passwordHash: "invalid" };
    await expect(User.updateOne({}, patch).exec()).rejects.toThrow(
      /validated document/,
    );
    expect(driver).not.toHaveBeenCalled();
    await expect(
      new User(patch).save({ validateBeforeSave: false }),
    ).rejects.toThrow(/validated document/);
    await expect(User.bulkWrite([])).rejects.toThrow(/validated document/);
    await expect(User.insertMany([], { lean: true })).rejects.toThrow(
      /validated document/,
    );
    await expect(
      Session.updateMany({}, { tokenHash: "invalid" }).exec(),
    ).rejects.toThrow(/validated document/);
    await expect(
      PasswordReset.findOneAndUpdate({}, { tokenHash: "invalid" }).exec(),
    ).rejects.toThrow(/validated document/);
    await expect(MfaCredential.replaceOne({}, {}).exec()).rejects.toThrow(
      /validated document/,
    );
    await expect(User.distinct("passwordHash").exec()).rejects.toThrow(
      /disabled/,
    );
  } finally {
    driver.mockRestore();
  }
});
