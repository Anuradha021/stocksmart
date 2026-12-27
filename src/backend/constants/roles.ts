import { Role } from '@prisma/client';

// The doc lets the owner create Manager, Staff and Auditor accounts; a second Owner
// can only come from the seed script, never through the API.
export const MANAGEABLE_ROLES = [Role.MANAGER, Role.STAFF, Role.AUDITOR] as const;

export type ManageableRole = (typeof MANAGEABLE_ROLES)[number];

// Role groups from the doc's "Access summary" table, named after what they may do.
export const CATALOGUE_MANAGER_ROLES = [Role.OWNER, Role.MANAGER] as const;
export const SUPPLIER_VIEWER_ROLES = [Role.OWNER, Role.MANAGER, Role.AUDITOR] as const;
export const STOCK_MANAGER_ROLES = [Role.OWNER, Role.MANAGER] as const;
export const STOCK_RECORD_VIEWER_ROLES = [Role.OWNER, Role.MANAGER, Role.AUDITOR] as const;
export const SELLER_ROLES = [Role.OWNER, Role.MANAGER, Role.STAFF] as const;
export const SALE_CANCELLER_ROLES = [Role.OWNER, Role.MANAGER] as const;
export const AUDIT_LOG_VIEWER_ROLES = [Role.OWNER, Role.AUDITOR] as const;
export const ALERT_MANAGER_ROLES = [Role.OWNER, Role.MANAGER] as const;
export const REPORT_VIEWER_ROLES = [Role.OWNER, Role.MANAGER, Role.AUDITOR] as const;
export const REORDER_PLANNER_ROLES = [Role.OWNER, Role.MANAGER] as const;
