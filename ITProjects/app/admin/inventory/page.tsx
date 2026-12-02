"use client";

import { useEffect, useState } from "react";
import { PackagePlus, Plus, Scissors } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { FabricTable } from "@/components/admin/fabric-table";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import initialFabrics from "@/data/fabrics.json";
import type { Fabric } from "@/components/admin/types";

export default function InventoryPage() {
  const [fabrics, setFabrics] = useState<Fabric[]>(initialFabrics);
  const [selectedSku, setSelectedSku] = useState(fabrics[0]?.sku ?? "");
  const [meters, setMeters] = useState("");
  const [error, setError] = useState("");
  const [writeoffOpen, setWriteoffOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [restockOpen, setRestockOpen] = useState(false);
  const [newFabric, setNewFabric] = useState({ sku: "", name: "", category: "", color: "", meters: "" });

  useEffect(() => {
    void fetch("/api/fabrics")
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data: { fabrics: Fabric[] }) => {
        setFabrics(data.fabrics);
        setSelectedSku(data.fabrics[0]?.sku ?? "");
      })
      .catch(() => setError("Не удалось загрузить склад."));
  }, []);

  async function writeOff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(meters);
    if (!selectedSku || !Number.isFinite(amount) || amount <= 0) {
      setError("Укажите ткань и корректный метраж больше нуля.");
      return;
    }
    const response = await fetch("/api/fabrics", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sku: selectedSku, meters: amount, operation: "writeoff" }),
    });
    const data = await response.json() as { error?: string; fabric?: Fabric };
    if (!response.ok) {
      setError(data.error ?? "Не удалось списать ткань.");
      return;
    }
    setFabrics((current) => current.map((fabric) => fabric.sku === selectedSku ? data.fabric! : fabric));
    setMeters("");
    setError("");
    setWriteoffOpen(false);
  }

  async function restock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(meters);
    if (!selectedSku || !Number.isFinite(amount) || amount <= 0) {
      setError("Укажите ткань и корректный метраж больше нуля.");
      return;
    }
    const response = await fetch("/api/fabrics", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sku: selectedSku, meters: amount, operation: "add" }),
    });
    const data = await response.json() as { error?: string; fabric?: Fabric };
    if (!response.ok) {
      setError(data.error ?? "Не удалось пополнить ткань.");
      return;
    }
    setFabrics((current) => current.map((fabric) => fabric.sku === selectedSku ? data.fabric! : fabric));
    setMeters("");
    setError("");
    setRestockOpen(false);
  }

  async function addFabric(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(newFabric.meters);
    if (!newFabric.sku.trim() || !newFabric.name.trim() || !newFabric.category.trim() || !newFabric.color.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Заполните все поля ткани корректно.");
      return;
    }
    const response = await fetch("/api/fabrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newFabric, meters: amount }),
    });
    const data = await response.json() as { error?: string; fabric?: Fabric };
    if (!response.ok) {
      setError(data.error ?? "Не удалось добавить ткань.");
      return;
    }
    setFabrics((current) => [...current, data.fabric!]);
    setSelectedSku(data.fabric!.sku);
    setNewFabric({ sku: "", name: "", category: "", color: "", meters: "" });
    setError("");
    setAddOpen(false);
  }

  return (
    <>
      <AdminHeader description="Остатки тканей и управление складом." title="Склад тканей" />
      <div className="toolbar">
        <span className="muted" style={{ fontSize: 13 }}>{fabrics.length} вида ткани</span>
        <div className="toolbar-actions">
          <Button onClick={() => { setError(""); setRestockOpen(true); }} type="button"><PackagePlus size={16} />Пополнить метраж</Button>
          <Button onClick={() => { setError(""); setAddOpen(true); }} type="button"><Plus size={16} />Добавить ткань</Button>
          <Button onClick={() => { setError(""); setWriteoffOpen(true); }} type="button"><Scissors size={16} />Списать ткань</Button>
        </div>
      </div>
      <FabricTable fabrics={fabrics} />

      <Dialog onClose={() => { setWriteoffOpen(false); setError(""); }} open={writeoffOpen} title="Списать ткань">
        <form onSubmit={writeOff}>
          <div className="form-field"><label htmlFor="writeoff-fabric">Ткань</label><select className="field-input" id="writeoff-fabric" onChange={(event) => setSelectedSku(event.target.value)} value={selectedSku}>{fabrics.map((fabric) => <option key={fabric.sku} value={fabric.sku}>{fabric.sku} — {fabric.name} ({fabric.meters} м)</option>)}</select></div>
          <div className="form-field"><label htmlFor="writeoff-meters">Метраж, м</label><input className="field-input" id="writeoff-meters" min="0.01" onChange={(event) => setMeters(event.target.value)} step="0.01" type="number" value={meters} /></div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="form-footer"><Button type="submit"><Scissors size={16} />Подтвердить списание</Button></div>
        </form>
      </Dialog>

      <Dialog onClose={() => { setRestockOpen(false); setError(""); }} open={restockOpen} title="Пополнить метраж">
        <form onSubmit={restock}>
          <div className="form-field"><label htmlFor="restock-fabric">Ткань</label><select className="field-input" id="restock-fabric" onChange={(event) => setSelectedSku(event.target.value)} value={selectedSku}>{fabrics.map((fabric) => <option key={fabric.sku} value={fabric.sku}>{fabric.sku} — {fabric.name} ({fabric.meters} м)</option>)}</select></div>
          <div className="form-field"><label htmlFor="restock-meters">Добавить метраж, м</label><input className="field-input" id="restock-meters" min="0.01" onChange={(event) => setMeters(event.target.value)} step="0.01" type="number" value={meters} /></div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="form-footer"><Button type="submit"><PackagePlus size={16} />Пополнить склад</Button></div>
        </form>
      </Dialog>

      <Dialog onClose={() => { setAddOpen(false); setError(""); }} open={addOpen} title="Добавить новую ткань">
        <form onSubmit={addFabric}>
          <div className="form-grid">
            <div className="form-field"><label htmlFor="fabric-sku">Артикул</label><input className="field-input" id="fabric-sku" onChange={(event) => setNewFabric((value) => ({ ...value, sku: event.target.value }))} value={newFabric.sku} /></div>
            <div className="form-field"><label htmlFor="fabric-name">Название</label><input className="field-input" id="fabric-name" onChange={(event) => setNewFabric((value) => ({ ...value, name: event.target.value }))} value={newFabric.name} /></div>
            <div className="form-field"><label htmlFor="fabric-category">Категория</label><input className="field-input" id="fabric-category" onChange={(event) => setNewFabric((value) => ({ ...value, category: event.target.value }))} value={newFabric.category} /></div>
            <div className="form-field"><label htmlFor="fabric-color">Цвет</label><input className="field-input" id="fabric-color" onChange={(event) => setNewFabric((value) => ({ ...value, color: event.target.value }))} value={newFabric.color} /></div>
          </div>
          <div className="form-field"><label htmlFor="fabric-meters">Начальный метраж, м</label><input className="field-input" id="fabric-meters" min="0" onChange={(event) => setNewFabric((value) => ({ ...value, meters: event.target.value }))} step="0.01" type="number" value={newFabric.meters} /></div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="form-footer"><Button type="submit"><Plus size={16} />Добавить ткань</Button></div>
        </form>
      </Dialog>
    </>
  );
}
