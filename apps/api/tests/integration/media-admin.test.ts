import { createHash, randomUUID } from "node:crypto";

import express from "express";

import { Types } from "mongoose";

import request from "supertest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "../../src/errors/app.error.js";

import { requestIdMiddleware } from "../../src/middlewares/request-id.middleware.js";

import { contentTypeMiddleware } from "../../src/middlewares/content-type.middleware.js";

import { errorMiddleware } from "../../src/middlewares/error.middleware.js";

import { AuditLog } from "../../src/modules/auth/history.model.js";

import type { Principal } from "../../src/modules/auth/permissions.js";

import { Media } from "../../src/modules/content/content.model.js";

import {
  listAdminMedia,
  listPendingAdminMedia,
  uploadAdminMedia,
  updateAdminMedia,
  recoverAdminMedia,
} from "../../src/modules/media/media.admin.service.js";

import { mediaRoutes } from "../../src/modules/media/media.routes.js";

import {
  MEDIA_UPLOAD_LIMITS,
  uploadPublicImage,
  validatePublicImageUpload,
} from "../../src/modules/media/media.upload.service.js";

import { recoverPublicImage } from "../../src/modules/media/media.recovery.service.js";

import type { RequestHandler } from "express";

/* =========================================================
   ISOLATED ADMIN SERVICES

   Keep the real authorization policy and request schemas.
   Mock database-facing operations for HTTP route tests.
========================================================= */

vi.mock(
  "../../src/modules/media/media.admin.service.js",

  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../../src/modules/media/media.admin.service.js")
      >();

    return {
      ...actual,

      listAdminMedia: vi.fn(),

      listPendingAdminMedia: vi.fn(),

      uploadAdminMedia: vi.fn(),

      updateAdminMedia: vi.fn(),

      recoverAdminMedia: vi.fn(),
    };
  },
);

/* =========================================================
   TEST FIXTURES
========================================================= */

const base = "/api/v1/admin/media";

const mediaId = "507f1f77bcf86cd799439011";

const actorId = "507f1f77bcf86cd799439012";

const publicId = `openmed/media/${mediaId}`;

const csrfToken = "synthetic-csrf-fixture";

const cloudName = "openmed-regression";

const apiKey = "123456789012345";

const apiSecret = "SYNTHETIC_MEDIA_SECRET_937";

const administrator: Principal = {
  id: actorId,

  roles: ["administrator"],

  permissions: ["media.manage"],

  recent: true,
};

const editor: Principal = {
  ...administrator,

  roles: ["content-editor"],
};

const support: Principal = {
  ...administrator,

  roles: ["support-agent"],

  permissions: ["leads.read"],
};

/* =========================================================
   SYNTHETIC IMAGE SIGNATURE

   This is a test fixture, not a complete PNG image.
   No real image decoding or provider upload occurs.
========================================================= */

const png = Buffer.alloc(24);

Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);

/* =========================================================
   APPROVED RESPONSE FIXTURES
========================================================= */

const image = {
  url:
    `https://res.cloudinary.com/${cloudName}` +
    `/image/upload/v1700000000/${publicId}.png`,

  alt: null,

  caption: null,

  width: 100,

  height: 100,
};

const media = {
  id: mediaId,

  revision: 1,

  image,
};

const providerAsset = {
  asset_id: "synthetic_asset_937",

  public_id: publicId,

  version: 1700000000,

  type: "upload",

  resource_type: "image",

  format: "png",

  bytes: png.length,

  width: 100,

  height: 100,
};

/* =========================================================
   BLOCK REAL PROVIDER NETWORK ACCESS
========================================================= */

const providerFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv(
    "CLOUDINARY_CLOUD_NAME",

    cloudName,
  );

  vi.stubEnv(
    "CLOUDINARY_API_KEY",

    apiKey,
  );

  vi.stubEnv(
    "CLOUDINARY_API_SECRET",

    apiSecret,
  );

  providerFetch.mockReset();

  providerFetch.mockRejectedValue(new Error("Unexpected provider request."));

  vi.stubGlobal(
    "fetch",

    providerFetch,
  );

  vi.mocked(listAdminMedia).mockResolvedValue({
    total: 1,

    rows: [media],
  });

  vi.mocked(listPendingAdminMedia).mockResolvedValue({
    total: 0,

    rows: [],
  });

  vi.mocked(uploadAdminMedia).mockResolvedValue(media);

  vi.mocked(updateAdminMedia).mockResolvedValue({
    ...media,

    revision: 2,

    image: {
      ...image,

      alt: "Medical equipment",
    },
  });

  vi.mocked(recoverAdminMedia).mockResolvedValue(media);
});

