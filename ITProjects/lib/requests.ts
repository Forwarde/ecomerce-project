import { promises as fs } from "node:fs";
import path from "node:path";

export type CustomerRequest = {
  id: string;
  name: string;
  phone: string;
  service: string;
  message: string;
  createdAt: string;
};

const requestsPath = path.join(process.cwd(), "data", "requests.json");

export async function readRequests(): Promise<CustomerRequest[]> {
  const contents = await fs.readFile(requestsPath, "utf8");
  return JSON.parse(contents) as CustomerRequest[];
}

export async function addRequest(request: CustomerRequest): Promise<void> {
  const requests = await readRequests();
  await fs.writeFile(requestsPath, `${JSON.stringify([request, ...requests], null, 2)}\n`, "utf8");
}

export async function deleteRequest(id: string): Promise<boolean> {
  const requests = await readRequests();
  const nextRequests = requests.filter((request) => request.id !== id);
  if (nextRequests.length === requests.length) return false;
  await fs.writeFile(requestsPath, `${JSON.stringify(nextRequests, null, 2)}\n`, "utf8");
  return true;
}
