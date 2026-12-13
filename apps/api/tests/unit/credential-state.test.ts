import { randomUUID } from "node:crypto";

import { Types } from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";

import { lookupCredential } from "../../src/modules/auth/auth.repository.js";
import { User } from "../../src/modules/auth/identity.model.js";
import { prepareAdministrator } from "../../src/modules/auth/provisioning.js";

const activeAccount = {
  _id: new Types.ObjectId(),
  status: "active",
  emailVerifiedAt: new Date(),
  passwordChangedAt: new Date(),
  credentialVersion: 1,
};

const ineligibleStates = [
  { status: "disabled" },
  { status: "suspended" },
  { status: "unknown" },
  { credentialVersion: 0 },
  { emailVerifiedAt: undefined },
  { passwordChangedAt: undefined },
];

afterEach(() => vi.restoreAllMocks());

describe("Credential state", () => {
  it.each(ineligibleStates)("denies an ineligible record %#", async (patch) => {
    const account = User.hydrate({ ...activeAccount, ...patch });
    const query = User.findOne();
    vi.spyOn(query, "exec").mockResolvedValue(account);
    vi.spyOn(User, "findOne").mockReturnValue(query);
    const credential = await lookupCredential("account@example.test");
    expect(credential?.active).toBe(false);
  });

  it("rejects provisioning outside the disposable runner", async () => {
    const ownership = vi.fn();
    const request = {
      requestId: randomUUID(),
      displayName: "Offline fixture",
      email: "offline@example.test",
      password: randomUUID(),
      role: "super-admin",
      activate: false,
      authorization: "disposable-only",
    };
    await expect(
      prepareAdministrator(request, "isolated-" + randomUUID(), ownership),
    ).rejects.toThrow(/target/);
    expect(ownership).not.toHaveBeenCalled();
  });
});
