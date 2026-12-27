
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/role.middleware.js";
import { askSupportController } from "./support.controller.js";

const router = Router();

router.post(
  "/ask",
  authenticate,
  authorizeRoles("CUSTOMER", "ADMIN"),
  askSupportController
);

export default router;
