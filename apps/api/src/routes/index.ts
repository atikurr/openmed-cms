
import { Router } from "express";
import { API_NAMESPACES } from "../constants/api.constants.js";
import healthRouter from "../modules/health/health.routes.js";


const apiRouter: Router = Router();

// System health and database readiness
apiRouter.use(
  API_NAMESPACES.HEALTH,
  healthRouter,
);

export default apiRouter;
