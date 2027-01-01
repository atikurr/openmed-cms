
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";

import { chromium } from "playwright-core";
import { verifyPages } from "./pages.mjs";
import { verifyRoles, verifyProfile, review } from "./roles.mjs";

assert(process.send && process.env.OPENMED_DISPOSABLE_UI === "1");

const receive = once(process, "message");

const { TOTP } = createRequire(
  new URL("../../api/package.json", import.meta.url),
)("otpauth");

const { default: next } = await import("next");

const nextApp = next({
  dev: true,
  hostname: "localhost",
  port: 3000,
  dir: process.cwd(),
});

const server = createServer(nextApp.getRequestHandler());
const origin = "http://localhost:3000";

let browser;

const report = (label) => process.send(label);

const widths = [320, 375, 390, 768, 1024, 1280, 1440, 1920, 2560];

async function responsive(page) {
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });

    await page.waitForFunction(
      (mode) =>
        getComputedStyle(document.documentElement).colorScheme === mode,
      colorScheme,
    );

    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });

      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => resolve()),
          ),
      );

      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
}

async function lifecycle(page, credentials) {
  const button = (name) =>
    page.getByRole("button", { name, exact: true });

  const open = (path) => page.goto(origin + "/admin/" + path);

  const at = async (path) => {
    report("waiting " + path.replaceAll("/", " "));

    await page.waitForURL(origin + "/admin/" + path, {
      timeout: 18000,
    });
  };

  const heading = (name) =>
    page.getByRole("heading", { name, exact: true }).waitFor();

  async function password(value) {
    await page.locator('form button[type="submit"]:enabled').waitFor();

    await page.locator('[name="email"]').fill(credentials.email);
    await page.locator('[name="password"]').fill(value);

    await button("Sign in").click();
  }

  async function verify(code) {
    await page.locator('[name="code"]').fill(code);
    await button("Verify").click();
  }

  async function confirm(name) {
    await button(name).click();

    await page.getByRole("alertdialog").waitFor();

    await responsive(page);

    await button("Confirm").click();
  }

  report("anonymous guard");

  // Only this first visit compiles the protected tree in a fresh Next copy.
  const started = Date.now();

  await page.goto(
    origin + "/admin/dashboard?next=https://example.invalid/",
    { timeout: 120000 },
  );

  report("first navigation ms " + (Date.now() - started));

  await at("login");
  await heading("Sign in");
  await responsive(page);

  await page.locator('form button[type="submit"]:enabled').waitFor();

  await password("short");
  await page.getByText(/Enter a valid email/).waitFor();

  await password(credentials.password + "x");
  await page.getByText(/Sign-in failed/).waitFor();

  report("password");

  await password(credentials.password);
  await at("mfa/enroll");
  await heading("Set up your authenticator");

  const denied = await page.context().newPage();

  await denied.goto(origin + "/admin/dashboard");
  await denied.waitForURL(origin + "/admin/login");
  await denied.close();

  report("guarded challenge");

  await responsive(page);

  const secret = await page.locator("details code").textContent();

  assert(secret);

  const totp = new TOTP({ secret });

  await verify(totp.generate());

  await heading("Save your recovery codes");

  const recovery = await page.locator("li code").first().textContent();
  const spare = await page.locator("li code").nth(1).textContent();

  assert(recovery);

  await button("I saved my codes").click();

  await at("dashboard");

  report("session issued");

  await heading("Dashboard");
  await responsive(page);

  await page.waitForFunction(
    () => document.querySelectorAll("article strong").length === 10,
  );

  assert.equal(
    await page.locator("article strong").filter({ hasText: /^0$/ }).count(),
    10,
  );

  assert.equal(
    await page.getByText("Unavailable", { exact: true }).count(),
    6,
  );

  report("enrolled dashboard");

  if (credentials.pages) {
    const operator = credentials.fixtures.find(
      (item) => item.slug === "super-admin",
    );

    await verifyPages(
      page,
      origin,
      operator.slug,
      operator.expected,
      review,
    );

    await open("security");
    await confirm("Log out");
    await at("login");

    return;
  }

  await page.getByText("View profile").click();
  await heading("Profile");

  await verifyProfile(page, "super-admin");
  await responsive(page);

  await page.getByText("Manage sessions").click();
  await heading("Account security");

  await page
    .getByRole("cell", { name: "Current", exact: true })
    .waitFor();

  await responsive(page);

  const sort = button("Session ↕");

  await sort.focus();
  await page.keyboard.press("Enter");

  await page.locator('th[aria-sort="ascending"]').waitFor();

  await page.getByRole("searchbox").fill("nobody");
  await page.getByText("No matching records").waitFor();

  await page.getByRole("searchbox").clear();

  await page.getByRole("combobox").selectOption("Other");
  await page.getByText("No matching records").waitFor();

  await page.getByRole("combobox").selectOption("");

  const status = await page.evaluate(
    async () =>
      (
        await fetch("http://localhost:5000/api/v1/auth/logout", {
          method: "POST",
          credentials: "include",
          headers: { "X-CSRF-Token": "invalid" },
        })
      ).status,
  );

  assert.equal(status, 403);

  report("profile table csrf");

  const otherTab = await page.context().newPage();

  await otherTab.goto(origin + "/admin/profile");

  await otherTab
    .getByRole("heading", { name: "Profile", exact: true })
    .waitFor();

  await otherTab.waitForLoadState("networkidle");

  await confirm("Log out");

  await otherTab.waitForURL(origin + "/admin/login?expired=1");

  await otherTab.close();

  await at("login");

  await page.goBack();

  await page.waitForURL(
    (url) => url.pathname === "/admin/login",
  );

  await open("dashboard");
  await at("login");

  await password(credentials.password);
  await at("mfa");

  await responsive(page);

  await verify(
    totp.generate({ timestamp: Date.now() + 30000 }),
  );

  await at("dashboard");

  await open("security");

  await page.getByRole("cell", { name: "Current" }).waitFor();

  await confirm("Revoke");
  await at("login");

  await open("profile");
  await at("login");

  report("totp and revoke");

  async function verifyRecovery(index) {
    await password(credentials.password);
    await at("mfa");

    await button("Use recovery code").click();

    await verify(index);

    await at("dashboard");
  }

  await verifyRecovery(recovery);

  await open("security");
  await confirm("Log out everywhere");

  await at("login");

  report("recovery and logout all");

  // Use a distinct one-time recovery code to test session expiry.
  return spare;
}

