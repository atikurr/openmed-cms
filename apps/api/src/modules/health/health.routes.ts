
import { Router } from "express";

import {
  getHealth,
  getReadiness,
} from "./health.controller.js";

const healthRouter: Router = Router();

healthRouter.get("/", getHealth);

healthRouter.get("/ready", getReadiness);

export default healthRouter;
