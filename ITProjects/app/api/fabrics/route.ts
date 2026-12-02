import { NextResponse } from "next/server";
import type { Fabric } from "@/components/admin/types";
import { getAdminSession } from "@/lib/admin-session";
import { readFabrics, writeFabrics } from "@/lib/fabrics-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  return NextResponse.json({ fabrics: await readFabrics() });
}

export async function POST(request: Request) {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const body = await request.json() as Partial<Fabric>;
  if (!body.sku || !body.name || !body.category || !body.color || !Number.isFinite(body.meters) || (body.meters ?? 0) < 0) {
    return NextResponse.json({ error: "Заполните все поля ткани корректно." }, { status: 400 });
  }

  const fabrics = await readFabrics();
  if (fabrics.some((fabric) => fabric.sku.toLowerCase() === body.sku!.toLowerCase())) {
    return NextResponse.json({ error: "Ткань с таким артикулом уже существует." }, { status: 409 });
  }

  const fabric: Fabric = {
    sku: body.sku.trim(),
    name: body.name.trim(),
    category: body.category.trim(),
    color: body.color.trim(),
    meters: Math.round(body.meters! * 100) / 100,
  };
  await writeFabrics([...fabrics, fabric]);
  return NextResponse.json({ fabric }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!getAdminSession()) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const body = await request.json() as { sku?: string; meters?: number; operation?: "add" | "writeoff" };
  if (!body.sku || !Number.isFinite(body.meters) || (body.meters ?? 0) <= 0 || !body.operation) {
    return NextResponse.json({ error: "Укажите ткань и корректный метраж." }, { status: 400 });
  }

  const fabrics = await readFabrics();
  const selected = fabrics.find((fabric) => fabric.sku === body.sku);
  if (!selected) return NextResponse.json({ error: "Ткань не найдена." }, { status: 404 });
  if (body.operation === "writeoff" && body.meters! > selected.meters) {
    return NextResponse.json({ error: `На складе доступно только ${selected.meters} м.` }, { status: 400 });
  }

  const nextMeters = body.operation === "add"
    ? selected.meters + body.meters!
    : selected.meters - body.meters!;
  const updated = fabrics.map((fabric) => fabric.sku === body.sku ? { ...fabric, meters: Math.round(nextMeters * 100) / 100 } : fabric);
  await writeFabrics(updated);
  return NextResponse.json({ fabric: updated.find((fabric) => fabric.sku === body.sku) });
}
