import { Document, model, Schema, Types } from "mongoose";

export interface IEnquiry extends Document {
  user_id: Types.ObjectId;
  quotation_id: Types.ObjectId;
  hamper_id: Types.ObjectId;
  enquiry_reference: string;
  quotation_reference: string;
  status:
    | "pending_review"
    | "in_review"
    | "awaiting_customer_info"
    | "responded"
    | "accepted"
    | "declined"
    | "closed";
  public_response?: string;
  submitted_at: Date;
}

const EnquirySchema = new Schema<IEnquiry>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
    quotation_id: { type: Schema.Types.ObjectId, ref: "Quotation", required: true },
    hamper_id: { type: Schema.Types.ObjectId, ref: "Hamper", required: true },
    enquiry_reference: { type: String, required: true, unique: true },
    quotation_reference: { type: String, required: true },
    status: {
      type: String,
      enum: [
        "pending_review",
        "in_review",
        "awaiting_customer_info",
        "responded",
        "accepted",
        "declined",
        "closed",
      ],
      default: "pending_review",
    },
    public_response: { type: String, trim: true, maxlength: 2000 },
    submitted_at: { type: Date, default: Date.now },
  },
  { collection: "enquiries", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

EnquirySchema.index({ user_id: 1, submitted_at: -1 });
EnquirySchema.index({ user_id: 1, quotation_id: 1 }, { unique: true });

export const Enquiry = model<IEnquiry>("Enquiry", EnquirySchema);
