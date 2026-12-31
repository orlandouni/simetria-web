"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  confirmResetPassword,
  confirmSignIn,
  resetPassword,
  signIn,
  signOut,
} from "aws-amplify/auth";
import { takeNextPath } from "@/lib/admin/nextPath";
import "@/lib/amplifyClient";

/**
 * login: correo y contraseña · nueva: primera entrada con contraseña temporal
 * correo: pedir el código de recuperación · codigo: código y contraseña nueva
 */
type Step = "login" | "nueva" | "correo" | "codigo";

const SUBTITLES: Record<Step, string> = {
  login: "Inicia sesión con el correo que te dio la agencia.",
  nueva: "Establece una nueva contraseña.",
  correo: "Escribe tu correo y te mandamos un código para cambiar tu contraseña.",
  codigo: "Escribe el código que te llegó y tu nueva contraseña.",
};

const BUTTONS: Record<Step, string> = {
  login: "Entrar",
  nueva: "Guardar y entrar",
  correo: "Enviar código",
  codigo: "Guardar y entrar",
};

const inputClass =
  "mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul";
const labelClass = "block font-mono text-xs uppercase tracking-wider text-ink/50";
const linkClass = "text-sm text-azul hover:underline disabled:opacity-50";

/** Mensajes de Cognito en español. */
function authMessage(err: unknown, step: Step): string {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : "";
  switch (name) {
    case "NotAuthorizedException":
      if (/temporary password has expired/i.test(message))
        return "Tu contraseña temporal ya venció. Pide a la agencia que te mande una nueva.";
      if (/attempts exceeded/i.test(message))
        return "Demasiados intentos. Espera unos minutos y vuelve a probar.";
      if (step === "correo" || step === "codigo")
        return "Esta cuenta no puede cambiar su contraseña con un código. Si es tu primera vez, entra con la contraseña temporal que te dieron; si ya no la tienes, pide una nueva a la agencia.";
      if (step === "nueva") return "La sesión venció. Vuelve a entrar con tu contraseña temporal.";
      return "Correo o contraseña incorrectos.";
    case "UserNotFoundException":
      return step === "login"
        ? "Correo o contraseña incorrectos."
        : "No pudimos mandar el código a ese correo. Revísalo o pide ayuda a la agencia.";
    case "InvalidParameterException":
      if (step === "correo")
        return "Esta cuenta no tiene un correo verificado, así que no podemos mandarle un código. Pide a la agencia que lo verifique.";
      return "Revisa los datos e intenta de nuevo.";
    case "CodeMismatchException":
      return "El código no es correcto. Revisa el correo más reciente.";
    case "ExpiredCodeException":
      return "El código no es válido o ya venció. Pide uno nuevo.";
    case "InvalidPasswordException":
      return "La contraseña debe tener al menos 8 caracteres, con mayúscula, minúscula, número y símbolo.";
    case "PasswordHistoryPolicyViolationException":
      return "Ya usaste esa contraseña antes. Elige otra.";
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return "Demasiados intentos. Espera un rato y vuelve a probar.";
    case "CodeDeliveryFailureException":
      return "No se pudo mandar el correo con el código. Intenta de nuevo en unos minutos.";
    case "NetworkError":
      return "No hay conexión. Revisa tu internet e intenta de nuevo.";
    default:
      return message || "Algo salió mal. Intenta de nuevo.";
  }
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  function goTo(next: Step) {
    setStep(next);
    setError("");
    setNotice("");
    setCode("");
    setNewPassword("");
    setRepeat("");
  }

  async function sendCode() {
    const { nextStep } = await resetPassword({ username: email.trim() });
    const sentTo = nextStep.codeDeliveryDetails?.destination;
    goTo("codigo");
    // Cognito responde igual aunque la cuenta no exista o su correo no esté
    // verificado, por eso el aviso no asegura que el correo llegó.
    setNotice(
      `Si la cuenta puede recuperar su contraseña, el código llega a ${sentTo || "tu correo"} en unos minutos. Revisa también spam. Si no llega, pide ayuda a la agencia.`
    );
  }

  async function enter(pass: string) {
    const credentials = { username: email.trim(), password: pass };
    let result;
    try {
      result = await signIn(credentials);
    } catch (err) {
      // Había otra sesión abierta en este navegador: se cierra y se entra con esta.
      if (!(err instanceof Error) || err.name !== "UserAlreadyAuthenticatedException") throw err;
      await signOut();
      result = await signIn(credentials);
    }
    if (result.isSignedIn) {
      router.push(takeNextPath());
      return;
    }
    switch (result.nextStep.signInStep) {
      case "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED":
        goTo("nueva");
        break;
      case "RESET_PASSWORD":
        // Un administrador pidió restablecer la contraseña de esta cuenta.
        goTo("correo");
        setNotice("Tienes que cambiar tu contraseña antes de entrar. Pide un código con tu correo.");
        break;
      default:
        setError("Tu cuenta necesita un paso más para entrar. Pide ayuda a la agencia.");
    }
  }

  async function run(action: () => Promise<void>, at: Step = step) {
    setError("");
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(authMessage(err, at));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if ((step === "nueva" || step === "codigo") && newPassword !== repeat) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (step === "login") return run(() => enter(password));
    if (step === "correo") return run(sendCode);
    if (step === "nueva") {
      return run(async () => {
        const { isSignedIn } = await confirmSignIn({ challengeResponse: newPassword });
        if (isSignedIn) router.push(takeNextPath());
        else setError("Tu cuenta necesita un paso más para entrar. Pide ayuda a la agencia.");
      });
    }
    return run(async () => {
      await confirmResetPassword({
        username: email.trim(),
        confirmationCode: code.trim(),
        newPassword,
      });
      // La contraseña ya cambió: si entrar falla, se vuelve al login.
      try {
        await enter(newPassword);
      } catch {
        goTo("login");
        setPassword("");
        setNotice("Tu contraseña ya cambió. Entra con la nueva.");
      }
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-sm border border-ink/10 bg-card p-8 shadow-sm"
      >
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">SIMETRÍA</h1>
        <p className="mt-1 text-sm text-ink/60">{SUBTITLES[step]}</p>

        {notice && (
          <p role="status" className="mt-4 rounded-sm bg-azul/10 p-3 text-sm text-ink/80">
            {notice}
          </p>
        )}

        <div className="mt-6 space-y-4">
          {(step === "login" || step === "correo") && (
            <div>
              <label htmlFor="email" className={labelClass}>
                Correo
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          {step === "login" && (
            <div>
              <label htmlFor="password" className={labelClass}>
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => goTo("correo")}
                className={`mt-2 ${linkClass}`}
              >
                Olvidé mi contraseña
              </button>
            </div>
          )}

          {step === "codigo" && (
            <div>
              <label htmlFor="code" className={labelClass}>
                Código
              </label>
              <input
                id="code"
                type="text"
                inputMode="numeric"
                required
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          {(step === "nueva" || step === "codigo") && (
            <>
              <div>
                <label htmlFor="new-password" className={labelClass}>
                  Nueva contraseña
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-describedby="password-hint"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                />
                <p id="password-hint" className="mt-1 text-xs text-ink/50">
                  Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.
                </p>
              </div>
              <div>
                <label htmlFor="repeat" className={labelClass}>
                  Repite la contraseña
                </label>
                <input
                  id="repeat"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  className={inputClass}
                />
              </div>
            </>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full rounded-full bg-azul px-6 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105 disabled:opacity-50"
        >
          {loading ? "Cargando..." : BUTTONS[step]}
        </button>

        {step !== "login" && (
          <div className="mt-4 flex justify-between gap-4">
            <button type="button" disabled={loading} onClick={() => goTo("login")} className={linkClass}>
              Volver a entrar
            </button>
            {step === "codigo" && (
              <button
                type="button"
                disabled={loading}
                onClick={() => run(sendCode, "correo")}
                className={linkClass}
              >
                Mandar otro código
              </button>
            )}
          </div>
        )}
      </form>
    </main>
  );
}
