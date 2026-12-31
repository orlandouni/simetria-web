"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { fetchAuthSession, fetchUserAttributes, getCurrentUser, signOut } from "aws-amplify/auth";
import {
  LayoutDashboard,
  Users,
  Inbox,
  CalendarDays,
  BarChart3,
  Images,
  LogOut,
  Menu,
  X,
  ListChecks,
  Wallet,
  FileText,
  UserCog,
  KanbanSquare,
  Camera,
  Tags,
  FileSignature,
  FolderOpen,
} from "lucide-react";
import "@/lib/amplifyClient";
import { adminClient, errorMessage, listAll } from "@/lib/admin/client";
import { ADMIN_GROUPS, ASSIGN_GROUPS, ROLES, TEAM_GROUPS, labelOf } from "@/lib/admin/constants";
import { SessionContext, canSee, type AdminSession } from "@/lib/admin/session";
import { rememberPath } from "@/lib/admin/nextPath";
import { Button, Field, inputClass } from "@/components/admin/ui";

const nav = [
  { href: "/admin", section: "resumen", label: "Resumen", icon: LayoutDashboard },
  { href: "/admin/tareas", section: "tareas", label: "Tareas", icon: ListChecks },
  { href: "/admin/leads", section: "leads", label: "Leads", icon: Inbox },
  { href: "/admin/clientes", section: "clientes", label: "Clientes", icon: Users },
  { href: "/admin/contenido", section: "contenido", label: "Calendario", icon: CalendarDays },
  { href: "/admin/fotoshoots", section: "fotoshoots", label: "Fotoshoots", icon: Camera },
  { href: "/admin/materiales", section: "materiales", label: "Materiales", icon: FolderOpen },
  { href: "/admin/reportes", section: "reportes", label: "Reportes", icon: BarChart3 },
  { href: "/admin/proyectos", section: "proyectos", label: "Proyectos y tickets", icon: KanbanSquare },
  { href: "/admin/cobros", section: "cobros", label: "Cobros", icon: Wallet },
  { href: "/admin/cotizaciones", section: "cotizaciones", label: "Cotizaciones", icon: FileText },
  { href: "/admin/contratos", section: "contratos", label: "Contratos", icon: FileSignature },
  { href: "/admin/catalogo", section: "catalogo", label: "Catálogo y precios", icon: Tags },
  { href: "/admin/equipo", section: "equipo", label: "Equipo", icon: UserCog },
  { href: "/admin/portafolio", section: "portafolio", label: "Portafolio web", icon: Images },
];

function sectionOf(pathname: string): string {
  if (pathname === "/admin") return "resumen";
  return nav.find((n) => n.href !== "/admin" && pathname.startsWith(n.href))?.section ?? "resumen";
}

