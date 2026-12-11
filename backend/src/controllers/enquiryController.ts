import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { Enquiry } from "../models/Enquiry";
import { Quotation } from "../models/Quotation";
import { CreateEnquirySchema } from "../utils/validate";

async function markQuotationPendingReview(
  quotationId: Types.ObjectId,
  userId: string,
  enquiryId: Types.ObjectId
): Promise<void> {
  await Quotation.updateOne(
    { _id: quotationId, user_id: userId },
    { $set: { status: "pending_review", enquiry_id: enquiryId } }
  );
}

export async function submitEnquiry(req: Request, res: Response, next: NextFunction) {
  try {
    const data = CreateEnquirySchema.parse(req.body);
    if (!Types.ObjectId.isValid(data.quotation_id)) {
      res.status(400).json({ error: "Invalid quotation_id" });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const quotation = await Quotation.findOne({ _id: data.quotation_id, user_id: userId });
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    if (!quotation.quotation_reference || !quotation.pricing || !quotation.company_details || !quotation.products?.length) {
      res.status(409).json({ error: "This historical quotation cannot be submitted; create a current estimate first" });
      return;
    }

    const existing = await Enquiry.findOne({ user_id: userId, quotation_id: quotation._id });
    if (existing) {
      await markQuotationPendingReview(quotation._id, userId, existing._id);
      res.json({ enquiry: existing, duplicate: true });
      return;
    }

    let enquiry;
    try {
      enquiry = await Enquiry.create({
        user_id: userId,
        quotation_id: quotation._id,
        hamper_id: quotation.hamper_id,
        enquiry_reference: `VE-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${new Types.ObjectId().toString().slice(-8).toUpperCase()}`,
        quotation_reference: quotation.quotation_reference,
        status: "pending_review",
      });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      enquiry = await Enquiry.findOne({ user_id: userId, quotation_id: quotation._id });
      if (!enquiry) throw error;
    }

    await markQuotationPendingReview(quotation._id, userId, enquiry._id);
    res.status(201).json({ enquiry, duplicate: false });
  } catch (error) {
    next(error);
  }
}

export async function listEnquiries(req: Request, res: Response, next: NextFunction) {
  try {
    const enquiries = await Enquiry.find({ user_id: req.user?.id }).sort({ submitted_at: -1 });
    res.json({ enquiries });
  } catch (error) {
    next(error);
  }
}

export async function getEnquiry(req: Request, res: Response, next: NextFunction) {
  try {
    const enquiryId = String(req.params.id);
    if (!Types.ObjectId.isValid(enquiryId)) {
      res.status(400).json({ error: "Invalid enquiry id" });
      return;
    }
    const enquiry = await Enquiry.findOne({ _id: enquiryId, user_id: req.user?.id });
    if (!enquiry) {
      res.status(404).json({ error: "Enquiry not found" });
      return;
    }
    res.json({ enquiry });
  } catch (error) {
    next(error);
  }
}