afterEach(() => {
  vi.unstubAllEnvs();

  vi.unstubAllGlobals();

  vi.clearAllMocks();
});

/* =========================================================
   ISOLATED HTTP APPLICATION

   Authentication and CSRF are simulated only here.
   Production middleware is not modified.
========================================================= */

function harness(actor?: Principal) {
  const authenticate: RequestHandler = (_req, res, next) => {
    if (!actor) {
      throw new AppError("Authentication required.", {
        statusCode: 401,

        code: "AUTHENTICATION_REQUIRED",
      });
    }

    res.locals.actor = actor;

    next();
  };

  const csrf: RequestHandler = (req, _res, next) => {
    if (req.get("X-CSRF-Token") !== csrfToken) {
      throw new AppError("Request denied.", {
        statusCode: 403,

        code: "CSRF_VALIDATION_FAILED",
      });
    }

    next();
  };

  const app = express();

  app.use(requestIdMiddleware);

  app.use(contentTypeMiddleware);

  app.use(
    express.json({
      strict: true,

      inflate: false,
    }),
  );

  app.use(
    base,

    mediaRoutes(
      authenticate,

      csrf,
    ),
  );

  app.post(
    "/api/v1/other",

    (_req, res) => {
      res.sendStatus(204);
    },
  );

  app.use(errorMiddleware);

  return request(app);
}

/* =========================================================
   ADMIN MEDIA AUTHORIZATION
========================================================= */

describe("Admin media authorization", () => {
  it("rejects unauthenticated media requests", async () => {
    await harness().get(base).expect(401);

    expect(listAdminMedia).not.toHaveBeenCalled();
  });

  it("rejects users without media permissions", async () => {
    await harness(support).get(base).expect(403);

    expect(listAdminMedia).not.toHaveBeenCalled();
  });

  it("allows editors to list public media", async () => {
    const result = await harness(editor)
      .get(base)
      .query({
        page: 1,

        limit: 5,
      })
      .expect(200);

    expect(result.body.data).toEqual([media]);

    expect(result.headers["cache-control"]).toBe("no-store");
  });

  it("rejects direct public image uploads by editors", async () => {
    await harness(editor)
      .post(base + "/upload")
      .set("X-CSRF-Token", csrfToken)
      .set("Content-Type", "image/png")
      .send(png)
      .expect(403);

    expect(uploadAdminMedia).not.toHaveBeenCalled();
  });

  it("rejects pending upload access by editors", async () => {
    await harness(editor)
      .get(base + "/pending")
      .expect(403);

    expect(listPendingAdminMedia).not.toHaveBeenCalled();
  });
});

/* =========================================================
   IMAGE UPLOAD HTTP BOUNDARY
========================================================= */

describe("Media upload HTTP boundary", () => {
  it("rejects uploads without CSRF authorization", async () => {
    await harness(administrator)
      .post(base + "/upload")
      .set("Content-Type", "image/png")
      .send(png)
      .expect(403);

    expect(uploadAdminMedia).not.toHaveBeenCalled();
  });

  it("preserves the JSON-only policy on unrelated routes", async () => {
    await harness(administrator)
      .post("/api/v1/other")
      .set("Content-Type", "image/png")
      .send(png)
      .expect(415);
  });

  it("rejects unsupported upload formats", async () => {
    await harness(administrator)
      .post(base + "/upload")
      .set("X-CSRF-Token", csrfToken)
      .set("Content-Type", "application/octet-stream")
      .send(png)
      .expect(415);

    expect(uploadAdminMedia).not.toHaveBeenCalled();
  });

  it("passes approved raw image bytes to the upload service", async () => {
    const result = await harness(administrator)
      .post(base + "/upload")
      .set("X-CSRF-Token", csrfToken)
      .set("Content-Type", "image/png")
      .send(png)
      .expect(201);

    expect(result.body.data).toEqual(media);

    expect(uploadAdminMedia).toHaveBeenCalledWith(
      administrator,

      png,

      "image/png",

      expect.any(String),
    );
  });
});

