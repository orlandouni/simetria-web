"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getCurrentUser, signOut } from "aws-amplify/auth";
import { LogOut } from "lucide-react";
import "@/lib/amplifyClient";
import { rememberPath } from "@/lib/admin/nextPath";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/portal/login";
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (isLogin) return;
    getCurrentUser()
      .then(() => setReady(true))
      .catch(() => {
        rememberPath(); // para abrir el contrato del correo después de entrar
        router.replace("/portal/login");
      });
  }, [isLogin, router]);

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <p className="font-mono text-xs uppercase tracking-wider text-ink/50">Cargando...</p>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-paper print:bg-white">
      <header className="border-b border-ink/10 bg-card print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <p className="font-display text-lg font-bold tracking-tight text-ink">
            SIMETRÍA<span className="text-azul">.</span>{" "}
            <span className="font-mono text-[10px] font-normal uppercase tracking-wider text-ink/40">
              Portal de clientes
            </span>
          </p>
          <button
            onClick={async () => {
              await signOut();
              router.replace("/portal/login");
            }}
            className="flex items-center gap-2 text-sm text-ink/60 hover:text-ink"
          >
            <LogOut size={16} /> Salir
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 print:p-0">{children}</main>
    </div>
  );
}
