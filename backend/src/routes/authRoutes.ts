import { Router } from "express";
import rateLimit from "express-rate-limit";
import { currentUser, login, register, updateCurrentUser } from "../controllers/authController";
import { requireAuth } from "../middleware/auth";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", loginLimiter, register);
router.post("/login", loginLimiter, login);
router.get("/me", requireAuth, currentUser);
router.patch("/me", requireAuth, updateCurrentUser);

export default router;
