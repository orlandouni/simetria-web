"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { fetchAuthSession, getCurrentUser, signOut } from "aws-amplify/auth";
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
} from "lucide-react";
import "@/lib/amplifyClient";

const nav = [
  { href: "/admin", label: "Resumen", icon: LayoutDashboard },
  { href: "/admin/leads", label: "Leads", icon: Inbox },
  { href: "/admin/clientes", label: "Clientes", icon: Users },
  { href: "/admin/contenido", label: "Calendario", icon: CalendarDays },
  { href: "/admin/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/admin/portafolio", label: "Portafolio web", icon: Images },
];

type GuardState = "checking" | "ok" | "forbidden";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/admin/login";
  const [state, setState] = useState<GuardState>("checking");
  const [email, setEmail] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (isLogin) return;
    let cancelled = false;
    (async () => {
      try {
        const user = await getCurrentUser();
        const session = await fetchAuthSession();
        const groups =
          (session.tokens?.accessToken.payload["cognito:groups"] as string[] | undefined) ?? [];
        if (cancelled) return;
        setEmail(user.signInDetails?.loginId ?? user.username);
        setState(groups.includes("admin") ? "ok" : "forbidden");
      } catch {
        if (!cancelled) router.replace("/admin/login");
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
            Tu usuario ({email}) no pertenece al grupo <b>admin</b>. Pide a un
            administrador que te agregue desde la consola de Cognito.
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

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const sidebar = (
    <nav className="flex h-full flex-col">
      <Link href="/admin" className="px-3 font-display text-lg font-bold tracking-tight text-ink">
        SIMETRÍA <span className="font-mono text-[10px] font-normal text-ink/40">ADMIN</span>
      </Link>
      <ul className="mt-8 space-y-1">
        {nav.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className={`flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors ${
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
      <div className="mt-auto border-t border-ink/10 pt-4">
        <p className="truncate px-3 text-xs text-ink/50">{email}</p>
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
          className="fixed inset-0 z-50 bg-card p-6 pt-16 md:hidden"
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
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
