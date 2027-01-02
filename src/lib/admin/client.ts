import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../../amplify/data/resource";
import "@/lib/amplifyClient"; // asegura Amplify.configure antes de usar el cliente

/** Cliente de datos para el panel: siempre usa la sesión de Cognito. */
export const adminClient = generateClient<Schema>({ authMode: "userPool" });

export type Client = Schema["Client"]["type"];
export type Lead = Schema["ContactSubmission"]["type"];
export type ContentPost = Schema["ContentPost"]["type"];
export type MonthlyReport = Schema["MonthlyReport"]["type"];
export type ReportFile = Schema["ReportFile"]["type"];
export type ActivityReport = Schema["ActivityReport"]["type"];
export type PortfolioItem = Schema["PortfolioItem"]["type"];
export type TeamMember = Schema["TeamMember"]["type"];
export type Task = Schema["Task"]["type"];
export type Project = Schema["Project"]["type"];
export type PortalAccess = Schema["PortalAccess"]["type"];
export type Ticket = Schema["Ticket"]["type"];
export type TicketComment = Schema["TicketComment"]["type"];
export type Payment = Schema["Payment"]["type"];
export type ServicePackage = Schema["ServicePackage"]["type"];
export type Quote = Schema["Quote"]["type"];
export type Contract = Schema["Contract"]["type"];
export type ContractTemplate = Schema["ContractTemplate"]["type"];
export type QuoteItem = Schema["QuoteItem"]["type"];
export type NetworkMetrics = Schema["NetworkMetrics"]["type"];
export type PhotoGallery = Schema["PhotoGallery"]["type"];
export type GalleryPhoto = Schema["GalleryPhoto"]["type"];
export type SocialAccount = Schema["SocialAccount"]["type"];

/** Lista todos los registros de un modelo recorriendo las páginas. */
export async function listAll<T>(
  fetchPage: (
    nextToken?: string | null
  ) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  let token: string | null | undefined = undefined;
  do {
    const res = await fetchPage(token);
    if (res.errors) console.error(res.errors);
    all.push(...res.data.filter(Boolean));
    token = res.nextToken;
  } while (token);
  return all;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (Array.isArray(err)) return err.map((e) => e?.message ?? String(e)).join(", ");
  return String(err);
}

const TEAM_CLIENT_FIELDS = [
  "id",
  "name",
  "contactName",
  "email",
  "phone",
  "industry",
  "instagram",
  "tiktok",
  "facebook",
  "website",
  "services",
  "plan",
  "postsPerMonth",
  "startDate",
  "status",
  "notes",
  "createdAt",
  "updatedAt",
] as const;

/**
 * Lista los clientes. El equipo no tiene permiso de ver mensualidad, día de
 * cobro ni renovación, así que para ellos se piden solo los demás campos.
 */
export async function listClients(isAdmin: boolean): Promise<Client[]> {
  const data = await listAll<Client>((nextToken) =>
    isAdmin
      ? adminClient.models.Client.list({ nextToken })
      : (adminClient.models.Client.list({
          nextToken,
          selectionSet: TEAM_CLIENT_FIELDS,
        }) as unknown as ReturnType<typeof adminClient.models.Client.list>)
  );
  return data.sort((a, b) => a.name.localeCompare(b.name, "es"));
}
