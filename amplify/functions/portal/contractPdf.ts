import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

export type Signature = {
  name: string;
  image: string; // data:image/png;base64,...
  at: string;
  userId?: string | null;
  ip?: string | null;
  device?: string | null;
  hash: string; // SHA-256 del documento que firmó
};

type Input = {
  number: string;
  title: string;
  clientName: string;
  body?: string | null; // contrato hecho con formato
  file?: { name: string; bytes: Uint8Array } | null; // contrato subido como archivo
  agency?: Signature | null;
  client?: Signature | null;
};

const PAGE: [number, number] = [612, 792]; // carta
const MARGIN = 60;
const WIDTH = PAGE[0] - MARGIN * 2;
const INK = rgb(0.09, 0.09, 0.09);
const GRAY = rgb(0.45, 0.45, 0.45);

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", {
    timeZone: "America/Hermosillo",
    dateStyle: "long",
    timeStyle: "medium",
  }) + " (hora de Sonora)";

/** PDF final: el contrato con las firmas y una hoja de constancia con la evidencia. */
export async function signedContractPdf(input: Input): Promise<Uint8Array> {
  let doc = await PDFDocument.create();
  let note = "";

  if (input.file) {
    const { bytes, name } = input.file;
    const head = Buffer.from(bytes.slice(0, 8));
    try {
      if (head.subarray(0, 4).toString() === "%PDF") {
        doc = await PDFDocument.load(bytes);
      } else if (head[0] === 0xff && head[1] === 0xd8) {
        imagePage(doc, await doc.embedJpg(bytes));
      } else if (head.subarray(1, 4).toString() === "PNG") {
        imagePage(doc, await doc.embedPng(bytes));
      } else {
        note = `El contrato firmado es el archivo "${name}", que se conserva aparte.`;
      }
    } catch {
      // Protegido o dañado: la constancia se entrega sola y remite al archivo
      doc = await PDFDocument.create();
      note = `El contrato firmado es el archivo "${name}", que se conserva aparte.`;
    }
  }

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const agencyImage = input.agency ? await doc.embedPng(input.agency.image) : null;
  const clientImage = input.client ? await doc.embedPng(input.client.image) : null;
  const w = new Writer(doc, font, bold);

  const signatures = () => {
    w.need(130);
    w.y -= 80;
    const half = (WIDTH - 40) / 2;
    const box = (x: number, label: string, sig?: Signature | null, image?: PDFImage | null) => {
      if (image) {
        const s = image.scaleToFit(half - 20, 65);
        w.page.drawImage(image, { x: x + (half - s.width) / 2, y: w.y + 4, width: s.width, height: s.height });
      }
      w.page.drawLine({ start: { x, y: w.y }, end: { x: x + half, y: w.y }, thickness: 0.8, color: INK });
      w.centered(label, x, half, w.y - 14, bold, 10, INK);
      w.centered(sig?.name ?? "Pendiente de firma", x, half, w.y - 27, font, 9, GRAY);
    };
    box(MARGIN, "Por La Agencia", input.agency, agencyImage);
    box(MARGIN + half + 40, "Por El Cliente", input.client, clientImage);
    w.y -= 45;
  };

  if (!input.file) {
    w.newPage();
    w.text("SIMETRÍA", bold, 16);
    w.text(input.number, font, 9, { color: GRAY });
    for (const line of (input.body ?? "").split(/\r?\n/)) {
      if (line.startsWith("## ")) {
        w.y -= 8;
        w.need(50); // que el título no quede solo al final de la hoja
        w.text(line.slice(3), bold, 11);
      } else if (line.startsWith("# ")) {
        w.y -= 8;
        w.text(line.slice(2), bold, 14);
      } else if (line.startsWith("- ")) {
        w.text(`•  ${line.slice(2)}`, font, 10, { indent: 12 });
      } else if (line.trim() === "") {
        w.y -= 6;
      } else {
        w.text(line, font, 10);
      }
    }
    signatures();
  }

  w.newPage();
  w.text("Constancia de firma electrónica", bold, 14);
  w.y -= 6;
  w.text(`Contrato: ${input.number}, ${input.title}`, font, 10);
  w.text(`Cliente: ${input.clientName}`, font, 10);
  if (note) w.text(note, font, 10);
  if (input.file) signatures();
  const evidence = (label: string, s?: Signature | null) => {
    w.y -= 12;
    w.need(110);
    w.text(label, bold, 11);
    if (!s) {
      w.text("Pendiente de firma.", font, 10);
      return;
    }
    w.text(`Nombre: ${s.name}`, font, 10);
    w.text(`Fecha y hora: ${when(s.at)}`, font, 10);
    if (s.userId) w.text(`Cuenta con la que firmó: ${s.userId}`, font, 9, { color: GRAY });
    if (s.ip) w.text(`Dirección IP: ${s.ip}`, font, 9, { color: GRAY });
    if (s.device) w.text(`Dispositivo: ${s.device}`, font, 9, { color: GRAY });
    w.text(`Huella SHA-256 de lo que firmó: ${s.hash}`, font, 9, { color: GRAY });
  };
  evidence("Firma de La Agencia", input.agency);
  evidence("Firma de El Cliente", input.client);
  w.y -= 14;
  w.text(
    "La huella identifica el contenido exacto que se firmó: si el contrato cambiara, la huella sería distinta.",
    font,
    9,
    { color: GRAY }
  );
  return doc.save();
}

