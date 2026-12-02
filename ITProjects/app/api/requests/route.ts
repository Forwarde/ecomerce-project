import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { addRequest, deleteRequest, readRequests, type CustomerRequest } from "@/lib/requests";
import { getAdminSession } from "@/lib/admin-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Некорректные данные заявки." }, { status: 400 });
  }

  if (
    !isValidText(body.name, 80) ||
    !isValidText(body.phone, 40) ||
    !isValidText(body.service, 100) ||
    (typeof body.message !== "string" || body.message.length > 1000)
  ) {
    return NextResponse.json({ error: "Проверьте заполнение формы." }, { status: 400 });
  }

  const customerRequest: CustomerRequest = {
    id: `REQ-${randomUUID().slice(0, 8).toUpperCase()}`,
    name: body.name.trim(),
    phone: body.phone.trim(),
    service: body.service.trim(),
    message: body.message.trim(),
    createdAt: new Date().toISOString(),
  };

  await addRequest(customerRequest);
  return NextResponse.json({ request: customerRequest }, { status: 201 });
}

export async function GET() {
  if (!getAdminSession()) {
    return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  }

  return NextResponse.json({ requests: await readRequests() });
}

export async function DELETE(request: Request) {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const body = await request.json() as { id?: string };
  if (!body.id) return NextResponse.json({ error: "Укажите ID заявки." }, { status: 400 });
  const deleted = await deleteRequest(body.id);
  return deleted
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "Заявка не найдена." }, { status: 404 });
}
