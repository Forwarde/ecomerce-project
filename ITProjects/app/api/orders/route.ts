import { NextResponse } from "next/server";
import type { OrderStatus } from "@/components/admin/types";
import { getAdminSession } from "@/lib/admin-session";
import { readOrders, readTrash, writeOrders, writeTrash } from "@/lib/orders-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  return NextResponse.json({ orders: await readOrders(), trash: await readTrash() });
}

export async function DELETE(request: Request) {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const body = await request.json() as { id?: string };
  if (!body.id) return NextResponse.json({ error: "Укажите ID заказа." }, { status: 400 });

  const orders = await readOrders();
  const trash = await readTrash();
  const order = orders.find((item) => item.id === body.id);
  if (!order) return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });

  await writeOrders(orders.filter((item) => item.id !== body.id));
  await writeTrash([order, ...trash]);
  return NextResponse.json({ order });
}

export async function POST(request: Request) {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const body = await request.json() as { id?: string; status?: OrderStatus };
  if (!body.id) return NextResponse.json({ error: "Укажите ID заказа." }, { status: 400 });

  if (body.status) {
    const orders = await readOrders();
    const updated = orders.map((order) => order.id === body.id ? { ...order, status: body.status as OrderStatus } : order);
    await writeOrders(updated);
    return NextResponse.json({ order: updated.find((order) => order.id === body.id) });
  }

  const trash = await readTrash();
  const order = trash.find((item) => item.id === body.id);
  if (!order) return NextResponse.json({ error: "Заказ не найден в корзине." }, { status: 404 });

  await writeTrash(trash.filter((item) => item.id !== body.id));
  await writeOrders([order, ...(await readOrders())]);
  return NextResponse.json({ order });
}
