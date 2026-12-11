import { Router } from "express";
import { listProducts, getProduct } from "../controllers/catalogueController";

const router = Router();

router.get("/", listProducts);
router.get("/:productId", getProduct);

export default router;
