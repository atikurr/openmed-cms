
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

async function responsive(page, review, name) {
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });

    for (const width of [
      320, 375, 390, 768, 1024, 1280, 1440, 1920, 2560,
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);

      await page.waitForFunction(
        (mode) =>
          getComputedStyle(document.documentElement).colorScheme === mode,
        colorScheme,
      );

      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );

      if (name === "pages" && width === 390) {
        const toggle = page.getByRole("button", {
          name: "Open navigation",
        });

        await toggle.focus();
        await page.keyboard.press("Enter");

        const drawer = page.getByRole("dialog");

        await drawer
          .getByRole("link", { name: "Pages", exact: true })
          .waitFor();

        await page.keyboard.press("Escape");
        await toggle.and(page.locator(":focus")).waitFor();
      }

      if (width === 390 || width === 1440) {
        await page.screenshot({
          path: review + name + "-" + width + "-" + colorScheme + ".png",
          caret: "initial",
        });
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
}

async function confirm(page, action) {
  await page
    .getByRole("button", {
      name: action === "publish" ? "Publish" : "Unpublish",
      exact: true,
    })
    .click();

  const dialog = page.getByRole("alertdialog");

  await dialog
    .getByRole("button", { name: "Confirm " + action })
    .click();

  await page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: "Page " + action + "ed" })
    .waitFor();
}

async function workflow(page, review) {
  process.send("pages create");

  await page.getByRole("link", { name: "Create page" }).click();

  const editor = page.getByRole("textbox", {
    name: "Page content",
  });

  await editor.waitFor();
  await responsive(page, review, "new-page");

  await page.getByLabel("Page title").fill("Sample draft");
  await page.getByLabel("Slug").fill("sample-draft");

  const form = page.getByRole("main");

  await form
    .getByRole("combobox", { name: "Template" })
    .selectOption("landing");

  await form.getByRole("button", { name: "Save draft" }).click();

  await form
    .getByRole("alert")
    .filter({ hasText: "Enter content" })
    .waitFor();

  await editor.click();

  await editor.evaluate((node) => {
    const clipboardData = new DataTransfer();

    clipboardData.setData("text/html", "<b>Ignored</b>");
    clipboardData.setData("text/plain", "Plain");

    node.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });

  assert.equal(await editor.innerText(), "Plain");

  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Sample copy");

  await editor.locator("strong").waitFor();

  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+i");

  await editor.locator("em").waitFor();

  const toolbar = form.getByRole("group", {
    name: "Text formatting",
  });

  await toolbar
    .getByRole("button", { name: "Clear formatting" })
    .click();

  await editor.locator("strong").waitFor({ state: "detached" });

  await toolbar.getByRole("button", { name: "Undo" }).click();
  await editor.locator("strong").waitFor();

  await toolbar.getByRole("button", { name: "Redo" }).click();
  await editor.locator("strong").waitFor({ state: "detached" });

  await toolbar.getByRole("button", { name: "Undo" }).click();
  await editor.locator("em").waitFor();

  const save = page.getByRole("button", {
    name: "Save draft",
  });

  await save.click();

  await page.waitForURL(/\/pages\/[a-f0-9]{24}\/edit$/);

  process.send("pages edit");

  await editor.getByText("Sample copy").waitFor();

  await page.getByLabel("Page title").fill("Reviewed copy");

  await save.click();

  await page.getByText("Draft saved", { exact: true }).waitFor();

  await page.reload();

  await editor.locator("strong").waitFor();

  assert.equal(
    await form.getByRole("combobox", {
      name: "Template",
    }).inputValue(),
    "landing",
  );

  await responsive(page, review, "page-editor");

  await page.getByRole("link", {
    name: "Preview draft",
  }).click();

  await page.getByRole("article")
    .getByText("Sample copy")
    .waitFor();

  await responsive(page, review, "page-preview");

  await page.getByRole("link", {
    name: "Edit draft",
  }).click();

  process.send("pages publish");

  await page.getByRole("button", {
    name: "Publish",
    exact: true,
  }).click();

  await page.getByRole("alertdialog").waitFor();

  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel" })
    .and(page.locator(":focus"))
    .waitFor();

  await responsive(page, review, "publish");

  await page.keyboard.press("Escape");

  await page.getByRole("alertdialog").waitFor({
    state: "hidden",
  });

  await confirm(page, "publish");

  await page.getByLabel("Page title").fill("Private change");

  await save.click();

  await page.getByText("Draft saved", {
    exact: true,
  }).waitFor();

  const read = () =>
    page.request.get(
      "http://localhost:5000/api/v1/public/pages?path=/sample-draft",
      { maxRedirects: 0 },
    );

  assert.equal(
    (await (await read()).json()).data.title,
    "Reviewed copy",
  );

  await confirm(page, "unpublish");

  assert.equal((await read()).status(), 404);

  process.send("pages workflow passed");
}

