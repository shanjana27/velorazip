import { Document, model, Schema, Types } from "mongoose";

export type AuditEntityType =
  | "product"
  | "inventory"
  | "supplier"
  | "supplier_pricing"
  | "commercial_pricing"
  | "quotation"
  | "enquiry"
  | "order"
  | "feedback"
  | "customer"
  | "system";

export interface IAuditEvent extends Document {
  admin_id: Types.ObjectId;
  action: string;
  entity_type: AuditEntityType;
  entity_id: Types.ObjectId;
  previous_values?: Record<string, unknown>;
  new_values?: Record<string, unknown>;
}

const AuditEventSchema = new Schema<IAuditEvent>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: { type: String, required: true, trim: true, maxlength: 100 },
    entity_type: {
      type: String,
      required: true,
      enum: [
        "product",
        "inventory",
        "supplier",
        "supplier_pricing",
        "commercial_pricing",
        "quotation",
        "enquiry",
        "order",
        "feedback",
        "customer",
        "system",
      ],
      index: true,
    },
    entity_id: { type: Schema.Types.ObjectId, required: true, index: true },
    previous_values: { type: Schema.Types.Mixed },
    new_values: { type: Schema.Types.Mixed },
  },
  { collection: "audit_events", timestamps: { createdAt: "created_at", updatedAt: false } }
);

AuditEventSchema.index({ created_at: -1 });

export const AuditEvent = model<IAuditEvent>("AuditEvent", AuditEventSchema);
