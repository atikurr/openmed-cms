
import { Router } from "express";
import { API_NAMESPACES } from "../constants/api.constants.js";
import healthRouter from "../modules/health/health.routes.js";
import { env } from "../config/env.js";
import { docsRouter } from "./docs.routes.js";


const apiRouter: Router = Router();

// System health and database readiness
apiRouter.use(
  API_NAMESPACES.HEALTH,
  healthRouter,
);

if (env.API_DOCS_ENABLED) {
  apiRouter.use(docsRouter);
}

export default apiRouter;
