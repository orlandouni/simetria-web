"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, signOut } from "aws-amplify/auth";

import { uploadData, getUrl } from "aws-amplify/storage";
import type { Schema } from "../../../amplify/data/resource";

import { client } from "@/lib/amplifyClient";

type PortfolioItem = Schema["PortfolioItem"]["type"];
type ContactSubmission = Schema["ContactSubmission"]["type"];

export default function AdminPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<"portafolio" | "mensajes">("portafolio");

  // Portfolio state
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Redes sociales");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");

  // Messages state
  const [messages, setMessages] = useState<ContactSubmission[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);

  useEffect(() => {
    getCurrentUser()
      .then(() => {
        setChecking(false);
        loadItems();
        loadMessages();
      })
      .catch(() => router.push("/admin/login"));
  }, [router]);

  async function loadItems() {
    const { data } = await client.models.PortfolioItem.list();
    setItems(data);
  }

  async function loadMessages() {
    setLoadingMessages(true);
    const { data } = await client.models.ContactSubmission.list({
      authMode: "userPool",
    });
    setMessages(
      [...data].sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() -
          new Date(a.createdAt ?? 0).getTime()
      )
    );
    setLoadingMessages(false);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress(`Subiendo ${i + 1} de ${files.length}...`);
        const path = `portafolio/${Date.now()}-${file.name}`;
        await uploadData({ path, data: file }).result;
        const { url } = await getUrl({ path });
        uploadedUrls.push(url.toString());
      }

      await client.models.PortfolioItem.create(
        { name, category, imageUrls: uploadedUrls },
        { authMode: "userPool" }
      );
      setName("");
      setFiles([]);
      setProgress("");
      await loadItems();
    } catch (err) {
      console.error(err);
      alert(
        "Error al guardar: " + (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(id: string) {
    try {
      await client.models.PortfolioItem.delete({ id }, { authMode: "userPool" });
      await loadItems();
    } catch (err) {
      console.error(err);
      alert(
        "Error al eliminar: " + (err instanceof Error ? err.message : String(err))
      );
    }
  }

  async function handleDeleteMessage(id: string) {
    try {
      await client.models.ContactSubmission.delete(
        { id },
        { authMode: "userPool" }
      );
      await loadMessages();
    } catch (err) {
      console.error(err);
      alert(
        "Error al eliminar: " + (err instanceof Error ? err.message : String(err))
      );
    }
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
          Verificando sesión...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper px-6 pb-16 pt-32">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Panel de administración
          </h1>
          <button
            onClick={async () => {
              await signOut();
              router.push("/admin/login");
            }}
            className="rounded-full border border-ink/20 px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink"
          >
            Cerrar sesión
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-8 flex gap-2">
          <button
            onClick={() => setTab("portafolio")}
            className={`rounded-full border px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
              tab === "portafolio"
                ? "border-azul bg-azul text-paper"
                : "border-ink/15 bg-card text-ink/60"
            }`}
          >
            Portafolio
          </button>
          <button
            onClick={() => setTab("mensajes")}
            className={`rounded-full border px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
              tab === "mensajes"
                ? "border-azul bg-azul text-paper"
                : "border-ink/15 bg-card text-ink/60"
            }`}
          >
            Mensajes{messages.length > 0 ? ` (${messages.length})` : ""}
          </button>
        </div>

        {tab === "portafolio" ? (
          <>
            {/* Form */}
            <form
              onSubmit={handleAdd}
              className="mt-6 rounded-sm border border-ink/10 bg-card p-6 shadow-sm"
            >
              <h2 className="font-display text-lg font-bold tracking-tight text-ink">
                Agregar proyecto
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                    Nombre del cliente
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                  >
                    <option>Redes sociales</option>
                    <option>Fotoshoots</option>
                    <option>Páginas web</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                    Fotos (puedes seleccionar varias)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                    className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                  />
                  {files.length > 0 && (
                    <p className="mt-2 text-xs text-ink/50">
                      {files.length} archivo(s) seleccionado(s)
                    </p>
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-5 rounded-full bg-azul px-6 py-2.5 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105 disabled:opacity-50"
              >
                {saving ? progress || "Guardando..." : "Agregar"}
              </button>
            </form>

            {/* List */}
            <div className="mt-6 space-y-3">
              {items.length === 0 && (
                <p className="text-sm text-ink/50">Todavía no hay proyectos.</p>
              )}
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-sm border border-ink/10 bg-card px-4 py-3 shadow-sm"
                >
                  <div>
                    <p className="font-display font-bold text-ink">{item.name}</p>
                    <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
                      {item.category} · {item.imageUrls?.length ?? 0} foto(s)
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteItem(item.id)}
                    className="font-mono text-xs uppercase tracking-wider text-red-600 hover:underline"
                  >
                    Eliminar
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-6 space-y-3">
            {loadingMessages ? (
              <p className="text-sm text-ink/50">Cargando mensajes...</p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-ink/50">Todavía no hay mensajes.</p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-sm border border-ink/10 bg-card p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-display font-bold text-ink">
                        {msg.name}
                      </p>
                      <a
                        href={`mailto:${msg.email}`}
                        className="font-mono text-xs text-azul hover:underline"
                      >
                        {msg.email}
                      </a>
                    </div>
                    <button
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="font-mono text-xs uppercase tracking-wider text-red-600 hover:underline"
                    >
                      Eliminar
                    </button>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink/70">
                    {msg.message}
                  </p>
                  {msg.createdAt && (
                    <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-ink/40">
                      {new Date(msg.createdAt).toLocaleString("es-MX")}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}