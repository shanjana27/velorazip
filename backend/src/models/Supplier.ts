import { Document, model, Schema } from "mongoose";

export interface ISupplier extends Document {
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  active: boolean;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    contact_person: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30 },
    address: { type: String, trim: true, maxlength: 500 },
    notes: { type: String, trim: true, maxlength: 1000 },
    active: { type: Boolean, default: true },
  },
  { collection: "suppliers", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

SupplierSchema.index({ name: 1 }, { unique: true });

export const Supplier = model<ISupplier>("Supplier", SupplierSchema);
