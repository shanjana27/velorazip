import { Router } from "express";
import { getEnquiry, listEnquiries, submitEnquiry } from "../controllers/enquiryController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);
router.post("/", submitEnquiry);
router.get("/", listEnquiries);
router.get("/:id", getEnquiry);

export default router;
