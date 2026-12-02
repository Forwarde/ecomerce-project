import { promises as fs } from "node:fs";
import path from "node:path";
import type { Order } from "@/components/admin/types";

const activePath = path.join(process.cwd(), "data", "orders.json");
const trashPath = path.join(process.cwd(), "data", "trash.json");

export async function readOrders(): Promise<Order[]> {
  return JSON.parse(await fs.readFile(activePath, "utf8")) as Order[];
}

export async function writeOrders(orders: Order[]): Promise<void> {
  await fs.writeFile(activePath, `${JSON.stringify(orders, null, 2)}\n`, "utf8");
}

export async function readTrash(): Promise<Order[]> {
  return JSON.parse(await fs.readFile(trashPath, "utf8")) as Order[];
}

export async function writeTrash(orders: Order[]): Promise<void> {
  await fs.writeFile(trashPath, `${JSON.stringify(orders, null, 2)}\n`, "utf8");
}
