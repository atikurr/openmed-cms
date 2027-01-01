
const fs = require("node:fs");
const path = require("node:path");

const file = path.resolve(
  "apps/api/src/modules/content/catalog.ts",
);

const original = fs.readFileSync(file, "utf8");

const eol = original.includes("\r\n")
  ? "\r\n"
  : "\n";

let source = original.replace(/\r\n/g, "\n");

const oldImport =
  'import { eligibleAccount, lockAccount } from "../auth/session.repository.js";';

const newImport = `import {
  eligibleAccount,
  lockAccount,
  productionAccountFilter,
} from "../auth/session.repository.js";

import { productionAuthConfig } from "../auth/production.config.js";`;

if (source.split(oldImport).length !== 2) {
  throw new Error(
    "Expected original import not found. No changes made.",
  );
}

source = source.replace(oldImport, newImport);

const start = source.indexOf(
  "async function eligiblePrincipal(",
);

const end = source.indexOf(
  "async function requireAssignmentTarget(",
);

if (start < 0 || end <= start) {
  throw new Error(
    "Expected function not found. No changes made.",
  );
}

const updatedFunction = `async function eligiblePrincipal(
  userId: Types.ObjectId,
  session: ClientSession,
): Promise<Principal | null> {
  const environment = process.env.NODE_ENV;

  const isTest = environment === "test";

  const isDevelopment =
    environment === "development" &&
    process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  const isProduction =
    environment === "production";

  if (!isTest && !isDevelopment && !isProduction) {
    return null;
  }

  if (isProduction) {
    productionAuthConfig().guard();
  }

  const accountFilter = isDevelopment
    ? developmentAccountFilter()
    : isProduction
      ? productionAccountFilter()
      : {
          ...eligibleAccount(),
          email: /@example\\.test$/,
        };

  const user = await User.findOne({
    ...accountFilter,
    _id: userId,
  })
    .session(session)
    .maxTimeMS(2000);

  if (!user) {
    return null;
  }

  const enrolled = await MfaCredential.exists({
    userId,
    state: "verified",
  })
    .session(session)
    .maxTimeMS(2000);

  if (!enrolled) {
    return null;
  }

  const rights = await resolveRoles(
    user.roleIds,
    session,
  );

  if (!rights) {
    return null;
  }

  return {
    ...rights,
    id: String(user._id),
    recent: false,
  };
}

`;

source =
  source.slice(0, start) +
  updatedFunction +
  source.slice(end);

if (!source.includes("export function catalogRoutes(")) {
  throw new Error(
    "Catalog routes missing. No changes made.",
  );
}

if (!source.includes("return router;")) {
  throw new Error(
    "Catalog router missing. No changes made.",
  );
}

fs.writeFileSync(
  file,
  source.replace(/\n/g, eol),
  "utf8",
);

console.log(
  "SUCCESS: catalog.ts updated.",
);

console.log(
  "Production account eligibility integrated.",
);

console.log(
  "Existing catalog workflow preserved.",
);
