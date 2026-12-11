import { Document, model, Schema, Types } from "mongoose";

export type AdminNoteEntity = "quotation" | "enquiry" | "order" | "feedback" | "customer";

export interface IAdminNote extends Document {
  entity_type: AdminNoteEntity;
  entity_id: Types.ObjectId;
  author_id: Types.ObjectId;
  note: string;
}

const AdminNoteSchema = new Schema<IAdminNote>(
  {
    entity_type: {
      type: String,
      required: true,
      enum: ["quotation", "enquiry", "order", "feedback", "customer"],
      index: true,
    },
    entity_id: { type: Schema.Types.ObjectId, required: true, index: true },
    author_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
    note: { type: String, required: true, trim: true, maxlength: 3000 },
  },
  { collection: "admin_notes", timestamps: { createdAt: "created_at", updatedAt: false } }
);

AdminNoteSchema.index({ entity_type: 1, entity_id: 1, created_at: -1 });

export const AdminNote = model<IAdminNote>("AdminNote", AdminNoteSchema);