try {
  const [credentials] = await receive;

  await nextApp.prepare();

  server.listen(3000, "127.0.0.1");

  await once(server, "listening");

  browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--host-resolver-rules=MAP localhost 127.0.0.1"],
  });

  const context = await browser.newContext({
    reducedMotion: "reduce",
  });

  const page = await context.newPage();

  page.setDefaultTimeout(24000);
  page.setDefaultNavigationTimeout(50000);

  page.on("response", (response) => {
    if (response.url().startsWith("http://localhost:5000/")) {
      report(
        "api " +
          response.request().method() +
          " " +
          response.status(),
      );
    }
  });

  // Allow only the isolated test web and API origins.
  // fallback() permits subsequent matching route handlers.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());

    if (![origin, "http://localhost:5000"].includes(url.origin)) {
      return route.abort();
    }

    return route.fallback();
  });

  if (credentials.catalog) {
    await verifyRoles(
      browser,
      credentials.fixtures,
      origin,
      false,
      credentials.catalog,
    );
  } else {
    const spare = await lifecycle(page, credentials);

    if (!credentials.pages) {
      await page
        .locator('form button[type="submit"]:enabled')
        .waitFor();

      await page.locator('[name="email"]').fill(credentials.email);

      await page
        .locator('[name="password"]')
        .fill(credentials.password);

      await page
        .getByRole("button", {
          name: "Sign in",
          exact: true,
        })
        .click();

      await page.waitForURL(origin + "/admin/mfa");

      await page
        .getByRole("button", { name: "Use recovery code" })
        .click();

      await page.locator('[name="code"]').fill(spare);

      await page
        .getByRole("button", {
          name: "Verify",
          exact: true,
        })
        .click();

      await page.waitForURL(origin + "/admin/dashboard");

      await page
        .getByRole("heading", {
          name: "Dashboard",
          exact: true,
        })
        .waitFor();

      // Wait for the dashboard summary before expiring the session.
      await page.waitForFunction(
        () => document.querySelectorAll("article strong").length === 10,
      );

      const expired = once(process, "message");

      report("expire");

      await expired;

      await page.goto(origin + "/admin/security");

      await page.waitForURL(origin + "/admin/login?expired=1");

      await page
        .getByText(/security check expired/)
        .waitFor();
    }

    await verifyRoles(
      browser,
      credentials.fixtures,
      origin,
      credentials.pages,
    );
  }

  report("complete");
} catch (error) {
  const catalogLine = error.stack?.match(/catalog.mjs:(\d+)/)?.[1];

  if (catalogLine) report("catalog line " + catalogLine);

  const roleLine = error.stack?.match(/roles.mjs:(\d+)/)?.[1];

  if (roleLine) report("roles line " + roleLine);

  const pagesLine = error.stack?.match(/pages.mjs:(\d+)/)?.[1];

  if (pagesLine) report("pages line " + pagesLine);

  if (error.message.includes("strict mode")) {
    report("ambiguous locator");
  }

  if (error.message.includes("Timeout")) {
    report("timeout");
  }

  if (error.message.includes("disabled")) {
    report("disabled");
  }

  const line =
    error.stack?.match(/full-stack.mjs:(\d+)/)?.[1] ?? "unknown";

  if (error.stack) {
    report(
      "trace " +
        [...error.stack.matchAll(/full-stack.mjs:(\d+)/g)]
          .map((match) => match[1])
          .join(" "),
    );
  }

  report(
    "failed line " +
      line +
      " " +
      error.name +
      " " +
      (
        error.message
          .match(/net::(ERR_[A-Z_]+)/)?.[1]
          ?.replaceAll("_", " ") ?? ""
      ),
  );

  process.exitCode = 1;
} finally {
  await browser?.close();

  server.close();
  server.closeAllConnections();

  await nextApp.close();
}

process.exit(process.exitCode ?? 0);
