import bcrypt from "bcryptjs";
import { Document, model, Schema } from "mongoose";

export interface IUser extends Document {
  email: string;
  name: string;
  password: string;
  role: "customer" | "admin";
  company_name: string;
  phone: string;
  company_address: string;
  delivery_address: string;
  comparePassword(candidate: string): Promise<boolean>;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    company_name: { type: String, default: "", trim: true, maxlength: 160 },
    phone: { type: String, default: "", trim: true, maxlength: 30 },
    company_address: { type: String, default: "", trim: true, maxlength: 500 },
    delivery_address: { type: String, default: "", trim: true, maxlength: 500 },
  },
  { collection: "users", timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

UserSchema.pre("save", async function hashPassword() {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

UserSchema.methods.comparePassword = function comparePassword(candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

export const User = model<IUser>("User", UserSchema);
