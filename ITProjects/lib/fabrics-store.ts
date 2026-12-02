import { promises as fs } from "node:fs";
import path from "node:path";
import type { Fabric } from "@/components/admin/types";

const fabricsPath = path.join(process.cwd(), "data", "fabrics.json");

export async function readFabrics(): Promise<Fabric[]> {
  return JSON.parse(await fs.readFile(fabricsPath, "utf8")) as Fabric[];
}

export async function writeFabrics(fabrics: Fabric[]): Promise<void> {
  await fs.writeFile(fabricsPath, `${JSON.stringify(fabrics, null, 2)}\n`, "utf8");
}
