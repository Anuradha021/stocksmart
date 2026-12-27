import { Role } from '@prisma/client';

// The doc lets the owner create Manager, Staff and Auditor accounts; a second Owner
// can only come from the seed script, never through the API.
export const MANAGEABLE_ROLES = [Role.MANAGER, Role.STAFF, Role.AUDITOR] as const;

export type ManageableRole = (typeof MANAGEABLE_ROLES)[number];