/* =========================================================
   METADATA EDITING AND RECOVERY HTTP BOUNDARY
========================================================= */

describe("Media metadata and recovery", () => {
  it("requires CSRF authorization for metadata changes", async () => {
    await harness(administrator)
      .patch(base + "/" + mediaId)
      .send({
        expectedVersion: 1,

        alt: "Medical equipment",
      })
      .expect(403);

    expect(updateAdminMedia).not.toHaveBeenCalled();
  });

  it("rejects changes to protected provider fields", async () => {
    await harness(administrator)
      .patch(base + "/" + mediaId)
      .set("X-CSRF-Token", csrfToken)
      .send({
        expectedVersion: 1,

        alt: "Medical equipment",

        publicId: "different/image",
      })
      .expect(422);

    expect(updateAdminMedia).not.toHaveBeenCalled();
  });

  it("accepts approved metadata fields", async () => {
    const input = {
      expectedVersion: 1,

      alt: "Medical equipment",
    };

    const result = await harness(administrator)
      .patch(base + "/" + mediaId)
      .set("X-CSRF-Token", csrfToken)
      .send(input)
      .expect(200);

    expect(result.body.data.revision).toBe(2);

    expect(updateAdminMedia).toHaveBeenCalledWith(
      administrator,

      mediaId,

      input,

      expect.any(String),
    );
  });

  it("lists pending uploads for administrators", async () => {
    await harness(administrator)
      .get(base + "/pending")
      .expect(200);

    expect(listPendingAdminMedia).toHaveBeenCalledTimes(1);
  });

  it("requires CSRF authorization for recovery", async () => {
    await harness(administrator)
      .post(base + "/" + mediaId + "/recover")
      .send({})
      .expect(403);

    expect(recoverAdminMedia).not.toHaveBeenCalled();
  });

  it("forwards approved recovery requests", async () => {
    await harness(administrator)
      .post(base + "/" + mediaId + "/recover")
      .set("X-CSRF-Token", csrfToken)
      .send({})
      .expect(200);

    expect(recoverAdminMedia).toHaveBeenCalledWith(
      administrator,

      mediaId,

      expect.any(String),
    );
  });
});

/* =========================================================
   IMAGE FILE VALIDATION
========================================================= */

describe("Image file validation", () => {
  it("accepts a matching PNG signature", () => {
    expect(
      validatePublicImageUpload(
        png,

        "image/png",
      ),
    ).toBe("image/png");
  });

  it("rejects mismatched file signatures", () => {
    expect(() =>
      validatePublicImageUpload(
        png,

        "image/jpeg",
      ),
    ).toThrow(AppError);
  });

  it("rejects empty files", () => {
    expect(() =>
      validatePublicImageUpload(
        Buffer.alloc(0),

        "image/png",
      ),
    ).toThrow(AppError);
  });

  it("rejects oversized image files", () => {
    expect(() =>
      validatePublicImageUpload(
        Buffer.alloc(MEDIA_UPLOAD_LIMITS.maxBytes + 1),

        "image/png",
      ),
    ).toThrow("Image exceeds the upload size limit.");
  });
});

/* =========================================================
   CLOUDINARY UPLOAD CONTRACT
========================================================= */

