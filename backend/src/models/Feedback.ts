import { Schema, model, Document, Types } from "mongoose";

export interface IFeedback extends Document {
  user_id: Types.ObjectId;
  hamper_id?: Types.ObjectId;
  category?: "product_quality" | "hamper_design" | "delivery" | "overall_experience";
  rating?: number;
  comments?: string;
  occasion?: string;
  budget_per_person?: number;
  recipient_count?: number;
  selected_products?: string[];
  packaging?: string;
  ribbon?: string;
  gift_card?: boolean;
  overall_rating?: number;
  product_satisfaction?: number;
  design_satisfaction?: number;
  feedback_comments?: string;
  review_status: "received" | "reviewed";
  admin_response?: string;
  submitted_at: Date;
}

const FeedbackSchema = new Schema<IFeedback>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    hamper_id: { type: Schema.Types.ObjectId, ref: "Hamper" },
    category: { type: String, enum: ["product_quality", "hamper_design", "delivery", "overall_experience"] },
    rating: { type: Number, min: 1, max: 5 },
    comments: { type: String, maxlength: 2000 },
    occasion: { type: String, trim: true },
    budget_per_person: { type: Number, min: 1 },
    recipient_count: { type: Number, min: 1 },
    selected_products: { type: [String], default: undefined },
    packaging: String,
    ribbon: String,
    gift_card: { type: Boolean },
    overall_rating: { type: Number, min: 1, max: 5 },
    product_satisfaction: { type: Number, min: 1, max: 5 },
    design_satisfaction: { type: Number, min: 1, max: 5 },
    feedback_comments: { type: String, maxlength: 2000 },
    review_status: { type: String, enum: ["received", "reviewed"], default: "received" },
    admin_response: { type: String, trim: true, maxlength: 2000, select: false },
    submitted_at: { type: Date, default: Date.now },
  },
  { collection: "feedback", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

FeedbackSchema.index({ hamper_id: 1, submitted_at: -1 });
FeedbackSchema.index({ user_id: 1, submitted_at: -1 });

export const Feedback = model<IFeedback>("Feedback", FeedbackSchema);
