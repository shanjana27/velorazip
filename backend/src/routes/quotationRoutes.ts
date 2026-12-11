import { Router } from "express";
import {
  createQuotation,
  acceptQuotation,
  downloadQuotation,
  getQuotation,
  listQuotations,
} from "../controllers/quotationController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);
router.post("/", createQuotation);
router.get("/", listQuotations);
router.post("/:id/accept", acceptQuotation);
router.get("/:id/details", getQuotation);
router.get("/:id", downloadQuotation);

export default router;
