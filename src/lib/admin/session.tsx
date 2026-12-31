"use client";

import { createContext, useContext } from "react";
import { ADMIN_GROUPS } from "@/lib/admin/constants";

export type AdminSession = {
  email: string;
  /** Valor "sub::username" que Amplify usa como owner. */
  ownerKey: string;
  /** Perfil del equipo de la persona (id de TeamMember). */
  memberId: string;
  memberName: string;
  groups: string[];
  /** Rol principal: uno de acceso total si lo tiene, si no el primer grupo del equipo. */
  role: string;
  /** Acceso total: grupo admin, desarrollador o disenador. */
  isAdmin: boolean;
  /** Puede asignarle tareas a otra persona: grupo admin o desarrollador. */
  canAssign: boolean;
};

export const SessionContext = createContext<AdminSession>({
  email: "",
  ownerKey: "",
  memberId: "",
  memberName: "",
  groups: [],
  role: "",
  isAdmin: false,
  canAssign: false,
});

export const useSession = () => useContext(SessionContext);

/** Si la tarea es de la persona que está usando el panel (por su perfil o por su usuario). */
export function isMyTask(
  session: AdminSession,
  task: { assigneeId: string; assigneeOwner: string }
): boolean {
  return task.assigneeOwner === session.ownerKey || (!!session.memberId && task.assigneeId === session.memberId);
}

/** Qué secciones ve cada rol. */
export function canSee(role: string, section: string): boolean {
  if (ADMIN_GROUPS.includes(role)) return true;
  const team: Record<string, string[]> = {
    community: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos", "reportes"],
    creador: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos"],
    fotografo: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos", "portafolio"],
  };
  return team[role]?.includes(section) ?? false;
}
