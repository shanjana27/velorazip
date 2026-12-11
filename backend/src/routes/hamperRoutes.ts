import { Router } from "express";
import {
  recommend,
  optimise,
  createHamper,
  listHampers,
  getHamper,
  updateHamper,
  deleteHamper,
} from "../controllers/hamperController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.post("/recommend", recommend);
router.post("/optimise", optimise);
router.post("/", requireAuth, createHamper);
router.get("/", requireAuth, listHampers);
router.get("/:id", requireAuth, getHamper);
router.put("/:id", requireAuth, updateHamper);
router.delete("/:id", requireAuth, deleteHamper);

export default router;
