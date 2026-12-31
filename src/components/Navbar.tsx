"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const links = [
  { href: "/servicios", label: "Servicios" },
  { href: "/portafolio", label: "Portafolio" },
  { href: "/nosotros", label: "Nosotros" }
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // El panel de administración tiene su propio menú
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/portal")) return null;

  return (
    <header className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <nav className="flex w-full max-w-2xl items-center justify-between rounded-full border border-ink/10 bg-card/70 px-5 py-2.5 shadow-lg backdrop-blur-xl">
        <Link href="/" className="shrink-0">
          <Image
            src="/marca/logo-simetria.png"
            alt="Simetría, inicio"
            width={480}
            height={114}
            unoptimized
            loading="eager"
            className="h-7 w-auto"
          />
        </Link>

        <ul className="hidden items-center gap-6 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="group relative font-display text-base font-medium text-ink/70 transition-colors hover:text-ink"
              >
                {link.label}
                <span className="absolute -bottom-1 left-1/2 h-px w-0 bg-azul transition-all duration-300 group-hover:left-0 group-hover:w-full" />
              </Link>
            </li>
          ))}
        </ul>

        <Link
          href="/contacto"
          className="hidden rounded-full bg-azul px-4 py-1.5 font-display text-sm font-medium text-paper transition-transform hover:scale-105 md:inline-block"
        >
          Contactar
        </Link>

        <button
          onClick={() => setOpen(!open)}
          className="flex items-center justify-center md:hidden"
          aria-label="Abrir menú"
        >
          {open ? (
            <X size={20} className="text-ink" />
          ) : (
            <Menu size={20} className="text-ink" />
          )}
        </button>
      </nav>

      {open && (
        <div className="absolute top-16 w-[calc(100%-2rem)] max-w-2xl rounded-3xl border border-ink/10 bg-card/90 p-4 shadow-lg backdrop-blur-xl md:hidden">
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-2.5 font-display text-base font-medium text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/contacto"
                onClick={() => setOpen(false)}
                className="mt-2 block rounded-full bg-azul px-3 py-2.5 text-center font-display text-base font-medium text-paper"
              >
                Contactar
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}