import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { AdminNote } from "../models/AdminNote";
import { AuditEvent } from "../models/AuditEvent";
import { Enquiry } from "../models/Enquiry";
import { Feedback } from "../models/Feedback";
import { Hamper } from "../models/Hamper";
import { Order, OrderStatus } from "../models/Order";
import { IFinalQuotationTerms, IQuotation, Quotation } from "../models/Quotation";
import { createFinalQuotationPdf } from "../services/finalQuotationPdf";
import {
  AdminNoteSchema,
  AdminStatusSchema,
  CreateAdminOrderSchema,
  FeedbackReviewSchema,
  FinalizeQuotationSchema,
} from "../utils/adminValidate";

const assetsDirectory = path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets");
const quotationsDirectory = path.join(assetsDirectory, "quotations");

function isObjectId(value: string) {
  return Types.ObjectId.isValid(value);
}

function pagination(req: Request) {
  const page = Math.max(1, Math.min(10_000, Number(req.query.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function listAdminQuotations(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === "string") filter.status = req.query.status;
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { quotation_reference: { $regex: escaped, $options: "i" } },
        { "company_details.legal_name": { $regex: escaped, $options: "i" } },
        { hamper_name: { $regex: escaped, $options: "i" } },
      ];
    }
    const [quotations, total] = await Promise.all([
      Quotation.find(filter)
        .select("-personalisation.company_logo_data_url")
        .populate("user_id", "name email")
        .sort({ generated_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Quotation.countDocuments(filter),
    ]);
    res.json({ quotations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function getAdminQuotation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    const [quotation, notes] = await Promise.all([
      Quotation.findById(String(req.params.id))
        .select("-personalisation.company_logo_data_url")
        .populate("user_id", "name email company_name phone"),
      AdminNote.find({ entity_type: "quotation", entity_id: String(req.params.id) })
        .populate("author_id", "name email")
        .sort({ created_at: -1 })
        .lean(),
    ]);
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    res.json({ quotation, notes });
  } catch (error) {
    next(error);
  }
}

export async function updateQuotationReviewStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    const { status } = AdminStatusSchema.parse(req.body);
    if (status !== "under_review" && status !== "declined" && status !== "expired") {
      res.status(400).json({ error: "Use quotation finalisation to send terms; acceptance is recorded by the customer." });
      return;
    }
    const quotation = await Quotation.findById(String(req.params.id));
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    if (quotation.status === "accepted") {
      res.status(409).json({ error: "An accepted quotation cannot be changed by an administrator." });
      return;
    }
    if (quotation.final_terms) {
      res.status(409).json({ error: "A quotation with issued final terms is immutable; create a new quotation for revised terms." });
      return;
    }
    const previousStatus = quotation.status;
    quotation.status = status;
    await quotation.save();
    await AuditEvent.create({
      admin_id: req.user!.id,
      action: "update_quotation_status",
      entity_type: "quotation",
      entity_id: quotation._id,
      previous_values: { status: previousStatus },
      new_values: { status },
    });
    res.json({ quotation });
  } catch (error) {
    next(error);
  }
}

export async function finalizeQuotation(req: Request, res: Response, next: NextFunction) {
  let generatedFile: string | undefined;
  const session = await Quotation.db.startSession();
  try {
    const data = FinalizeQuotationSchema.parse(req.body);
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    let response: IQuotation | null = null;
    await session.withTransaction(async () => {
      const quotation = await Quotation.findById(String(req.params.id)).session(session);
      if (!quotation) {
        const error = new Error("Quotation not found");
        Object.assign(error, { status: 404 });
        throw error;
      }
      if (quotation.status === "accepted") {
        const error = new Error("An accepted quotation cannot be re-issued.");
        Object.assign(error, { status: 409 });
        throw error;
      }
      if (quotation.final_terms) {
        const error = new Error("Final quotation terms are immutable; create a new quotation for revised terms.");
        Object.assign(error, { status: 409 });
        throw error;
      }
      if (quotation.status === "declined" || quotation.status === "expired") {
        const error = new Error("Declined or expired quotations cannot be finalized.");
        Object.assign(error, { status: 409 });
        throw error;
      }
      const previousStatus = quotation.status;
      const expectedIds = quotation.products.map((product) => product.product_id.toUpperCase()).sort();
      const actualIds = data.products.map((product) => product.product_id.toUpperCase()).sort();
      if (
        expectedIds.length !== actualIds.length ||
        expectedIds.some((id, index) => id !== actualIds[index]) ||
        new Set(actualIds).size !== actualIds.length
      ) {
        const error = new Error("Confirmed prices must be supplied once for every quoted product.");
        Object.assign(error, { status: 400 });
        throw error;
      }

      const unitPriceById = new Map(data.products.map((item) => [item.product_id, item.unit_price_inr]));
      const productSubtotal = roundCurrency(quotation.products.reduce((total, item) => {
        const unit = unitPriceById.get(item.product_id.toUpperCase());
        if (unit === undefined) return total;
        return total + unit * item.total_quantity;
      }, 0));
      const chargeValues = Object.values(data.charges);
      const chargesSubtotal = roundCurrency(chargeValues.reduce(
        (sum, item) => sum + (item.status === "confirmed" ? item.amount_inr : 0),
        0
      ));
      const gross = roundCurrency(productSubtotal + chargesSubtotal);
      if (data.bulk_discount_inr > gross) {
        const error = new Error("Bulk discount cannot exceed the confirmed product and charge subtotal.");
        Object.assign(error, { status: 400 });
        throw error;
      }
      const discountedTotal = roundCurrency(gross - data.bulk_discount_inr);
      let preTaxTotal = discountedTotal;
      let gstAmount = 0;
      let finalTotal = discountedTotal;
      if (data.gst.treatment === "exclusive") {
        gstAmount = roundCurrency(discountedTotal * data.gst.rate_percent / 100);
        finalTotal = roundCurrency(discountedTotal + gstAmount);
      } else if (data.gst.treatment === "inclusive") {
        gstAmount = roundCurrency(discountedTotal * data.gst.rate_percent / (100 + data.gst.rate_percent));
        preTaxTotal = roundCurrency(discountedTotal - gstAmount);
      }
      const finalTerms: IFinalQuotationTerms = {
        products: data.products,
        charges: data.charges,
        bulk_discount_inr: data.bulk_discount_inr,
        gst: {
          treatment: data.gst.treatment,
          rate_percent: data.gst.treatment === "not_applicable" ? null : data.gst.rate_percent,
          amount_inr: gstAmount,
        },
        product_subtotal_inr: productSubtotal,
        charges_subtotal_inr: chargesSubtotal,
        pre_tax_total_inr: preTaxTotal,
        final_total_inr: finalTotal,
        per_recipient_inr: roundCurrency(finalTotal / quotation.recipient_count),
        terms_note: data.terms_note,
        confirmed_by: new Types.ObjectId(req.user!.id),
        confirmed_at: new Date(),
      };
      quotation.final_terms = finalTerms;
      quotation.status = "sent";
      await fs.promises.mkdir(quotationsDirectory, { recursive: true });
      const fileName = `final_quotation_${crypto.randomUUID()}.pdf`;
      generatedFile = path.join(quotationsDirectory, fileName);
      quotation.final_pdf_path = `quotations/${fileName}`;
      await createFinalQuotationPdf(generatedFile, quotation);
      await quotation.save({ session });
      await AuditEvent.create([{
        admin_id: req.user!.id,
        action: "finalize_quotation",
        entity_type: "quotation",
        entity_id: quotation._id,
        previous_values: { status: previousStatus },
        new_values: {
          status: quotation.status,
          final_total_inr: finalTotal,
          recipient_count: quotation.recipient_count,
          final_pdf_path: quotation.final_pdf_path,
        },
      }], { session });
      response = quotation;
    });
    if (!response) throw new Error("Quotation finalisation did not return a saved record.");
    res.json({ quotation: response });
  } catch (error) {
    if (generatedFile) await fs.promises.unlink(generatedFile).catch(() => undefined);
    const status = (error as { status?: number }).status;
    if (status) {
      res.status(status).json({ error: (error as Error).message });
      return;
    }
    next(error);
  } finally {
    await session.endSession();
  }
}

export async function listAdminEnquiries(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === "string") filter.status = req.query.status;
    const [enquiries, total] = await Promise.all([
      Enquiry.find(filter)
        .populate("user_id", "name email company_name")
        .populate("quotation_id", "quotation_reference status recipient_count company_details.legal_name pricing final_terms")
        .sort({ submitted_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Enquiry.countDocuments(filter),
    ]);
    res.json({ enquiries, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function getAdminEnquiry(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid enquiry id" });
      return;
    }
    const [enquiry, notes] = await Promise.all([
      Enquiry.findById(String(req.params.id))
        .populate("user_id", "name email company_name phone")
        .populate("quotation_id")
        .lean(),
      AdminNote.find({ entity_type: "enquiry", entity_id: String(req.params.id) })
        .populate("author_id", "name email")
        .sort({ created_at: -1 })
        .lean(),
    ]);
    if (!enquiry) {
      res.status(404).json({ error: "Enquiry not found" });
      return;
    }
    res.json({ enquiry, notes });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminEnquiry(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid enquiry id" });
      return;
    }
    const data = AdminStatusSchema.parse(req.body);
    const allowed = ["pending_review", "in_review", "awaiting_customer_info", "responded", "accepted", "declined", "closed"];
    if (!allowed.includes(data.status)) {
      res.status(400).json({ error: "Invalid enquiry status" });
      return;
    }
    const enquiry = await Enquiry.findById(String(req.params.id));
    if (!enquiry) {
      res.status(404).json({ error: "Enquiry not found" });
      return;
    }
    if (data.status === "accepted") {
      const quotation = await Quotation.findOne({
        _id: enquiry.quotation_id,
        user_id: enquiry.user_id,
        status: "accepted",
        final_terms: { $exists: true },
      });
      if (!quotation) {
        res.status(409).json({ error: "The customer must accept confirmed quotation terms before accepting this enquiry." });
        return;
      }
    }
    const previousStatus = enquiry.status;
    enquiry.status = data.status as typeof enquiry.status;
    if (data.public_response !== undefined) enquiry.public_response = data.public_response;
    await enquiry.save();
    await AuditEvent.create({
      admin_id: req.user!.id,
      action: "update_enquiry",
      entity_type: "enquiry",
      entity_id: enquiry._id,
      previous_values: { status: previousStatus },
      new_values: { status: enquiry.status, public_response: enquiry.public_response },
    });
    res.json({ enquiry });
  } catch (error) {
    next(error);
  }
}

export async function listAdminOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === "string") filter.status = req.query.status;
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate("user_id", "name email company_name")
        .populate("quotation_id", "quotation_reference status company_details.legal_name final_terms")
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);
    res.json({ orders, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function getAdminOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid order id" });
      return;
    }
    const order = await Order.findById(String(req.params.id))
      .populate("user_id", "name email company_name phone")
      .populate("quotation_id", "quotation_reference status company_details final_terms")
      .populate("enquiry_id", "enquiry_reference status")
      .lean();
    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    const notes = await AdminNote.find({ entity_type: "order", entity_id: String(req.params.id) })
      .populate("author_id", "name email")
      .sort({ created_at: -1 })
      .lean();
    res.json({ order, notes });
  } catch (error) {
    next(error);
  }
}

export async function createAdminOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = CreateAdminOrderSchema.parse(req.body);
    const quotationId = data.quotation_id;
    if (!isObjectId(quotationId)) {
      res.status(400).json({ error: "Valid quotation_id is required" });
      return;
    }
    const session = await Order.db.startSession();
    let createdOrder: InstanceType<typeof Order> | null = null;
    try {
      await session.withTransaction(async () => {
        const quotation = await Quotation.findById(quotationId).session(session);
        if (!quotation || quotation.status !== "accepted" || !quotation.final_terms) {
          const error = new Error("Only customer-accepted quotations with confirmed final terms can become orders.");
          Object.assign(error, { status: 409 });
          throw error;
        }
        const hamper = await Hamper.findOne({
          _id: quotation.hamper_id,
          user_id: quotation.user_id,
        }).session(session);
        if (!hamper) {
          const error = new Error("The quotation's customer-owned hamper is no longer available.");
          Object.assign(error, { status: 409 });
          throw error;
        }
        const reference = `VO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
        const order = new Order({
          user_id: quotation.user_id,
          hamper_id: hamper._id,
          quotation_id: quotation._id,
          ...(quotation.enquiry_id ? { enquiry_id: quotation.enquiry_id } : {}),
          order_reference: reference,
          recipient_count: quotation.recipient_count,
          unit_price_inr: quotation.final_terms.per_recipient_inr,
          total_price_inr: quotation.final_terms.final_total_inr,
          status: "placed",
          status_history: [{ status: "placed", changed_at: new Date() }],
          confirmed_at: new Date(),
          confirmed_by: req.user!.id,
          order_snapshot: {
            hamper_name: quotation.hamper_name,
            occasion: quotation.occasion,
            recipient_count: quotation.recipient_count,
            products: quotation.products.map((product) => {
              const confirmed = quotation.final_terms!.products.find(
                (price) => price.product_id === product.product_id
              );
              if (!confirmed) throw new Error(`Confirmed price missing for ${product.product_id}.`);
              return {
                product_id: product.product_id,
                product_name: product.product_name,
                unit_price_inr: confirmed.unit_price_inr,
                quantity_per_hamper: product.quantity_per_hamper,
                total_quantity: product.total_quantity,
                subtotal_inr: roundCurrency(confirmed.unit_price_inr * product.total_quantity),
              };
            }),
            product_positions: quotation.product_positions.map((position) => ({ ...position })),
            personalisation: { ...quotation.personalisation },
            company_details: { ...quotation.company_details },
          },
        });
        await order.save({ session });
        await AuditEvent.create([{
          admin_id: req.user!.id,
          action: "create_order_from_accepted_quotation",
          entity_type: "order",
          entity_id: order._id,
          new_values: {
            order_reference: order.order_reference,
            quotation_reference: quotation.quotation_reference,
            total_price_inr: order.total_price_inr,
          },
        }], { session });
        createdOrder = order;
      });
      if (!createdOrder) throw new Error("Order creation did not return a saved record.");
      res.status(201).json({ order: createdOrder });
    } catch (error) {
      if ((error as { status?: number }).status) {
        res.status((error as { status: number }).status).json({ error: (error as Error).message });
        return;
      }
      if ((error as { code?: number }).code === 11000) {
        res.status(409).json({ error: "An order already exists for this accepted quotation." });
        return;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  } catch (error) {
    next(error);
  }
}

const transitions: Record<OrderStatus, OrderStatus[]> = {
  placed: ["processing", "cancelled"],
  processing: ["preparing", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export async function updateAdminOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid order id" });
      return;
    }
    const data = AdminStatusSchema.parse(req.body);
    if (!["placed", "processing", "preparing", "shipped", "out_for_delivery", "delivered", "cancelled"].includes(data.status)) {
      res.status(400).json({ error: "Invalid order status" });
      return;
    }
    const order = await Order.findById(String(req.params.id));
    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    const nextStatus = data.status as OrderStatus;
    if (order.status !== nextStatus && !transitions[order.status].includes(nextStatus)) {
      res.status(409).json({ error: `Order cannot transition from ${order.status} to ${nextStatus}.` });
      return;
    }
    const previousValues = {
      status: order.status,
      tracking_number: order.tracking_number,
      courier_name: order.courier_name,
      estimated_delivery_date: order.estimated_delivery_date,
    };
    if (order.status !== nextStatus) {
      order.status = nextStatus;
      order.status_history = [
        ...(order.status_history ?? []),
        {
          status: nextStatus,
          changed_at: new Date(),
          ...(data.customer_note ? { customer_note: data.customer_note } : {}),
        },
      ];
    } else if (data.customer_note && order.status_history?.length) {
      order.status_history[order.status_history.length - 1].customer_note = data.customer_note;
    }
    if (data.tracking_number !== undefined) order.tracking_number = data.tracking_number;
    if (data.courier_name !== undefined) order.courier_name = data.courier_name;
    if (data.estimated_delivery_date !== undefined) {
      order.estimated_delivery_date = data.estimated_delivery_date ? new Date(data.estimated_delivery_date) : undefined;
    }
    await order.save();
    await AuditEvent.create({
      admin_id: req.user!.id,
      action: "update_order_tracking",
      entity_type: "order",
      entity_id: order._id,
      previous_values: previousValues,
      new_values: {
        status: order.status,
        tracking_number: order.tracking_number,
        courier_name: order.courier_name,
        estimated_delivery_date: order.estimated_delivery_date,
      },
    });
    res.json({ order });
  } catch (error) {
    next(error);
  }
}

export async function listAdminFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter: Record<string, unknown> = {};
    if (typeof req.query.review_status === "string") filter.review_status = req.query.review_status;
    const [feedback, total] = await Promise.all([
      Feedback.find(filter)
        .select("+admin_response")
        .populate("user_id", "name email company_name")
        .sort({ submitted_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Feedback.countDocuments(filter),
    ]);
    res.json({ feedback, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function reviewAdminFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isObjectId(String(req.params.id))) {
      res.status(400).json({ error: "Invalid feedback id" });
      return;
    }
    const data = FeedbackReviewSchema.parse(req.body);
    const feedback = await Feedback.findById(String(req.params.id)).select("+admin_response");
    if (!feedback) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    const previousValues = {
      review_status: feedback.review_status,
      admin_response: feedback.admin_response,
    };
    feedback.review_status = data.review_status;
    if (data.admin_response !== undefined) feedback.admin_response = data.admin_response;
    await feedback.save();
    await AuditEvent.create({
      admin_id: req.user!.id,
      action: "review_feedback",
      entity_type: "feedback",
      entity_id: feedback._id,
      previous_values: previousValues,
      new_values: { review_status: feedback.review_status, admin_response: feedback.admin_response },
    });
    res.json({ feedback });
  } catch (error) {
    next(error);
  }
}

export async function addAdminNote(req: Request, res: Response, next: NextFunction) {
  try {
    const entityType = String(req.params.entityType) as "quotation" | "enquiry" | "order" | "feedback";
    const entityId = String(req.params.id);
    if (!["quotation", "enquiry", "order", "feedback"].includes(entityType) || !isObjectId(entityId)) {
      res.status(400).json({ error: "Invalid note target" });
      return;
    }
    const exists = entityType === "quotation"
      ? await Quotation.exists({ _id: entityId })
      : entityType === "enquiry"
        ? await Enquiry.exists({ _id: entityId })
        : entityType === "order"
          ? await Order.exists({ _id: entityId })
          : await Feedback.exists({ _id: entityId });
    if (!exists) {
      res.status(404).json({ error: `${entityType} not found` });
      return;
    }
    const { note } = AdminNoteSchema.parse(req.body);
    const savedNote = await AdminNote.create({
      entity_type: entityType,
      entity_id: entityId,
      author_id: req.user!.id,
      note,
    });
    await AuditEvent.create({
      admin_id: req.user!.id,
      action: "add_internal_note",
      entity_type: entityType === "quotation" ? "quotation" : entityType,
      entity_id: entityId,
      new_values: { note_id: savedNote._id.toString() },
    });
    res.status(201).json({ note: savedNote });
  } catch (error) {
    next(error);
  }
}
