import mongoose, { type PipelineStage } from "mongoose";

import {
  resolvePublicMediaImage,
  resolvePublicMediaImages,
} from "../media/media.public.service.js";

import { missing } from "../pages/policy.js";
import { transaction } from "../pages/service.js";

import { News } from "./news.model.js";

import {
  parsePublishedNews,
  publicNewsListItem,
  publicNewsDetail,
  type PublicNewsListQuery,
  type PublicNewsPublication,
  type PublicNewsListItem,
  type PublicNewsDetail,
} from "./news.public.contract.js";

/* =========================================================
   DATABASE PROJECTION TYPES
========================================================= */

type PublicationRow = {
  slug: unknown;
  status: unknown;
  deletedAt?: unknown;
  publishedAt: unknown;
  expiresAt?: unknown;
  publishedSnapshot: unknown;
};

type PublicationListResult = {
  total: {
    count: number;
  }[];

  rows: PublicationRow[];
};

export type PublicNewsListResult = {
  total: number;

  rows: PublicNewsListItem[];
};

/* =========================================================
   DATABASE COLLECTION
========================================================= */

function collection() {
  return mongoose.model(News.modelName);
}

/* =========================================================
   PUBLICATION VISIBILITY FILTER
========================================================= */

function publicationFilter(now: Date) {
  return {
    deletedAt: null,

    status: "published",

    publishedAt: {
      $type: "date",
      $lte: now,
    },

    publishedSnapshot: {
      $type: "object",
    },

    $or: [
      {
        expiresAt: {
          $exists: false,
        },
      },

      {
        expiresAt: {
          $type: "date",
          $gt: now,
        },
      },
    ],

    $expr: {
      $eq: ["$slug", "$publishedSnapshot.slug"],
    },
  };
}

/* =========================================================
   PUBLICATION PROJECTION
========================================================= */

const publicationProjection = {
  _id: 0,

  slug: 1,

  status: 1,

  deletedAt: 1,

  publishedAt: 1,

  expiresAt: 1,

  publishedSnapshot: 1,
} as const;

/* =========================================================
   SEARCH NORMALIZATION
========================================================= */

function escapeSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* =========================================================
   PUBLICATION CONTRACT VALIDATION
========================================================= */

function validPublication(
  record: PublicationRow,
  now: Date,
): PublicNewsPublication {
  const publication = parsePublishedNews(record, now);

  if (!publication) {
    throw new Error("Invalid published news");
  }

  return publication;
}

/* =========================================================
   LIST PUBLIC NEWS
========================================================= */

export async function listPublicNews(
  query: PublicNewsListQuery,
): Promise<PublicNewsListResult> {
  return transaction(async (session) => {
    const now = new Date();

    const pipeline: PipelineStage[] = [
      {
        $match: publicationFilter(now),
      },
    ];

    /* -----------------------------------------------------
       SEARCH PUBLISHED CONTENT ONLY
    ----------------------------------------------------- */

    if (query.search) {
      pipeline.push({
        $match: {
          "publishedSnapshot.title": {
            $regex: escapeSearch(query.search),

            $options: "i",
          },
        },
      });
    }

    /* -----------------------------------------------------
       PAGINATION AND DETERMINISTIC SORTING
    ----------------------------------------------------- */

    pipeline.push({
      $facet: {
        total: [
          {
            $count: "count",
          },
        ],

        rows: [
          {
            $sort: {
              publishedAt: -1,

              _id: 1,
            },
          },

          {
            $skip: (query.page - 1) * query.limit,
          },

          {
            $limit: query.limit,
          },

          {
            $project: publicationProjection,
          },
        ],
      },
    });

    /* -----------------------------------------------------
       EXECUTE BOUNDED DATABASE QUERY
    ----------------------------------------------------- */

    const [result] = await collection()
      .aggregate<PublicationListResult>(pipeline)
      .session(session)
      .option({
        maxTimeMS: 2000,

        allowDiskUse: false,
      });

    /* -----------------------------------------------------
       VALIDATE PUBLISHED SNAPSHOTS
    ----------------------------------------------------- */

    const publications =
      result?.rows.map((record) => validPublication(record, now)) ?? [];

    /* -----------------------------------------------------
       RESOLVE FEATURED IMAGES IN ONE BATCH
    ----------------------------------------------------- */

    const featuredMediaIds = publications.map(
      (publication) => publication.content.featuredMediaId,
    );

    const featuredImages = await resolvePublicMediaImages(
      featuredMediaIds,
      session,
    );

    /* -----------------------------------------------------
       SERIALIZE ALLOWLISTED PUBLIC RESPONSE
    ----------------------------------------------------- */

    const rows = publications.map((publication) => {
      const mediaId = publication.content.featuredMediaId;

      const featuredImage =
        mediaId === undefined ? null : (featuredImages.get(mediaId) ?? null);

      return publicNewsListItem(publication, featuredImage);
    });

    return {
      total: result?.total[0]?.count ?? 0,

      rows,
    };
  });
}

/* =========================================================
   GET PUBLIC NEWS BY SLUG
========================================================= */

export async function getPublicNews(slug: string): Promise<PublicNewsDetail> {
  return transaction(async (session) => {
    const now = new Date();

    const records = await collection()
      .aggregate<PublicationRow>([
        {
          $match: {
            ...publicationFilter(now),

            slug,

            "publishedSnapshot.slug": slug,
          },
        },

        {
          $limit: 2,
        },

        {
          $project: publicationProjection,
        },
      ])
      .session(session)
      .option({
        maxTimeMS: 2000,

        allowDiskUse: false,
      });

    /* -----------------------------------------------------
       REQUIRE A UNIQUE PUBLICATION
    ----------------------------------------------------- */

    const [record] = records;

    if (records.length !== 1 || !record) {
      missing();
    }

    /* -----------------------------------------------------
       VALIDATE PUBLICATION SNAPSHOT
    ----------------------------------------------------- */

    const publication = parsePublishedNews(record, now);

    if (!publication || publication.content.slug !== slug) {
      missing();
    }

    /* -----------------------------------------------------
       RESOLVE PUBLISHED FEATURED IMAGE
    ----------------------------------------------------- */

    const featuredImage = await resolvePublicMediaImage(
      publication.content.featuredMediaId,
      session,
    );

    /* -----------------------------------------------------
       SERIALIZE PUBLIC ARTICLE
    ----------------------------------------------------- */

    return publicNewsDetail(publication, featuredImage);
  });
}