type GuardState = "checking" | "ok" | "forbidden" | "profile";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/admin/login";
  const [state, setState] = useState<GuardState>("checking");
  const [session, setSession] = useState<AdminSession>({
    email: "",
    ownerKey: "",
    memberId: "",
    memberName: "",
    groups: [],
    role: "",
    isAdmin: false,
    canAssign: false,
  });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (isLogin) return;
    let cancelled = false;
    (async () => {
      try {
        const user = await getCurrentUser();
        const [auth, attrs] = await Promise.all([fetchAuthSession(), fetchUserAttributes()]);
        const groups =
          (auth.tokens?.accessToken.payload["cognito:groups"] as string[] | undefined) ?? [];
        const adminRole = ADMIN_GROUPS.find((g) => groups.includes(g));
        const role = adminRole ?? TEAM_GROUPS.find((g) => groups.includes(g)) ?? "";
        const email = (attrs.email ?? user.signInDetails?.loginId ?? user.username).toLowerCase();
        const ownerKey = `${user.userId}::${user.username}`;
        const base: AdminSession = {
          email,
          ownerKey,
          memberId: "",
          memberName: "",
          groups,
          role,
          isAdmin: Boolean(adminRole),
          canAssign: ASSIGN_GROUPS.some((g) => groups.includes(g)),
        };
        if (cancelled) return;
        if (!role && groups.includes("cliente")) {
          router.replace("/portal");
          return;
        }
        if (!role) {
          setSession(base);
          setState("forbidden");
          return;
        }
        const members = await listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken }));
        // Primero por usuario de Cognito; si no, por correo (por si el usuario se
        // volvió a crear o el perfil se hizo con otra cuenta del mismo correo).
        let me = members.find((m) => m.owner === ownerKey);
        if (!me) {
          me = members.find((m) => m.email?.toLowerCase() === email);
          if (me && adminRole) {
            // Liga el perfil a esta cuenta para que las tareas le lleguen.
            await adminClient.models.TeamMember.update({ id: me.id, owner: ownerKey }).catch(() => null);
          }
        }
        if (cancelled) return;
        if (me) {
          setSession({ ...base, memberId: me.id, memberName: me.name });
          setState("ok");
        } else {
          setSession(base);
          setState("profile");
        }
      } catch {
        if (!cancelled) {
          rememberPath(); // para volver aquí después de entrar (ej. desde un correo)
          router.replace("/admin/login");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLogin, router]);

  if (isLogin) return <>{children}</>;

  async function handleSignOut() {
    await signOut();
    router.replace("/admin/login");
  }

  if (state === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
          Verificando sesión...
        </p>
      </main>
    );
  }

  if (state === "forbidden") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md text-center">
          <h1 className="font-display text-2xl font-bold text-ink">Sin acceso</h1>
          <p className="mt-3 text-sm text-ink/60">
            Tu usuario ({session.email}) no pertenece a ningún grupo del panel. Pide a un
            administrador que te agregue en Cognito a uno de estos grupos: admin, desarrollador, community,
            disenador, creador o fotografo. Luego cierra sesión y vuelve a entrar.
          </p>
          <button
            onClick={handleSignOut}
            className="mt-6 rounded-full border border-ink/20 px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink"
          >
            Cerrar sesión
          </button>
        </div>
      </main>
    );
  }

  if (state === "profile") {
    return (
      <ProfileSetup
        session={session}
        onDone={(memberId, memberName) => {
          setSession((s) => ({ ...s, memberId, memberName }));
          setState("ok");
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const section = sectionOf(pathname);
  const allowed = canSee(session.role, section);
  const visibleNav = nav.filter((n) => canSee(session.role, n.section));

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const sidebar = (
    <nav className="flex h-full min-h-0 flex-col">
      <Link href="/admin" className="shrink-0 px-3 font-display text-lg font-bold tracking-tight text-ink">
        SIMETRÍA <span className="font-mono text-[10px] font-normal text-ink/40">ADMIN</span>
      </Link>
      {/* La lista hace scroll si no cabe; el usuario y "Cerrar sesión" quedan fijos abajo */}
      <ul className="mt-6 min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {visibleNav.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className={`flex items-center gap-3 rounded-sm px-3 py-1.5 text-sm transition-colors ${
                isActive(href)
                  ? "bg-azul text-paper"
                  : "text-ink/70 hover:bg-ink/5 hover:text-ink"
              }`}
            >
              <Icon size={16} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-3 shrink-0 border-t border-ink/10 pt-3">
        <p className="truncate px-3 text-sm font-medium text-ink">{session.memberName}</p>
        <p className="truncate px-3 text-xs text-ink/50">{labelOf(ROLES, session.role)}</p>
        <button
          onClick={handleSignOut}
          className="mt-2 flex w-full items-center gap-3 rounded-sm px-3 py-2 text-sm text-ink/70 hover:bg-ink/5"
        >
          <LogOut size={16} /> Cerrar sesión
        </button>
        <Link href="/" className="mt-1 block px-3 py-1 text-xs text-ink/40 hover:text-ink">
          Ver sitio público
        </Link>
      </div>
    </nav>
  );

  return (
    <SessionContext.Provider value={session}>
      <div className="min-h-screen bg-paper print:bg-white">
        {/* Barra superior en móvil */}
        <div className="sticky top-0 z-[55] flex items-center justify-between border-b border-ink/10 bg-card px-4 py-3 md:hidden print:hidden">
          <span className="font-display font-bold text-ink">SIMETRÍA admin</span>
          <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Abrir menú">
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {menuOpen && (
          <div
            className="fixed inset-0 z-50 flex flex-col bg-card p-6 pt-16 md:hidden"
            onClick={(e) => {
              // Cerrar el menú al elegir una sección
              if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
            }}
          >
            {sidebar}
          </div>
        )}

        <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-ink/10 bg-card px-3 py-6 md:block print:hidden">
          {sidebar}
        </aside>

        <main className="px-4 py-8 md:ml-60 md:px-10 print:m-0 print:p-0">
          <div className="mx-auto max-w-6xl">
            {allowed ? (
              children
            ) : (
              <p className="py-16 text-center text-sm text-ink/50">
                Tu rol no tiene acceso a esta sección.
              </p>
            )}
          </div>
        </main>
      </div>
    </SessionContext.Provider>
  );
}

/** Primera vez en el panel: la persona crea su perfil del equipo. */
function ProfileSetup({
  session,
  onDone,
  onSignOut,
}: {
  session: AdminSession;
  onDone: (memberId: string, name: string) => void;
  onSignOut: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { data, errors } = await adminClient.models.TeamMember.create({
        name: name.trim(),
        email: session.email,
        phone: phone.trim() || null,
        role: session.role,
        active: true,
        owner: session.ownerKey,
      });
      if (errors) throw errors;
      if (data) onDone(data.id, data.name);
    } catch (err) {
      alert("No se pudo guardar tu perfil: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-sm border border-ink/10 bg-card p-8 shadow-sm"
      >
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">Bienvenido</h1>
        <p className="mt-2 text-sm text-ink/60">
          Completa tu perfil para que te puedan asignar tareas. Entraste como{" "}
          <b>{labelOf(ROLES, session.role)}</b>.
        </p>
        <div className="mt-6 space-y-4">
          <Field label="Tu nombre *">
            <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Correo">
            <input disabled value={session.email} className={`${inputClass} opacity-60`} />
          </Field>
          <Field label="Teléfono / WhatsApp">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Button type="submit" disabled={saving} className="mt-6 w-full">
          {saving ? "Guardando..." : "Entrar al panel"}
        </Button>
        <button type="button" onClick={onSignOut} className="mt-3 w-full text-xs text-ink/50 hover:text-ink">
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}
