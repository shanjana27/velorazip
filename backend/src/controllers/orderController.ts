import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { Order } from "../models/Order";

const customerOrderFields =
  "hamper_id quotation_id enquiry_id order_reference recipient_count unit_price_inr total_price_inr " +
  "status status_history tracking_number courier_name estimated_delivery_date order_snapshot created_at updated_at";

export function createOrder(_req: Request, res: Response) {
  res.status(409).json({
    error: "Orders can only be created after confirmation through an authorized order-management workflow.",
  });
}

export async function listOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    const orders = await Order.find({ user_id: userId })
      .select(customerOrderFields)
      .sort({ created_at: -1 })
      .populate({
        path: "hamper_id",
        match: { user_id: userId },
        select: "name occasion recipient_type recipient_count budget_per_person_inr selected_products product_quantities personalisation",
      })
      .populate({
        path: "quotation_id",
        match: { user_id: userId },
        select: "quotation_reference status company_details",
      })
      .populate({
        path: "enquiry_id",
        match: { user_id: userId },
        select: "status created_at",
      })
      .lean();
    res.json({ orders });
  } catch (error) {
    next(error);
  }
}

export async function getOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = String(req.params.id);
    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ error: "Invalid order id" });
      return;
    }
    const userId = req.user?.id;
    const order = await Order.findOne({ _id: orderId, user_id: userId })
      .select(customerOrderFields)
      .populate({
        path: "hamper_id",
        match: { user_id: userId },
        select: "name occasion recipient_type recipient_count budget_per_person_inr selected_products product_quantities personalisation",
      })
      .populate({
        path: "quotation_id",
        match: { user_id: userId },
        select: "quotation_reference status company_details",
      })
      .populate({
        path: "enquiry_id",
        match: { user_id: userId },
        select: "status created_at",
      })
      .lean();
    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    res.json(order);
  } catch (error) {
    next(error);
  }
}
