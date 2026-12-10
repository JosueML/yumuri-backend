export const ROLES = ['admin', 'staff', 'viewer'] as const;
export type Rol = (typeof ROLES)[number];

/** Atajos para los permisos más comunes. */
export const TODOS_LOS_ROLES: Rol[] = ['admin', 'staff', 'viewer'];
export const GESTION: Rol[] = ['admin', 'staff'];
export const SOLO_ADMIN: Rol[] = ['admin'];