async function loadPages(page, origin, empty) {
  // Hold the real GET until the pending state has been observed.
  const endpoint =
    /^http:\/\/localhost:5000\/api\/v1\/admin\/pages\?/;

  let release;

  const gate = new Promise((resolve) => {
    release = resolve;
  });

  // IMPORTANT:
  // The global context route in full-stack.mjs owns the final
  // continue/abort decision. Fall back to that handler instead
  // of continuing the same request twice.
  const hold = async (route) => {
    await gate;
    await route.fallback();
  };

  await page.route(endpoint, hold);

  const list = page
    .getByRole("main")
    .getByRole("region", {
      name: "Pages",
      exact: true,
    });

  const pending = list.getByRole("status", {
    name: "Page list loading",
    exact: true,
  });

  const request = page.waitForRequest(
    (req) =>
      endpoint.test(req.url()) &&
      req.method() === "GET",
  );

  try {
    await page.goto(origin + "/admin/pages");

    await request;

    await pending.waitFor({
      state: "visible",
    });

    assert.equal(
      await pending.innerText(),
      "Loading pages",
    );

    assert.equal(
      await list
        .getByText("No matching records", { exact: true })
        .count(),
      0,
    );
  } finally {
    release();

    await page.unroute(endpoint, hold);
  }

  const response = await (await request).response();

  assert.equal(response?.status(), 200);

  const result = await response.json();

  assert.equal(result.data.length, empty ? 0 : 1);

  await pending.waitFor({
    state: "hidden",
  });

  await list
    .getByRole("table", {
      name: "Site pages",
      exact: true,
    })
    .waitFor();

  if (empty) {
    await list
      .getByText("No matching records", { exact: true })
      .waitFor();
  } else {
    await list
      .getByRole("cell", {
        name: "Private change",
        exact: true,
      })
      .waitFor();
  }

  assert.equal(
    await list.getByRole("alert").count(),
    0,
  );
}

