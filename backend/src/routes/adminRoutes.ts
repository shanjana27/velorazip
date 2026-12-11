import { Router } from "express";
import {
  createSupplier,
  listAuditEvents,
  listCommercialPricing,
  listSupplierPricing,
  listSuppliers,
  saveSupplierPricing,
  updateCommercialPricing,
  updateSupplier,
} from "../controllers/adminBusinessController";
import { listAdminCustomers, getAdminCustomer, addCustomerNote } from "../controllers/adminCustomerController";
import { getAdminOverview } from "../controllers/adminDashboardController";
import {
  createAdminProduct,
  deleteAdminProduct,
  getAdminProduct,
  importCatalogue,
  listAdminProducts,
  listInventory,
  listInventoryAdjustments,
  updateAdminProduct,
  updateInventory,
} from "../controllers/adminProductController";
import {
  addAdminNote,
  createAdminOrder,
  finalizeQuotation,
  getAdminEnquiry,
  getAdminOrder,
  getAdminQuotation,
  listAdminEnquiries,
  listAdminFeedback,
  listAdminOrders,
  listAdminQuotations,
  reviewAdminFeedback,
  updateAdminEnquiry,
  updateAdminOrder,
  updateQuotationReviewStatus,
} from "../controllers/adminOperationsController";
import { currentUser, updateCurrentUser } from "../controllers/authController";
import { requireAuth } from "../middleware/auth";
import { requireAdmin } from "../middleware/requireAdmin";

const router = Router();
router.use(requireAuth, requireAdmin);

router.get("/overview", getAdminOverview);
router.get("/profile", currentUser);
router.patch("/profile", updateCurrentUser);

router.get("/products", listAdminProducts);
router.post("/products", createAdminProduct);
router.post("/products/import-catalogue", importCatalogue);
router.get("/products/:productId", getAdminProduct);
router.patch("/products/:productId", updateAdminProduct);
router.delete("/products/:productId", deleteAdminProduct);

router.get("/inventory", listInventory);
router.get("/inventory/adjustments", listInventoryAdjustments);
router.patch("/products/:productId/inventory", updateInventory);

router.get("/suppliers", listSuppliers);
router.post("/suppliers", createSupplier);
router.patch("/suppliers/:id", updateSupplier);
router.get("/supplier-pricing", listSupplierPricing);
router.post("/supplier-pricing", saveSupplierPricing);
router.get("/pricing/rules", listCommercialPricing);
router.put("/pricing/rules/:key", updateCommercialPricing);

router.get("/customers", listAdminCustomers);
router.get("/customers/:id", getAdminCustomer);
router.post("/customers/:id/notes", addCustomerNote);

router.get("/quotations", listAdminQuotations);
router.get("/quotations/:id", getAdminQuotation);
router.patch("/quotations/:id/status", updateQuotationReviewStatus);
router.post("/quotations/:id/finalize", finalizeQuotation);

router.get("/enquiries", listAdminEnquiries);
router.get("/enquiries/:id", getAdminEnquiry);
router.patch("/enquiries/:id", updateAdminEnquiry);

router.get("/orders", listAdminOrders);
router.post("/orders", createAdminOrder);
router.get("/orders/:id", getAdminOrder);
router.patch("/orders/:id", updateAdminOrder);

router.get("/feedback", listAdminFeedback);
router.patch("/feedback/:id", reviewAdminFeedback);
router.post("/notes/:entityType/:id", addAdminNote);

router.get("/audit", listAuditEvents);

export default router;
