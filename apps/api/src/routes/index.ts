
import { Router } from "express";

import healthRouter from "../modules/health/health.routes.js";

const apiRouter: Router = Router();

apiRouter.use("/health", healthRouter);

export default apiRouter;
