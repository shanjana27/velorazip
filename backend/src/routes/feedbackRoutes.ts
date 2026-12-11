import { Router } from "express";
import { getFeedback, listFeedback, submitFeedback } from "../controllers/feedbackController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.post("/", requireAuth, submitFeedback);
router.get("/", requireAuth, listFeedback);
router.get("/:id", requireAuth, getFeedback);

export default router;
