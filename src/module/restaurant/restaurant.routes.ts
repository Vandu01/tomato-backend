
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/role.middleware.js";
import { createRestaurantController } from "./restaurant.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("RESTAURANT"),
  createRestaurantController
);

export default router;
