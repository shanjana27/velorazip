import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { Enquiry } from "../models/Enquiry";
import { Feedback } from "../models/Feedback";
import { Hamper } from "../models/Hamper";
import { Order } from "../models/Order";
import { Quotation } from "../models/Quotation";
import { User } from "../models/User";
import { AdminNote } from "../models/AdminNote";
import { AdminNoteSchema } from "../utils/adminValidate";
import { recordAdminAction } from "../services/adminAudit";

function getPagination(req: Request) {
  const page = Math.max(1, Math.min(10_000, Number(req.query.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

export async function listAdminCustomers(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = getPagination(req);
    const filter: Record<string, unknown> = { role: "customer" };
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
        { company_name: { $regex: escaped, $options: "i" } },
      ];
    }
    const [customers, total] = await Promise.all([
      User.find(filter)
        .select("name email company_name phone company_address delivery_address created_at updated_at")
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);
    res.json({ customers, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function getAdminCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = String(req.params.id);
    if (!Types.ObjectId.isValid(customerId)) {
      res.status(400).json({ error: "Invalid customer id" });
      return;
    }
    const customer = await User.findOne({ _id: customerId, role: "customer" })
      .select("name email company_name phone company_address delivery_address created_at updated_at")
      .lean();
    if (!customer) {
      res.status(404).json({ error: "Customer not found" });
      return;
    }
    const [hampers, quotations, enquiries, orders, feedback, notes] = await Promise.all([
      Hamper.find({ user_id: customerId }).select("name occasion recipient_count selected_products updated_at").sort({ updated_at: -1 }).limit(20).lean(),
      Quotation.find({ user_id: customerId }).select("quotation_reference status hamper_name recipient_count pricing generated_at").sort({ generated_at: -1 }).limit(20).lean(),
      Enquiry.find({ user_id: customerId }).select("enquiry_reference quotation_reference status submitted_at").sort({ submitted_at: -1 }).limit(20).lean(),
      Order.find({ user_id: customerId }).select("order_reference status recipient_count total_price_inr created_at").sort({ created_at: -1 }).limit(20).lean(),
      Feedback.find({ user_id: customerId }).select("category rating comments review_status submitted_at").sort({ submitted_at: -1 }).limit(20).lean(),
      AdminNote.find({ entity_type: "customer", entity_id: customerId }).populate("author_id", "name email").sort({ created_at: -1 }).lean(),
    ]);
    res.json({ customer, hampers, quotations, enquiries, orders, feedback, notes });
  } catch (error) {
    next(error);
  }
}

export async function addCustomerNote(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = String(req.params.id);
    if (!Types.ObjectId.isValid(customerId)) {
      res.status(400).json({ error: "Invalid customer id" });
      return;
    }
    if (!(await User.exists({ _id: customerId, role: "customer" }))) {
      res.status(404).json({ error: "Customer not found" });
      return;
    }
    const { note } = AdminNoteSchema.parse(req.body);
    const savedNote = await AdminNote.create({
      entity_type: "customer",
      entity_id: customerId,
      author_id: req.user!.id,
      note,
    });
    await recordAdminAction({
      adminId: req.user!.id,
      action: "add_internal_note",
      entityType: "customer",
      entityId: customerId,
      newValues: { entity_type: "customer", note_id: savedNote._id.toString() },
    });
    res.status(201).json({ note: savedNote });
  } catch (error) {
    next(error);
  }
}
