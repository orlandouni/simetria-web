"use client";

import { useState } from "react";
import { uploadData } from "aws-amplify/storage";
import { ArrowLeft, Download, FileText, Printer, Upload } from "lucide-react";
import { errorMessage } from "@/lib/admin/client";
import { formatDate, type Option } from "@/lib/admin/constants";
import { safeFileName } from "@/lib/admin/contracts";
import ContractDocument from "@/components/ContractDocument";
import { Badge, Button, Card, Empty, Field, Modal, inputClass } from "@/components/admin/ui";

export type PortalContract = {
  id: string;
  number: string;
  title: string;
  source: string;
  status: string;
  date: string;
  startDate?: string | null;
  endDate?: string | null;
  body?: string | null;
  signerName?: string | null;
  fileUrl?: string | null;
  signedUrl?: string | null;
  signedName?: string | null;
};

type Action = (args: { action: string; id?: string; text?: string; extra?: string }) => Promise<void>;

// Los mismos estados del admin, dichos para el cliente
const STATUS: Record<string, Option> = {
  enviado: { value: "enviado", label: "Falta tu firma", color: "bg-amber-50 text-amber-700 border-amber-300" },
  firma_recibida: { value: "firma_recibida", label: "Firma enviada", color: "bg-azul/10 text-azul border-azul/30" },
  firmado: { value: "firmado", label: "Firmado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
};

const linkClass = "flex items-center gap-1 text-sm text-azul hover:underline";

export default function PortalContracts({
  contracts,
  action,
  onDone,
}: {
  contracts: PortalContract[];
  action: Action;
  onDone: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [signing, setSigning] = useState<PortalContract | null>(null);
  const open = contracts.find((c) => c.id === openId);

  const signButton = (c: PortalContract) =>
    c.status !== "firmado" && (
      <Button className="px-3 py-1.5" onClick={() => setSigning(c)}>
        <span className="flex items-center gap-1">
          <Upload size={13} /> {c.signedUrl ? "Cambiar firmado" : "Subir firmado"}
        </span>
      </Button>
    );

  const modal = signing && (
    <SignedModal
      contract={signing}
      action={action}
      onClose={() => setSigning(null)}
      onDone={() => {
        setSigning(null);
        onDone();
      }}
    />
  );

  if (open?.body) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button onClick={() => setOpenId(null)} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
            <ArrowLeft size={16} /> Contratos
          </button>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="px-3 py-1.5" onClick={() => window.print()}>
              <span className="flex items-center gap-1">
                <Printer size={13} /> Imprimir o guardar PDF
              </span>
            </Button>
            {signButton(open)}
          </div>
        </div>
        <ContractDocument number={open.number} body={open.body} signerName={open.signerName} />
        {modal}
      </>
    );
  }

  if (contracts.length === 0) return <Empty>Todavía no tienes contratos.</Empty>;
  return (
    <>
      <p className="mb-4 text-sm text-ink/60">
        Aquí está tu copia de cada contrato. Para firmar, imprímelo o fírmalo en digital y sube el archivo.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {contracts.map((c) => (
          <Card key={c.id}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-ink">{c.title}</h3>
              <Badge option={STATUS[c.status] ?? STATUS.enviado} />
            </div>
            <p className="mt-1 text-sm text-ink/60">
              {c.number} · {formatDate(c.date)}
              {c.endDate ? ` · vigente hasta ${formatDate(c.endDate)}` : ""}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              {c.body && (
                <button onClick={() => setOpenId(c.id)} className={linkClass}>
                  <FileText size={14} /> Ver contrato
                </button>
              )}
              {c.fileUrl && (
                <a href={c.fileUrl} className={linkClass}>
                  <Download size={14} /> Descargar contrato
                </a>
              )}
              {c.signedUrl && (
                <a href={c.signedUrl} className={linkClass}>
                  <Download size={14} /> Copia firmada
                </a>
              )}
              {signButton(c)}
            </div>
          </Card>
        ))}
      </div>
      {modal}
    </>
  );
}

function SignedModal({
  contract,
  action,
  onClose,
  onDone,
}: {
  contract: PortalContract;
  action: Action;
  onClose: () => void;
  onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const result = await uploadData({
        // La función del portal exige que la ruta lleve el id del contrato
        path: ({ identityId }) =>
          `portal/${identityId}/contratos/${contract.id}/${Date.now()}-${safeFileName(file.name)}`,
        data: file,
      }).result;
      await action({ action: "attachSignedContract", id: contract.id, text: file.name, extra: result.path });
      onDone();
    } catch (err) {
      alert("No se pudo subir: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Contrato firmado: ${contract.title}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Archivo (PDF o foto)">
          <input
            required
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={inputClass}
          />
        </Field>
        <p className="text-xs text-ink/50">Asegúrate de que se vean todas las páginas y la firma.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || !file}>
            {saving ? "Subiendo..." : "Enviar contrato"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