function imagePage(doc: PDFDocument, image: PDFImage) {
  const page = doc.addPage(PAGE);
  const s = image.scaleToFit(PAGE[0] - 40, PAGE[1] - 40);
  page.drawImage(image, { x: (PAGE[0] - s.width) / 2, y: (PAGE[1] - s.height) / 2, width: s.width, height: s.height });
}

class Writer {
  page!: PDFPage;
  y = 0;
  private chars: Set<number>;

  constructor(
    private doc: PDFDocument,
    private font: PDFFont,
    private bold: PDFFont
  ) {
    this.chars = new Set(font.getCharacterSet());
  }

  newPage() {
    this.page = this.doc.addPage(PAGE);
    this.y = PAGE[1] - MARGIN;
  }

  need(height: number) {
    if (this.y - height < MARGIN) this.newPage();
  }

  /** La letra estándar del PDF no trae emojis ni otros alfabetos: se quitan o se cambian por "?". */
  private clean(text: string): string {
    return [...text.replace(/\t/g, "  ").normalize("NFC")]
      .map((ch) => {
        if (this.chars.has(ch.codePointAt(0)!)) return ch;
        const plain = ch.normalize("NFD")[0];
        if (this.chars.has(plain.codePointAt(0)!)) return plain;
        return /\p{L}|\p{N}/u.test(ch) ? "?" : "";
      })
      .join("");
  }

  centered(text: string, x: number, width: number, y: number, font: PDFFont, size: number, color = INK) {
    let t = this.clean(text);
    while (t.length > 1 && font.widthOfTextAtSize(t, size) > width) t = t.slice(0, -1);
    this.page.drawText(t, { x: x + (width - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
  }

  text(raw: string, font: PDFFont, size: number, { indent = 0, color = INK } = {}) {
    const max = WIDTH - indent;
    const lines: string[] = [];
    let line = "";
    for (let word of this.clean(raw).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= max) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      // Palabras más largas que el renglón (links, huellas) se parten
      while (font.widthOfTextAtSize(word, size) > max) {
        let n = word.length;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > max) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    lines.push(line);
    for (const l of lines) {
      this.need(size * 1.45);
      this.y -= size * 1.45;
      this.page.drawText(l, { x: MARGIN + indent, y: this.y, size, font, color });
    }
    this.y -= 3;
  }
}
