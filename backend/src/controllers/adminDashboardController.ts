import { NextFunction, Request, Response } from "express";
import { Enquiry } from "../models/Enquiry";
import { Feedback } from "../models/Feedback";
import { Hamper } from "../models/Hamper";
import { Order } from "../models/Order";
import { Product } from "../models/Product";
import { Quotation } from "../models/Quotation";
import { User } from "../models/User";

export async function getAdminOverview(_req: Request, res: Response, next: NextFunction) {
  try {
    const [
      customerCount,
      savedHamperCount,
      quotationCount,
      pendingQuotationCount,
      enquiryCount,
      pendingEnquiryCount,
      orderCount,
      activeOrderCount,
      feedbackCount,
      productCount,
      activeProductCount,
      knownStockCount,
      lowStockCount,
      recentQuotations,
      recentOrders,
      recentEnquiries,
    ] = await Promise.all([
      User.countDocuments({ role: "customer" }),
      Hamper.countDocuments(),
      Quotation.countDocuments(),
      Quotation.countDocuments({ status: { $in: ["draft", "pending_review", "under_review"] } }),
      Enquiry.countDocuments(),
      Enquiry.countDocuments({ status: { $in: ["pending_review", "in_review", "awaiting_customer_info"] } }),
      Order.countDocuments(),
      Order.countDocuments({ status: { $nin: ["delivered", "cancelled"] } }),
      Feedback.countDocuments(),
      Product.countDocuments(),
      Product.countDocuments({ active: true }),
      Product.countDocuments({ "inventory.available_quantity": { $ne: null } }),
      Product.countDocuments({
        active: true,
        "inventory.available_quantity": { $ne: null },
        $expr: { $lte: ["$inventory.available_quantity", "$inventory.low_stock_threshold"] },
      }),
      Quotation.find().select("quotation_reference status hamper_name company_details.legal_name recipient_count generated_at").sort({ generated_at: -1 }).limit(5).lean(),
      Order.find().select("order_reference status recipient_count total_price_inr created_at").sort({ created_at: -1 }).limit(5).lean(),
      Enquiry.find().select("enquiry_reference status quotation_reference submitted_at").sort({ submitted_at: -1 }).limit(5).lean(),
    ]);

    res.json({
      metrics: {
        customers: customerCount,
        saved_hampers: savedHamperCount,
        quotations: quotationCount,
        quotations_pending_review: pendingQuotationCount,
        enquiries: enquiryCount,
        enquiries_pending_review: pendingEnquiryCount,
        orders: orderCount,
        active_orders: activeOrderCount,
        feedback: feedbackCount,
        products: productCount,
        active_products: activeProductCount,
        stock_counts_known: knownStockCount,
        low_stock_products: lowStockCount,
      },
      recent: { quotations: recentQuotations, orders: recentOrders, enquiries: recentEnquiries },
    });
  } catch (error) {
    next(error);
  }
}
