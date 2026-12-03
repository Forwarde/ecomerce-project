"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Check, Sparkles } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { Button } from "@/components/ui/button";
import { parseClientMessage } from "@/lib/ai-parser.mjs";

const measurementSchema = z.object({
  name: z.string().trim().min(2, "Введите имя (не менее 2 символов).").max(80, "Имя слишком длинное."),
  phone: z.string().trim().regex(/^\+?[0-9\s()-]{10,18}$/, "Введите корректный номер телефона."),
  sleeveLength: z.coerce.number().min(30, "Минимум 30 см.").max(100, "Максимум 100 см."),
  chest: z.coerce.number().min(50, "Минимум 50 см.").max(180, "Максимум 180 см."),
});

type MeasurementForm = z.infer<typeof measurementSchema>;

const fieldLabels: Record<string, string> = {
  name: "Имя",
  phone: "Телефон",
  chest: "Обхват груди",
  sleeveLength: "Длина рукава",
};

export default function NewClientPage() {
  const [saved, setSaved] = useState("");
  const [rawText, setRawText] = useState("");
  const [aiNote, setAiNote] = useState("");
  const [parsed, setParsed] = useState<ReturnType<typeof parseClientMessage> | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<MeasurementForm>({
    resolver: zodResolver(measurementSchema),
    defaultValues: { name: "", phone: "", sleeveLength: undefined, chest: undefined },
  });

  const onSubmit = (values: MeasurementForm) => {
    setSaved(`Профиль клиента «${values.name}» сохранён. (Демо: данные не отправляются на сервер.)`);
  };

  const handleParse = () => {
    const result = parseClientMessage(rawText);
    setParsed(result);

    const filled: string[] = [];
    if (result.name) { setValue("name", result.name); filled.push(fieldLabels.name); }
    if (result.phone) { setValue("phone", result.phone); filled.push(fieldLabels.phone); }
    if (result.sleeveLength !== null) { setValue("sleeveLength", result.sleeveLength); filled.push(fieldLabels.sleeveLength); }
    if (result.chest !== null) { setValue("chest", result.chest); filled.push(fieldLabels.chest); }

    setAiNote(
      filled.length
        ? `ИИ заполнил: ${filled.join(", ")}. Проверьте значения перед сохранением.`
        : "ИИ не нашёл полей профиля в этом тексте. Уточните данные вручную.",
    );
  };

  const handleClear = () => {
    setRawText("");
    setParsed(null);
    setAiNote("");
  };

  const extras = parsed
    ? [
        parsed.garment && `изделие — ${parsed.garment}`,
        parsed.fabric && `ткань — ${parsed.fabric}`,
        parsed.deadline && `срок — ${parsed.deadline}`,
        parsed.urgent && "срочно",
      ].filter(Boolean)
    : [];

  return (
    <>
      <AdminHeader description="Заполните контакты и основные мерки клиента." title="Новый профиль клиента" />
      <section className="panel ai-assistant">
        <div className="ai-assistant-head"><Sparkles size={18} /> ИИ-помощник · разбор заявки</div>
        <p className="ai-hint">Вставьте сообщение клиента из WhatsApp или Telegram — помощник найдёт имя, телефон и мерки и заполнит форму. Работает офлайн, без внешних сервисов.</p>
        <label className="sr-only" htmlFor="ai-raw">Сообщение клиента</label>
        <textarea
          className="ai-textarea"
          id="ai-raw"
          onChange={(event) => setRawText(event.target.value)}
          placeholder="Например: Здравствуйте, меня зовут Анна Смирнова, +7 701 234 56 78, пошив пальто, обхват груди 92, рукав 62"
          value={rawText}
        />
        <div className="ai-actions">
          <Button onClick={handleParse} type="button">Разобрать с ИИ</Button>
          {(rawText || parsed) && <Button onClick={handleClear} type="button" variant="outline">Очистить</Button>}
          {aiNote && <span aria-live="polite" className="success-message">{aiNote}</span>}
        </div>
        {parsed && (
          <div className="ai-result">
            <span className="muted" style={{ fontSize: 12 }}>Уверенность разбора: {Math.round(parsed.confidence * 100)}%</span>
            <div className="ai-chips">
              {parsed.recognized.map((field) => <span className="ai-chip" key={field}><Check aria-hidden="true" size={12} />{fieldLabels[field]}</span>)}
              {parsed.missing.map((field) => <span className="ai-chip ai-chip-missing" key={field}>{fieldLabels[field]} — не найдено</span>)}
            </div>
            {extras.length > 0 && <p className="ai-note">Распознано дополнительно: {extras.join("; ")}.</p>}
          </div>
        )}
      </section>
      <section className="panel form-panel">
        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          <div className="form-grid">
            <div className="form-field"><label htmlFor="client-name">Имя клиента</label><input autoComplete="name" className="field-input" id="client-name" placeholder="Например, Анна Смирнова" {...register("name")} />{errors.name && <span className="field-error">{errors.name.message}</span>}</div>
            <div className="form-field"><label htmlFor="client-phone">Телефон</label><input autoComplete="tel" className="field-input" id="client-phone" placeholder="+7 701 234 56 78" {...register("phone")} />{errors.phone && <span className="field-error">{errors.phone.message}</span>}</div>
            <div className="form-field"><label htmlFor="sleeve-length">Длина рукава, см</label><input className="field-input" id="sleeve-length" max="100" min="30" placeholder="Например, 62" type="number" {...register("sleeveLength")} />{errors.sleeveLength && <span className="field-error">{errors.sleeveLength.message}</span>}</div>
            <div className="form-field"><label htmlFor="chest">Обхват груди, см</label><input className="field-input" id="chest" max="180" min="50" placeholder="Например, 92" type="number" {...register("chest")} />{errors.chest && <span className="field-error">{errors.chest.message}</span>}</div>
          </div>
          <div className="form-footer"><Button disabled={isSubmitting} type="submit">{isSubmitting ? "Сохранение..." : "Сохранить профиль"}</Button>{saved && <span aria-live="polite" className="success-message">{saved}</span>}</div>
        </form>
      </section>
    </>
  );
}
