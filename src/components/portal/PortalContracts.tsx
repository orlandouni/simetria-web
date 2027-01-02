"use client";

import { useState } from "react";
import { uploadData } from "aws-amplify/storage";
import { ArrowLeft, Download, FileText, PenLine, Printer, Upload } from "lucide-react";
import { errorMessage } from "@/lib/admin/client";
import { formatDate, type Option } from "@/lib/admin/constants";
import { safeFileName } from "@/lib/admin/contracts";
import ContractDocument, { type ShownSignature } from "@/components/ContractDocument";
import SignatureModal from "@/components/SignatureModal";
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
  version?: string | null; // cuándo se compartió: identifica el texto que se firma
  clientSignature?: ShownSignature | null;
  agencySignature?: ShownSignature | null;
};

type Action = (args: { action: string; id?: string; text?: string; extra?: string }) => Promise<void>;

// Los mismos estados del admin, dichos para el cliente
const STATUS: Record<string, Option> = {
  enviado: { value: "enviado", label: "Falta tu firma", color: "bg-amber-50 text-amber-700 border-amber-300" },
  firma_recibida: { value: "firma_recibida", label: "Firma enviada", color: "bg-azul/10 text-azul border-azul/30" },
  firmado: { value: "firmado", label: "Firmado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  cancelado: { value: "cancelado", label: "Cancelado", color: "bg-ink/5 text-ink/50 border-ink/15" },
};

const linkClass = "flex items-center gap-1 text-sm text-azul hover:underline";

export default function PortalContracts({
  contracts,
  initialId,
  action,
  onDone,
}: {
  contracts: PortalContract[];
  initialId?: string | null;
  action: Action;
  onDone: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(initialId ?? null);
  const [signing, setSigning] = useState<PortalContract | null>(null);
  const [uploading, setUploading] = useState<PortalContract | null>(null);
  const open = contracts.find((c) => c.id === openId);

  const waiting = (c: PortalContract) => ["enviado", "firma_recibida"].includes(c.status) && !c.clientSignature;
  // Un archivo ya firmado a mano (sin firmas de aquí) cuenta como su firma
  const paperCopy = (c: PortalContract) => !!c.signedUrl && !c.agencySignature && !c.clientSignature;

  const signButtons = (c: PortalContract) =>
    waiting(c) && (
      <>
        {!paperCopy(c) && (
          <Button className="px-3 py-1.5" onClick={() => {
              // En el contrato abierto lleva a la marca "Firma aquí", al final del texto
              const mark = document.getElementById("firma-aqui");
              if (mark) mark.scrollIntoView({ block: "center" });
              else setSigning(c);
            }}>
            <span className="flex items-center gap-1">
              <PenLine size={13} /> Firmar
            </span>
          </Button>
        )}
        {!c.agencySignature && (
          <button onClick={() => setUploading(c)} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
            <Upload size={14} /> {paperCopy(c) ? "Cambiar archivo firmado" : "O subirlo firmado en papel"}
          </button>
        )}
      </>
    );

  const signedLink = (c: PortalContract) =>
    c.signedUrl &&
    (paperCopy(c) || c.clientSignature) && (
      <a href={c.signedUrl} className={linkClass}>
        <Download size={14} /> Descargar copia firmada
      </a>
    );

  const modal = (
    <>
      {signing && (
        <SignatureModal
          title={`Firmar: ${signing.title}`}
          defaultName={signing.signerName ?? ""}
          consent={`Leí el contrato ${signing.number}, estoy de acuerdo con su contenido y acepto firmarlo electrónicamente.`}
          onClose={() => setSigning(null)}
          onSign={async (name, image) => {
            await action({
              action: "signContract",
              id: signing.id,
              text: name,
              extra: JSON.stringify({ image, version: signing.version }),
            });
            setSigning(null);
            onDone();
          }}
        />
      )}
      {uploading && (
        <SignedModal
          contract={uploading}
          action={action}
          onClose={() => setUploading(null)}
          onDone={() => {
            setUploading(null);
            onDone();
          }}
        />
      )}
    </>
  );

  if (open?.body) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button onClick={() => setOpenId(null)} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
            <ArrowLeft size={16} /> Contratos
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" className="px-3 py-1.5" onClick={() => window.print()}>
              <span className="flex items-center gap-1">
                <Printer size={13} /> Imprimir o guardar PDF
              </span>
            </Button>
            {signedLink(open)}
            {signButtons(open)}
          </div>
        </div>
        <ContractDocument
          number={open.number}
          body={open.body}
          signerName={open.signerName}
          clientSignature={open.clientSignature}
          agencySignature={open.agencySignature}
          onSignHere={waiting(open) && !paperCopy(open) ? { side: "client", sign: () => setSigning(open) } : undefined}
        />
        {modal}
      </>
    );
  }

  if (contracts.length === 0) return <Empty>Todavía no tienes contratos.</Empty>;
  return (
    <>
      <p className="mb-4 text-sm text-ink/60">
        Aquí está tu copia de cada contrato. Léelo completo y fírmalo desde aquí; la copia firmada se queda guardada en esta sección.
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
                  <FileText size={14} /> {waiting(c) && !paperCopy(c) ? "Leer y firmar" : "Ver contrato"}
                </button>
              )}
              {c.fileUrl && (
                <a href={c.fileUrl} className={linkClass}>
                  <Download size={14} /> Descargar contrato
                </a>
              )}
              {signedLink(c)}
              {/* El contrato con texto se firma desde la vista completa, después de leerlo */}
              {!c.body && signButtons(c)}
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
