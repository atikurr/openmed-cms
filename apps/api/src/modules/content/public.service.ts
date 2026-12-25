import mongoose, {
  Types,
  type ClientSession,
  type PipelineStage,
} from "mongoose";

import { missing } from "../pages/policy.js";
import { transaction } from "../pages/service.js";

import {
  Service,
  Technology,
  Program,
  Package,
  Post,
  CaseStudy,
  TrainingProgram,
} from "./content.model.js";

import {
  parsePublishedContent,
  publicListItem,
  type PublicKind,
  type PublicListQuery,
  type PublicReference,
  type PublicProgramReference,
  type PublishedContent,
} from "./public.contract.js";

const registry = {
  services: Service,
  technologies: Technology,
  "market-access": Program,
  packages: Package,
  posts: Post,
  "case-studies": CaseStudy,
  "training-programs": TrainingProgram,
};

type PublicationRow = {
  publishedAt: unknown;
  publishedSnapshot: unknown;
};

type ReferenceRow = PublicationRow & {
  _id: Types.ObjectId;
};

type ValidPublication = NonNullable<ReturnType<typeof parsePublishedContent>>;

function collection(kind: PublicKind) {
  return mongoose.model(registry[kind].modelName);
}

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
  };
}

const publicationProjection = {
  _id: 0,
  publishedAt: 1,
  publishedSnapshot: 1,
} as const;

function escapeSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validPublication(
  kind: PublicKind,
  record: PublicationRow,
  now: Date,
): ValidPublication {
  const publication = parsePublishedContent(kind, record, now);

  if (!publication) {
    throw new Error("Invalid published content");
  }

  return publication;
}

async function findReferences(
  kind: "services" | "market-access",
  ids: readonly string[],
  now: Date,
  session: ClientSession,
) {
  if (!ids.length) {
    return new Map<string, ValidPublication>();
  }

  const rows = await collection(kind)
    .aggregate<ReferenceRow>([
      {
        $match: {
          ...publicationFilter(now),
          _id: {
            $in: [...new Set(ids)].map((id) => new Types.ObjectId(id)),
          },
        },
      },
      {
        $project: {
          _id: 1,
          publishedAt: 1,
          publishedSnapshot: 1,
        },
      },
    ])
    .session(session)
    .option({
      maxTimeMS: 2000,
      allowDiskUse: false,
    });

  const references = new Map<string, ValidPublication>();

  for (const row of rows) {
    const publication = parsePublishedContent(kind, row, now);

    if (publication && row._id instanceof Types.ObjectId) {
      references.set(row._id.toHexString(), publication);
    }
  }

  return references;
}

async function relatedServices(
  content: PublishedContent,
  now: Date,
  session: ClientSession,
): Promise<PublicReference[]> {
  const references = await findReferences(
    "services",
    content.relatedServiceIds,
    now,
    session,
  );

  return content.relatedServiceIds.flatMap((id) => {
    const reference = references.get(id);

    if (!reference) {
      return [];
    }

    return [
      {
        slug: reference.content.slug,
        title: reference.content.title,
      },
    ];
  });
}

async function includedPrograms(
  content: PublishedContent,
  now: Date,
  session: ClientSession,
): Promise<PublicProgramReference[]> {
  if (!("tier" in content.details)) {
    return [];
  }

  const included = content.details.included ?? [];

  const references = await findReferences(
    "market-access",
    included.map(({ programId }) => programId),
    now,
    session,
  );

  const programs: PublicProgramReference[] = [];

  for (const { programId, key } of included) {
    const publication = references.get(programId);

    if (!publication) {
      continue;
    }

    const program = publication.content;

    if (!("modules" in program.details)) {
      continue;
    }

    const module = program.details.modules.find((label) =>
      label.startsWith(key + " - "),
    );

    if (!module) {
      continue;
    }

    programs.push({
      slug: program.slug,
      title: program.title,
      key,
      module,
    });
  }

  return programs;
}

export async function listPublicContent(
  kind: PublicKind,
  query: PublicListQuery,
) {
  return transaction(async (session) => {
    const now = new Date();

    const pipeline: PipelineStage[] = [
      {
        $match: publicationFilter(now),
      },
    ];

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
              "publishedSnapshot.sortOrder": 1,
              "publishedSnapshot.slug": 1,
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

    const [result] = await collection(kind)
      .aggregate<{
        total: { count: number }[];
        rows: PublicationRow[];
      }>(pipeline)
      .session(session)
      .option({
        maxTimeMS: 2000,
        allowDiskUse: false,
      });

    return {
      total: result?.total[0]?.count ?? 0,
      rows:
        result?.rows.map((record) =>
          publicListItem(validPublication(kind, record, now)),
        ) ?? [],
    };
  });
}

export async function getPublicContent(kind: PublicKind, slug: string) {
  return transaction(async (session) => {
    const now = new Date();

    const records = await collection(kind)
      .aggregate<PublicationRow>([
        {
          $match: {
            ...publicationFilter(now),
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

    const [record] = records;

    if (records.length !== 1 || !record) {
      missing();
    }

    const publication = parsePublishedContent(kind, record, now);

    if (!publication || publication.content.slug !== slug) {
      missing();
    }

    const { content } = publication;

    const services = await relatedServices(content, now, session);

    const programs = await includedPrograms(content, now, session);

    return {
      ...publicListItem(publication),
      body: content.body,
      relatedServices: services,
      ...(kind === "packages" ? { includedPrograms: programs } : {}),
    };
  });
}
