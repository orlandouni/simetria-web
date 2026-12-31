const KEY = "simetria:volver-a";

/** Guarda la página del panel que se quería abrir, para volver a ella después de iniciar sesión. */
export function rememberPath() {
  const { pathname, search } = window.location;
  if (pathname.startsWith("/admin/") && pathname !== "/admin/login") {
    sessionStorage.setItem(KEY, pathname + search);
  }
}

/** Página a la que hay que ir después de iniciar sesión (una sola vez); si no hay, el resumen. */
export function takeNextPath(): string {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return path?.startsWith("/admin/") ? path : "/admin";
}
