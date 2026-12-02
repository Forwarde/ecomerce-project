"use client";

import { useEffect, useState } from "react";
import ordersData from "@/data/orders.json";
import type { Order, OrderStatus } from "./types";
import { OrderCard } from "./order-card";

const columns: { id: OrderStatus; title: string }[] = [
  { id: "new", title: "Новый" },
  { id: "cutting", title: "Крой" },
  { id: "sewing", title: "Пошив" },
  { id: "ready", title: "Готов" },
  { id: "issued", title: "Выдан" },
];

function loadOrders(): Order[] {
  return ordersData.map((order) => {
    const status = columns.find((column) => column.id === order.status);
    if (!status) throw new Error(`Неизвестный статус заказа ${order.id}: ${order.status}`);
    return { ...order, status: status.id };
  });
}

export function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>(loadOrders);
  const [trash, setTrash] = useState<Order[]>([]);
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<OrderStatus | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [ordersResponse, requestsResponse] = await Promise.all([
          fetch("/api/orders"),
          fetch("/api/requests"),
        ]);
        if (!ordersResponse.ok || !requestsResponse.ok) throw new Error("Не удалось загрузить заказы.");
        const ordersData = await ordersResponse.json() as { orders: Order[]; trash: Order[] };
        const requestsData = await requestsResponse.json() as { requests: { id: string; name: string; phone: string; service: string; message: string; createdAt: string }[] };
        setOrders([
          ...requestsData.requests.map((request): Order => ({
            id: request.id,
            client: `${request.name} · ${request.phone}`,
            item: request.service,
            price: 0,
            status: "new",
            dueDate: new Date(request.createdAt).toLocaleDateString("ru-RU"),
            requestMessage: request.message || undefined,
          })),
          ...ordersData.orders,
        ]);
        setTrash(ordersData.trash);
      } catch {
        setAnnouncement("Не удалось загрузить заказы.");
      }
    }
    void load();
  }, []);

  function moveOrder(orderId: string | null, status: OrderStatus) {
    if (!orderId) {
      setHoveredColumn(null);
      return;
    }
    const order = orders.find((item) => item.id === orderId);
    if (!order || order.status === status) {
      setDraggedOrderId(null);
      setHoveredColumn(null);
      return;
    }

    setOrders((current) => current.map((item) => item.id === orderId ? { ...item, status } : item));
    void fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId, status }),
    }).catch(() => setAnnouncement("Не удалось сохранить этап заказа."));
    const statusTitle = columns.find((column) => column.id === status)?.title ?? status;
    setAnnouncement(`Заказ ${order.id} перемещён в этап «${statusTitle}».`);
    setDraggedOrderId(null);
    setHoveredColumn(null);
  }

  async function deleteOrder(orderId: string) {
    const order = orders.find((item) => item.id === orderId);
    if (!order) return;
    if (orderId.startsWith("REQ-")) {
      const response = await fetch("/api/requests", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId }),
      });
      if (!response.ok) {
        setAnnouncement("Не удалось удалить заявку.");
        return;
      }
    } else {
      const response = await fetch("/api/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId }),
      });
      if (!response.ok) {
        setAnnouncement("Не удалось удалить заказ.");
        return;
      }
    }
    setOrders((current) => current.filter((item) => item.id !== orderId));
    if (!orderId.startsWith("REQ-")) setTrash((current) => [order, ...current]);
    setAnnouncement(`Заказ ${order.id} перемещён в корзину.`);
  }

  async function restoreOrder(orderId: string) {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId }),
    });
    if (!response.ok) {
      setAnnouncement("Не удалось восстановить заказ.");
      return;
    }
    const order = trash.find((item) => item.id === orderId);
    if (order) {
      setTrash((current) => current.filter((item) => item.id !== orderId));
      setOrders((current) => [order, ...current]);
      setAnnouncement(`Заказ ${order.id} восстановлен.`);
    }
  }

  return (
    <>
      <p aria-live="polite" className="sr-only">{announcement}</p>
      <div aria-label="Канбан-доска заказов" className="kanban-scroll">
        <div className="kanban-board">
          {columns.map((column) => {
            const columnOrders = orders.filter((order) => order.status === column.id);
            return (
              <section
                aria-label={`${column.title}, ${columnOrders.length} заказов`}
                className={`kanban-column${hoveredColumn === column.id ? " is-over" : ""}`}
                key={column.id}
                onDragOver={(event) => { event.preventDefault(); setHoveredColumn(column.id); }}
                onDragLeave={() => setHoveredColumn(null)}
                onDrop={(event) => { event.preventDefault(); moveOrder(draggedOrderId, column.id); }}
              >
                <div className="kanban-column-head"><span>{column.title}</span><span className="kanban-count">{columnOrders.length}</span></div>
                {columnOrders.map((order) => (
                  <OrderCard
                    key={order.id}
                    onDragEnd={() => {
                      setDraggedOrderId(null);
                      setHoveredColumn(null);
                    }}
                    onDragStart={setDraggedOrderId}
                    onStatusChange={moveOrder}
                    onDelete={deleteOrder}
                    order={order}
                    statusOptions={columns}
                  />
                ))}
                {columnOrders.length === 0 && <p className="muted" style={{ fontSize: 12, padding: "8px 3px" }}>Перетащите заказ сюда</p>}
              </section>
            );
          })}
        </div>
        {trash.length > 0 && (
          <section className="panel trash-panel" aria-label="Корзина заказов">
            <div className="panel-heading"><strong>Корзина заказов</strong><span className="badge">{trash.length}</span></div>
            <div className="trash-list">
              {trash.map((order) => (
                <div className="trash-row" key={order.id}>
                  <div><strong>{order.client}</strong><div className="muted">{order.id} · {order.item}</div></div>
                  <button className="button button-outline" onClick={() => void restoreOrder(order.id)} type="button">Восстановить</button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
