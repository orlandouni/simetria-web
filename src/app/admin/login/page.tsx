"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn, confirmSignIn } from "aws-amplify/auth";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { isSignedIn, nextStep } = await signIn({
        username: email,
        password,
      });
      if (isSignedIn) {
        router.push("/admin");
      } else if (
        nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED"
      ) {
        setNeedsNewPassword(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al iniciar sesión");
    } finally {
      setLoading(false);
    }
  };

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { isSignedIn } = await confirmSignIn({
        challengeResponse: newPassword,
      });
      if (isSignedIn) {
        router.push("/admin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al establecer la contraseña");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6">
      <form
        onSubmit={needsNewPassword ? handleNewPassword : handleSignIn}
        className="w-full max-w-sm rounded-sm border border-ink/10 bg-card p-8 shadow-sm"
      >
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
          SIMETRÍA
        </h1>
        <p className="mt-1 text-sm text-ink/60">
          {needsNewPassword
            ? "Establece una nueva contraseña."
            : "Inicia sesión con el correo que te dio la agencia."}
        </p>

        <div className="mt-6 space-y-4">
          {!needsNewPassword ? (
            <>
              <div>
                <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                  Correo
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                />
              </div>
              <div>
                <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                Nueva contraseña
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
              />
            </div>
          )}
        </div>

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full rounded-full bg-azul px-6 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105 disabled:opacity-50"
        >
          {loading ? "Cargando..." : needsNewPassword ? "Guardar y entrar" : "Entrar"}
        </button>
      </form>
    </main>
  );
}