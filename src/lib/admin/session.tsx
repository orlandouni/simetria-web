"use client";

import { createContext, useContext } from "react";

export type AdminSession = {
  email: string;
  /** Valor "sub::username" que Amplify usa como owner. */
  ownerKey: string;
  /** Perfil del equipo de la persona (id de TeamMember). */
  memberId: string;
  memberName: string;
  groups: string[];
  /** Rol principal: admin si lo tiene, si no el primer grupo del equipo. */
  role: string;
  isAdmin: boolean;
};

export const SessionContext = createContext<AdminSession>({
  email: "",
  ownerKey: "",
  memberId: "",
  memberName: "",
  groups: [],
  role: "",
  isAdmin: false,
});

export const useSession = () => useContext(SessionContext);

/** Qué secciones ve cada rol. */
export function canSee(role: string, section: string): boolean {
  if (role === "admin") return true;
  const team: Record<string, string[]> = {
    community: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos", "reportes"],
    disenador: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos"],
    creador: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos"],
    fotografo: ["resumen", "tareas", "clientes", "contenido", "fotoshoots", "proyectos"],
  };
  return team[role]?.includes(section) ?? false;
}
