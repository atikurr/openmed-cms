import { User } from "./identity.model.js";

// Keep the explicit credential projection confined to this internal read.
export async function lookupCredential(email: string) {
  const account = await User.findOne({ email })
    .select(
      "_id status emailVerifiedAt passwordChangedAt +passwordHash +credentialVersion",
    )
    .exec();
  if (!account) return null;
  return {
    id: account._id,
    hash: account.passwordHash,
    version: account.credentialVersion,
    active:
      account.status === "active" &&
      Boolean(account.emailVerifiedAt) &&
      Boolean(account.passwordChangedAt) &&
      Number.isSafeInteger(account.credentialVersion) &&
      account.credentialVersion > 0,
  };
}