export async function verifyPages(
  page,
  origin,
  slug,
  grants,
  review,
) {
  await mkdir(review, { recursive: true });

  const errors = [];

  page.on("pageerror", () => errors.push("script"));

  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push("console");
    }
  });

  const read = grants.includes("pages.read");

  if (read) {
    const attempts = slug === "super-admin" ? 3 : 1;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      await loadPages(page, origin, slug === "super-admin");

      process.send(
        "page list ready " + slug + " " + attempt,
      );
    }
  } else {
    await page.goto(origin + "/admin/pages");
  }

  await page
    .getByRole("heading", {
      name: read ? "Pages" : "Access denied",
      exact: true,
    })
    .waitFor();

  const api = "http://localhost:5000/api/v1";

  if (!read) {
    const denied = await page.request.get(
      api + "/admin/pages",
      { maxRedirects: 0 },
    );

    assert.equal(denied.status(), 403);

    assert.equal(
      await page.getByRole("table").count(),
      0,
    );

    assert.deepEqual(errors, []);

    return;
  }

  assert.equal(
    await page.getByRole("link", {
      name: "Create page",
    }).count(),
    Number(grants.includes("pages.edit")),
  );

  if (slug === "super-admin") {
    await responsive(page, review, "pages");
    await workflow(page, review);
  } else {
    if (slug === "administrator") {
      await responsive(page, review, "populated-pages");
    }

    const row = page
      .getByRole("row")
      .filter({ hasText: "Private change" });

    await row.waitFor();

    if (!grants.includes("pages.publish")) {
      const href = await row
        .getByRole("link", { name: "Preview" })
        .getAttribute("href");

      const id = href?.match(
        /^\/admin\/pages\/([a-f0-9]{24})\/preview$/,
      )?.[1];

      assert(id);

      const csrf = await page.request.get(
        api + "/auth/csrf",
        {
          headers: { Origin: origin },
          maxRedirects: 0,
        },
      );

      assert.equal(csrf.status(), 200);

      const headers = {
        Origin: origin,
        "X-CSRF-Token": (await csrf.json()).data.csrfToken,
      };

      const denied = await page.request.post(
        api + "/admin/pages/" + id + "/publish",
        {
          headers,
          data: { expectedVersion: 5 },
          maxRedirects: 0,
        },
      );

      assert.equal(denied.status(), 403);

      if (!grants.includes("pages.edit")) {
        const data = {
          title: "Forbidden",
          slug: "forbidden",
          canonicalPath: "/forbidden",
          template: "standard",
          parentId: null,
          content: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Synthetic",
                  },
                ],
              },
            ],
          },
        };

        const create = await page.request.post(
          api + "/admin/pages",
          {
            headers,
            data,
            maxRedirects: 0,
          },
        );

        assert.equal(create.status(), 403);

        const edit = await page.request.patch(
          api + "/admin/pages/" + id,
          {
            headers,
            data: { ...data, expectedVersion: 5 },
            maxRedirects: 0,
          },
        );

        assert.equal(edit.status(), 403);
      }
    }

    if (grants.includes("pages.edit")) {
      await row.getByRole("link", { name: "Edit" }).click();

      await page
        .getByRole("button", { name: "Save draft" })
        .waitFor();

      assert.equal(
        await page
          .getByRole("button", {
            name: "Publish",
            exact: true,
          })
          .count(),
        Number(grants.includes("pages.publish")),
      );
    } else {
      assert.equal(
        await row.getByRole("link", { name: "Edit" }).count(),
        0,
      );

      await page.goto(origin + "/admin/pages/new");

      await page
        .getByRole("heading", { name: "Access denied" })
        .waitFor();
    }
  }

  assert.deepEqual(errors, []);

  if (slug === "administrator") {
    await verifySearchFailure(page.context(), origin);
  }
}

async function verifySearchFailure(context, origin) {
  const tab = await context.newPage();

  const errors = [];

  tab.on("pageerror", () => errors.push("script"));

  tab.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(
        message.text().includes("422") ? "422" : "unexpected",
      );
    }
  });

  try {
    await loadPages(tab, origin, false);

    const list = tab.getByRole("region", {
      name: "Pages",
      exact: true,
    });

    const response = tab.waitForResponse(
      (res) =>
        res.url().startsWith(
          "http://localhost:5000/api/v1/admin/pages?",
        ) &&
        res.url().includes("search="),
    );

    await list
      .getByRole("searchbox")
      .fill("x".repeat(81));

    assert.equal(
      (await response).status(),
      422,
    );

    await list
      .getByRole("alert")
      .filter({ hasText: "Could not load pages" })
      .waitFor();

    assert.equal(
      await list
        .getByText("No matching records", { exact: true })
        .count(),
      0,
    );

    await list.getByRole("searchbox").clear();

    await list
      .getByRole("cell", { name: "Private change" })
      .waitFor();

    assert(
      errors.length <= 1 &&
      errors.every((code) => code === "422"),
    );

    process.send("invalid search 422 and recovery verified");
  } finally {
    await tab.close();
  }
}
