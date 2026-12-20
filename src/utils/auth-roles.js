/** Roles that may see and use the admin tools. Anyone else (members, no role) may not. */
export const STAFF_ROLES = ["admin", "editor"];

export const isStaffRole = (role) => STAFF_ROLES.includes(role);
