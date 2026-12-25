import { User } from "./identity.model.js";
import { developmentAccountFilter } from "./development.account.js";

export async function lookupCredential(email: string) {
  const account = await User.findOne({ email })
    .select(
      "_id status emailVerifiedAt passwordChangedAt +passwordHash +credentialVersion",
    )
    .exec();

  if (!account) {
    return null;
  }

  const development =
    process.env.NODE_ENV === "development" &&
    process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  const verified = development
    ? Boolean(
        await User.exists({
          ...developmentAccountFilter(),
          _id: account._id,
          credentialVersion: account.credentialVersion,
        }),
      )
    : Boolean(account.emailVerifiedAt);

  return {
    id: account._id,
    hash: account.passwordHash,
    version: account.credentialVersion,
    active:
      account.status === "active" &&
      verified &&
      Boolean(account.passwordChangedAt) &&
      Number.isSafeInteger(account.credentialVersion) &&
      account.credentialVersion > 0,
  };
}
