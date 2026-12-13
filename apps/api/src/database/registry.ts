import { type Schema } from "mongoose";

import { User, Role, Permission } from "../modules/auth/identity.model.js";
import {
  Session,
  PasswordReset,
  MfaCredential,
} from "../modules/auth/credential.model.js";
import { LoginHistory, AuditLog } from "../modules/auth/history.model.js";
import {
  Page,
  PageSection,
  PageRevision,
  Service,
  Technology,
  Program,
  Package,
  Post,
  Faq,
  CaseStudy,
  TrainingProgram,
  Media,
} from "../modules/content/content.model.js";
import {
  Theme,
  Menu,
  SiteSettings,
  WhatsAppSettings,
} from "../modules/appearance/appearance.model.js";
import { Form } from "../modules/leads/forms.js";
import {
  Lead,
  LeadActivity,
  LeadNote,
  FollowUp,
  Consent,
  Notification,
} from "../modules/leads/lead.model.js";
import { News, Announcement, Popup } from "../modules/news/news.model.js";
import {
  ChatbotSettings,
  KnowledgeDocument,
  ChatSession,
  AiUsage,
} from "../modules/ai/ai.model.js";
import { SeoSettings, Redirect } from "../modules/seo/seo.model.js";
import { MigrationHistory } from "./migrations.js";

type Entry = {
  modelName: string;
  collection: { name: string };
  schema: Pick<Schema, "indexes">;
};

function inspectIndexes(schema: Entry["schema"]) {
  const patterns = new Set<string>();
  const indexNames = new Set<string>();
  return schema.indexes().map(([keys, options]) => {
    const pattern = JSON.stringify(keys);
    const name =
      options?.name ??
      Object.entries(keys)
        .map(([field, direction]) => field + "_" + String(direction))
        .join("_");
    if (patterns.has(pattern) || indexNames.has(name)) {
      throw new Error("Index conflict");
    }

    patterns.add(pattern);
    indexNames.add(name);

    return {
      name,
      keys: { ...keys },
      unique: options?.unique === true,
      sparse: options?.sparse === true,
      ttl: options?.expireAfterSeconds,
      partial: options?.partialFilterExpression,
    };
  });
}

/** Inspect model metadata without opening a connection or creating indexes. */
export function inspectModels(models: readonly Entry[]) {
  const names = new Set<string>();
  const collections = new Set<string>();
  return models.map(({ modelName, collection, schema }) => {
    if (names.has(modelName) || collections.has(collection.name)) {
      throw new Error("Model registration conflict");
    }

    names.add(modelName);
    collections.add(collection.name);

    const indexes = inspectIndexes(schema);
    return { modelName, collection: collection.name, indexes };
  });
}

// Inspection only. Neither the server nor a connection module imports this registry.
export const indexManifest = inspectModels([
  User,
  Role,
  Permission,
  Session,
  PasswordReset,
  MfaCredential,
  LoginHistory,
  AuditLog,
  Page,
  PageSection,
  PageRevision,
  Service,
  Technology,
  Program,
  Package,
  Post,
  Faq,
  CaseStudy,
  TrainingProgram,
  Media,
  Theme,
  Menu,
  SiteSettings,
  WhatsAppSettings,
  Form,
  Lead,
  LeadActivity,
  LeadNote,
  FollowUp,
  Consent,
  Notification,
  News,
  Announcement,
  Popup,
  ChatbotSettings,
  KnowledgeDocument,
  ChatSession,
  AiUsage,
  SeoSettings,
  Redirect,
  MigrationHistory,
]);
