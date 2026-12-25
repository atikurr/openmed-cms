
import express from "express";

import app from "./app.js";
import {
  connectDatabase,
  isDatabaseConnected,
} from "./config/database.js";

import type {
  Application,
  RequestHandler,
} from "express";

let databaseConnection: Promise<void> | undefined;

const ensureDatabaseConnection: RequestHandler = async (
  _req,
  _res,
  next,
): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      databaseConnection ??= connectDatabase().finally(() => {
        databaseConnection = undefined;
      });

      await databaseConnection;
    }

    next();
  } catch {
    next(new Error("Database connection unavailable"));
  }
};

const vercelApp: Application = express();

vercelApp.use(ensureDatabaseConnection);
vercelApp.use(app);

export default vercelApp;
