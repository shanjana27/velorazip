import { Request, Response, NextFunction } from "express";
import { Feedback } from "../models/Feedback";
import { Hamper } from "../models/Hamper";
import { FeedbackSchema } from "../utils/validate";
import { Types } from "mongoose";

export async function submitFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const data = FeedbackSchema.parse(req.body);
    if (data.hamper_id) {
      if (!Types.ObjectId.isValid(data.hamper_id)) {
        res.status(400).json({ error: "Invalid hamper_id" });
        return;
      }
      const hamper = await Hamper.findOne({ _id: data.hamper_id, user_id: req.user?.id });
      if (!hamper) {
        res.status(404).json({ error: "Hamper not found" });
        return;
      }
    }
    const feedback = await Feedback.create({
      ...data,
      user_id: req.user?.id,
    });
    res.status(201).json(feedback);
  } catch (err) {
    next(err);
  }
}

export async function listFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const feedback = await Feedback.find({ user_id: req.user?.id })
      .select("+admin_response")
      .sort({ submitted_at: -1 })
      .lean();
    res.json({ feedback });
  } catch (err) {
    next(err);
  }
}

export async function getFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const feedbackId = String(req.params.id);
    if (!Types.ObjectId.isValid(feedbackId)) {
      res.status(400).json({ error: "Invalid feedback id" });
      return;
    }
    const feedback = await Feedback.findOne({
      _id: feedbackId,
      user_id: req.user?.id,
    }).select("+admin_response").lean();
    if (!feedback) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    res.json({ feedback });
  } catch (err) {
    next(err);
  }
}
