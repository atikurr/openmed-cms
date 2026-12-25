import { Router, type RequestHandler } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { allowed } from "../auth/permissions.js";
import { transaction } from "../pages/service.js";
import { contentActorId, contentReadFilter } from "./access.policy.js";
import {
  Page,
  Service,
  Technology,
  Program,
  Package,
  Post,
  CaseStudy,
  TrainingProgram,
} from "./content.model.js";

export function dashboardRoutes(authenticate: RequestHandler): Router {
  const router = Router();

  router.get("/summary", authenticate, async (_request, response) => {
    const actor = response.locals.actor;

    const metrics: Record<string, number> = {};

    if (
      actor &&
      allowed(actor, "pages.read", {
        resource: "pages",
        inScope: true,
      })
    ) {
      const actorId = contentActorId(actor);

      await transaction(async (session) => {
        for (const [name, model] of [
          ["pages", Page],
          ["services", Service],
          ["technologies", Technology],
          ["programs", Program],
          ["packages", Package],
          ["posts", Post],
          ["caseStudies", CaseStudy],
          ["trainingPrograms", TrainingProgram],
        ] as const) {
          const domain = name === "pages" ? "pages" : "catalog";

          const scope = contentReadFilter(actor, domain);

          const publishedReference =
            domain === "pages"
              ? {
                  publishedRevisionId: {
                    $type: "objectId",
                  },
                }
              : {
                  publishedSnapshot: {
                    $type: "object",
                  },
                };

          const rows = await model
            .aggregate<{
              _id: string;
              count: number;
            }>([
              {
                $match: {
                  ...scope,
                  $or: [
                    {
                      assignedTo: actorId,
                    },
                    {
                      status: "published",
                      publishedAt: {
                        $type: "date",
                      },
                      ...publishedReference,
                    },
                  ],
                },
              },
              {
                $group: {
                  _id: "$status",
                  count: { $sum: 1 },
                },
              },
            ])
            .session(session)
            .option({
              maxTimeMS: 2000,
            });

          metrics[name] = rows.reduce((total, row) => total + row.count, 0);

          metrics[name + "Published"] =
            rows.find((row) => row._id === "published")?.count ?? 0;

          metrics[name + "Draft"] =
            rows.find((row) => row._id === "draft")?.count ?? 0;
        }
      });
    }

    sendSuccess(response, {
      metrics,
      updatedAt: new Date().toISOString(),
    });
  });

  return router;
}
