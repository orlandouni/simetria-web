"use client";

import { useEffect, useState } from "react";
import { adminClient, errorMessage, listAll, type Client, type PortalAccess } from "@/lib/admin/client";
import { Button, Modal } from "./ui";

function newCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Administrar el acceso de un cliente a su portal. */
export default function PortalAccessModal({ client, onClose }: { client: Client; onClose: () => void }) {
  const [access, setAccess] = useState<PortalAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    const list = await listAll((nextToken) =>
      adminClient.models.PortalAccess.list({ filter: { clientId: { eq: client.id } }, nextToken })
    );
    setAccess(list[0] ?? null);
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id]);

  async function save(changes: Partial<PortalAccess>) {
    setSaving(true);
    try {
      const res = access
        ? await adminClient.models.PortalAccess.update({ id: access.id, ...changes })
        : await adminClient.models.PortalAccess.create({
            clientId: client.id,
            code: newCode(),
            users: [],
            enabled: true,
            ...changes,
          });
      if (res.errors) throw res.errors;
      await load();
    } catch (err) {
      alert("Error: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const users = (access?.users ?? []).filter(Boolean).length;
  const invite =
    access &&
    `Hola${client.contactName ? ` ${client.contactName.split(" ")[0]}` : ""}, ya tienes acceso a tu portal de Simetría, donde puedes aprobar tus publicaciones, ver tus pagos y pedirnos cambios.\n\n` +
      `1. Entra a https://simetria-agencia.com/portal\n` +
      `2. Inicia sesión con tu correo y la contraseña temporal que te llegó (te pedirá cambiarla).\n` +
      `3. Escribe este código de acceso: ${access.code}\n\n¡Cualquier duda nos dices!`;

  return (
    <Modal wide title={`Portal de ${client.name}`} onClose={onClose}>
      {loading ? (
        <p className="text-sm text-ink/50">Cargando...</p>
      ) : !access ? (
        <div className="space-y-4 text-sm text-ink/70">
          <p>
            Este cliente todavía no tiene portal. Al activarlo se genera un código que el cliente escribe una sola vez
            para ligar su usuario.
          </p>
          <Button onClick={() => save({})} disabled={saving}>
            {saving ? "Activando..." : "Activar portal"}
          </Button>
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Código de acceso</p>
              <p className="font-mono text-2xl font-bold tracking-widest text-ink">{access.code}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Usuarios ligados</p>
              <p className="font-display text-2xl font-bold text-ink">{users}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Estado</p>
              <p className={`font-bold ${access.enabled === false ? "text-red-600" : "text-emerald-700"}`}>
                {access.enabled === false ? "Desactivado" : "Activo"}
              </p>
            </div>
          </div>

          <ol className="list-decimal space-y-1 pl-5 text-ink/70">
            <li>
              En Cognito (user pool <b>admins simetria</b>) crea un usuario con el correo del cliente y agrégalo al grupo{" "}
              <b>cliente</b>.
            </li>
            <li>Mándale el mensaje de abajo (por WhatsApp o correo).</li>
          </ol>

          {invite && (
            <div>
              <textarea readOnly rows={7} value={invite} className="w-full rounded-sm border border-ink/15 bg-paper p-3 text-xs" />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => navigator.clipboard.writeText(invite)}>
                  Copiar mensaje
                </Button>
                {client.phone && (
                  <a
                    href={`https://wa.me/${client.phone.replace(/\D/g, "")}?text=${encodeURIComponent(invite)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-emerald-600 px-4 py-2 font-mono text-xs uppercase tracking-wider text-emerald-700 hover:bg-emerald-50"
                  >
                    Abrir en WhatsApp
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-ink/10 pt-4">
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                if (confirm("¿Generar un código nuevo? El anterior deja de servir (los usuarios ya ligados siguen entrando)."))
                  save({ code: newCode() });
              }}
            >
              Nuevo código
            </Button>
            <Button
              variant="ghost"
              disabled={saving || users === 0}
              onClick={() => {
                if (confirm("¿Quitar el acceso a todos los usuarios ligados? Tendrán que volver a escribir un código."))
                  save({ users: [], code: newCode() });
              }}
            >
              Desligar usuarios
            </Button>
            <Button
              variant={access.enabled === false ? "primary" : "danger"}
              disabled={saving}
              onClick={() => save({ enabled: access.enabled === false })}
            >
              {access.enabled === false ? "Reactivar portal" : "Desactivar portal"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
