
import { readMaskedPassword } from "../src/modules/auth/password-prompt.js";
import {
  hashPassword,
  passwordInput,
  verifyPassword,
} from "../src/modules/auth/password.js";

async function main(): Promise<void> {
  console.log("OPENMED MASKED PASSWORD DIAGNOSTIC");
  console.log("Use a temporary test password.");
  console.log("Minimum length: 15 characters.");
  console.log("Database changes: NONE\n");

  try {
    const password = await readMaskedPassword();

    console.log("Password input: PASSED");
    console.log("Password confirmation: PASSED");

    if (!passwordInput.safeParse(password).success) {
      console.error("FAILED: Password policy validation.");
      process.exitCode = 1;
      return;
    }

    console.log("Password validation: PASSED");

    const encoded = await hashPassword(password);

    console.log("Argon2id hashing: PASSED");

    if (!(await verifyPassword(encoded, password))) {
      console.error("FAILED: Password verification.");
      process.exitCode = 1;
      return;
    }

    console.log("Password verification: PASSED");
    console.log("Database changes: NONE");
    console.log("Diagnostic: SUCCESS");
  } catch (error) {
    const allowedMessages = [
      "Interactive terminal required",
      "Password input cancelled",
      "Password must contain at least 15 characters",
      "Passwords do not match",
    ];

    if (
      error instanceof Error &&
      allowedMessages.includes(error.message)
    ) {
      console.error(`FAILED: ${error.message}`);
    } else {
      console.error("FAILED: Password diagnostic operation.");
    }

    process.exitCode = 1;
  } finally {
    process.stdin.pause();
  }
}

await main();
