import { Types } from "mongoose";
import { AuditEvent, AuditEntityType } from "../models/AuditEvent";

export async function recordAdminAction(input: {
  adminId: string;
  action: string;
  entityType: AuditEntityType;
  entityId: Types.ObjectId | string;
  previousValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
}): Promise<void> {
  await AuditEvent.create({
    admin_id: input.adminId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    previous_values: input.previousValues,
    new_values: input.newValues,
  });
}
