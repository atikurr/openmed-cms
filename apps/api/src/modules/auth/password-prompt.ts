
import { emitKeypressEvents } from "node:readline";

import { validToken } from "./auth.tokens.js";

function maskedInput(label: string): Promise<string> {
  const input = process.stdin;
  const output = process.stdout;

  if (!input.isTTY || !output.isTTY) {
    return Promise.reject(
      new Error("Interactive terminal required"),
    );
  }

  return new Promise<string>((resolve, reject) => {
    const characters: string[] = [];
    const previousRawMode = input.isRaw;
    const wasPaused = input.isPaused();

    emitKeypressEvents(input);

    function cleanup(): void {
      characters.length = 0;

      input.removeListener("keypress", onKeypress);
      input.setRawMode(previousRawMode);

      if (wasPaused) {
        input.pause();
      }

      output.write("\n");
    }

    function onKeypress(
      character: string | undefined,
      key: {
        name?: string;
        ctrl?: boolean;
        meta?: boolean;
      } = {},
    ): void {
      if (key.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Secure input cancelled"));
        return;
      }

      if (
        key.name === "return" ||
        key.name === "enter"
      ) {
        const value = characters.join("");

        cleanup();
        resolve(value);
        return;
      }

      if (key.name === "backspace") {
        if (characters.length > 0) {
          characters.pop();
          output.write("\b \b");
        }

        return;
      }

      if (
        !character ||
        key.ctrl ||
        key.meta ||
        /[\p{Cc}\p{Cf}]/u.test(character)
      ) {
        return;
      }

      for (const value of character) {
        if (characters.length >= 128) {
          break;
        }

        characters.push(value);
        output.write("*");
      }
    }

    output.write(label);
    input.setRawMode(true);
    input.on("keypress", onKeypress);
    input.resume();
  });
}

export async function readMaskedPassword(): Promise<string> {
  const password = await maskedInput("Password: ");

  if (Array.from(password).length < 15) {
    throw new Error(
      "Password must contain at least 15 characters",
    );
  }

  const confirmation = await maskedInput(
    "Repeat password: ",
  );

  if (password !== confirmation) {
    throw new Error("Passwords do not match");
  }

  return password;
}

export async function readExistingPassword(): Promise<string> {
  const password = await maskedInput(
    "Current password: ",
  );

  if (
    Array.from(password).length < 15 ||
    Array.from(password).length > 128
  ) {
    throw new Error("Invalid password input");
  }

  return password;
}

export async function readVerificationToken(): Promise<string> {
  const token = await maskedInput(
    "Email verification token: ",
  );

  if (!validToken(token)) {
    throw new Error("Invalid verification token");
  }

  return token;
}

export async function readTotpCode(): Promise<string> {
  const code = await maskedInput(
    "Authenticator code: ",
  );

  if (!/^[0-9]{6}$/.test(code)) {
    throw new Error("Invalid authenticator code");
  }

  return code;
}