describe("Cloudinary upload contract", () => {
  it("uses a signed fixed-destination upload request", async () => {
    providerFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify(providerAsset),

        {
          status: 200,
        },
      ),
    );

    const result = await uploadPublicImage(
      png,

      "image/png",

      mediaId,
    );

    expect(result.publicId).toBe(publicId);

    expect(result.assetId).toBe(providerAsset.asset_id);

    expect(result.status).toBe("ready");

    const call = providerFetch.mock.calls[0];

    expect(call?.[0]).toBe(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    );

    const options = call?.[1];

    expect(options?.method).toBe("POST");

    expect(options?.redirect).toBe("error");

    const form = options?.body;

    if (!(form instanceof FormData)) {
      throw new Error("Expected upload form.");
    }

    expect(form.get("public_id")).toBe(publicId);

    expect(form.get("overwrite")).toBe("false");

    expect(form.get("type")).toBe("upload");

    expect(form.has("api_secret")).toBe(false);

    const payload =
      `allowed_formats=jpg,jpeg,png,webp` +
      `&overwrite=false` +
      `&public_id=${publicId}` +
      `&timestamp=${form.get("timestamp")}` +
      `&type=upload`;

    expect(form.get("signature")).toBe(
      createHash("sha256")
        .update(payload + apiSecret, "utf8")
        .digest("hex"),
    );
  });

  it("rejects unexpected provider asset identifiers", async () => {
    providerFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...providerAsset,

          public_id: "different/asset",
        }),

        {
          status: 200,
        },
      ),
    );

    await expect(
      uploadPublicImage(
        png,

        "image/png",

        mediaId,
      ),
    ).rejects.toMatchObject({
      statusCode: 503,

      isOperational: true,
    });
  });

  it("rejects arbitrary upload destinations before network access", async () => {
    await expect(
      uploadPublicImage(
        png,

        "image/png",

        "../different/asset",
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
    });

    expect(providerFetch).not.toHaveBeenCalled();
  });
});

/* =========================================================
   CLOUDINARY RECOVERY CONTRACT
========================================================= */

describe("Cloudinary recovery contract", () => {
  it("retrieves and validates an existing provider asset", async () => {
    providerFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify(providerAsset),

        {
          status: 200,
        },
      ),
    );

    const result = await recoverPublicImage(
      mediaId,

      "image/png",
    );

    expect(result?.publicId).toBe(publicId);

    expect(providerFetch).toHaveBeenCalledWith(
      `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload/` +
        encodeURIComponent(publicId),

      expect.objectContaining({
        method: "GET",

        redirect: "error",
      }),
    );
  });

  it("returns null when the provider asset does not exist", async () => {
    providerFetch.mockResolvedValueOnce(
      new Response(
        null,

        {
          status: 404,
        },
      ),
    );

    await expect(
      recoverPublicImage(
        mediaId,

        "image/png",
      ),
    ).resolves.toBeNull();
  });

  it("rejects provider placeholder assets", async () => {
    providerFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...providerAsset,

          placeholder: true,
        }),

        {
          status: 200,
        },
      ),
    );

    await expect(
      recoverPublicImage(
        mediaId,

        "image/png",
      ),
    ).rejects.toMatchObject({
      statusCode: 503,
    });
  });
});

/* =========================================================
   MEDIA PERSISTENCE AND AUDIT CONTRACTS

   Document validation only. No database writes occur.
========================================================= */

describe("Media persistence contracts", () => {
  it("accepts a pending upload reservation", async () => {
    const record = new Media({
      _id: new Types.ObjectId(mediaId),

      provider: "cloudinary",

      assetId: `pending_${mediaId}`,

      resourceType: "image",

      mime: "image/png",

      bytes: png.length,

      visibility: "public",

      uploadedBy: new Types.ObjectId(actorId),

      status: "pending",
    });

    await expect(record.validate()).resolves.toBeUndefined();
  });

  it("accepts finalized public image metadata", async () => {
    const record = new Media({
      _id: new Types.ObjectId(mediaId),

      provider: "cloudinary",

      assetId: providerAsset.asset_id,

      publicId,

      version: providerAsset.version,

      deliveryType: "upload",

      resourceType: "image",

      mime: "image/png",

      bytes: png.length,

      width: 100,

      height: 100,

      visibility: "public",

      uploadedBy: new Types.ObjectId(actorId),

      status: "ready",
    });

    await expect(record.validate()).resolves.toBeUndefined();
  });

  it.each(["media.upload", "media.update", "media.recover"])(
    "accepts the approved media audit event %s",
    async (action) => {
      const audit = new AuditLog({
        action,

        resourceType: "media",

        resourceId: new Types.ObjectId(mediaId),

        actorId: new Types.ObjectId(actorId),

        requestId: randomUUID(),

        outcome: "success",

        metadata: {
          channel: "admin",
        },
      });

      await expect(audit.validate()).resolves.toBeUndefined();
    },
  );
});
