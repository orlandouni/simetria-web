"use client";

import { useEffect, useState } from "react";
import { adminClient, errorMessage, listAll, type Task, type TeamMember } from "@/lib/admin/client";
import { ROLES, findOption, monthKey } from "@/lib/admin/constants";
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

export default function EquipoPage() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [thisMonth] = useState(() => monthKey(new Date()));

  async function load() {
    const [m, t] = await Promise.all([
      listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
      listAll((nextToken) => adminClient.models.Task.list({ nextToken })),
    ]);
    setMembers(m.sort((a, b) => a.name.localeCompare(b.name, "es")));
    setTasks(t);
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  return (
    <>
      <PageHeader title="Equipo" subtitle="Quién trabaja en Simetría y cómo van con sus tareas." />

      <Card className="mt-6 text-sm text-ink/70">
        <p className="font-display font-bold text-ink">Cómo agregar a alguien</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            AWS Console → Cognito → user pool de producción → <b>Usuarios → Crear usuario</b> con su correo y
            una contraseña temporal.
          </li>
          <li>
            Agrégalo a su grupo: <b>community</b> (community manager), <b>disenador</b> (diseñadora, acceso total, pero en tareas solo maneja las suyas),{" "}
            <b>creador</b> (creador de contenido), <b>fotografo</b>, <b>admin</b> o{" "}
            <b>desarrollador</b> (estos dos con acceso total).
          </li>
          <li>
            Pásale el link <b>simetria-agencia.com/admin</b>. La primera vez cambia su contraseña y llena su
            perfil; desde ese momento aparece aquí y le puedes asignar tareas.
          </li>
        </ol>
      </Card>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <Empty>Cargando equipo...</Empty>
        ) : members.length === 0 ? (
          <Empty>Todavía nadie ha llenado su perfil.</Empty>
        ) : (
          members.map((m) => {
            const mine = tasks.filter((t) => t.assigneeId === m.id);
            const open = mine.filter((t) => t.status === "pendiente" || t.status === "en_progreso").length;
            const review = mine.filter((t) => t.status === "revision").length;
            const doneMonth = mine.filter(
              (t) => t.status === "completada" && (t.completedAt ?? "").startsWith(thisMonth)
            ).length;
            const extras = mine.filter((t) => t.extra && (t.completedAt ?? "").startsWith(thisMonth)).length;
            return (
              <Card key={m.id} className={m.active === false ? "opacity-50" : ""}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-ink">{m.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge option={findOption(ROLES, m.role)} />
                      {m.active === false && <span className="text-xs text-ink/50">Inactivo</span>}
                    </div>
                    <p className="mt-2 text-sm text-ink/60">
                      <a href={`mailto:${m.email}`} className="text-azul hover:underline">
                        {m.email}
                      </a>
                      {m.phone && (
                        <>
                          {" · "}
                          <a
                            href={`https://wa.me/${m.phone.replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-azul hover:underline"
                          >
                            WhatsApp
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <Button variant="ghost" onClick={() => setEditing(m)}>
                    Editar
                  </Button>
                </div>
                <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[
                    ["Abiertas", open],
                    ["En revisión", review],
                    ["Hechas este mes", doneMonth],
                    ["Extras este mes", extras],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-sm bg-paper p-2">
                      <dd className="font-display text-xl font-bold text-ink">{value}</dd>
                      <dt className="text-[10px] uppercase tracking-wider text-ink/50">{label}</dt>
                    </div>
                  ))}
                </dl>
              </Card>
            );
          })
        )}
      </div>

      {editing && (
        <MemberModal
          member={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function MemberModal({
  member,
  onClose,
  onSaved,
}: {
  member: TeamMember;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [role, setRole] = useState(member.role);
  const [active, setActive] = useState(member.active !== false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { errors } = await adminClient.models.TeamMember.update({
      id: member.id,
      name: name.trim(),
      phone: phone.trim() || null,
      role,
      active,
    });
    setSaving(false);
    if (errors) alert("Error al guardar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={`Editar a ${member.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nombre">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Teléfono / WhatsApp">
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Puesto">
          <select value={role} onChange={(e) => setRole(e.target.value)} className={inputClass}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-ink/40">
            Esto es solo la etiqueta. Los permisos reales los da su grupo en Cognito.
          </span>
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink/70">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Activo (si lo desactivas ya no aparece para asignarle tareas)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
