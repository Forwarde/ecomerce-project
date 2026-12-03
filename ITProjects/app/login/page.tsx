import Link from "next/link";
import { Github, Scissors } from "lucide-react";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getAdminSession } from "@/lib/admin-session";

type LoginPageProps = {
  searchParams: {
    error?: string;
  };
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  if (getAdminSession()) redirect("/admin");

  const errorMessage = {
    "not-collaborator": "Этот GitHub-аккаунт не добавлен коллаборатором в Forwarde/ecomerce-project.",
    setup: "Вход через GitHub ещё не настроен. Обратитесь к администратору приложения.",
    oauth: "Не удалось выполнить вход через GitHub. Попробуйте ещё раз.",
  }[searchParams.error ?? ""];

  return (
    <main className="login-page">
      <Link aria-label="AtelierFlow — главная" className="brand-mark login-brand" href="/">
        <span className="brand-icon"><Scissors size={18} /></span>
        AtelierFlow
      </Link>
      <Card className="login-card">
        <div className="login-heading">
          <span className="eyebrow eyebrow-dark">Рабочее пространство</span>
          <h1>Вход в ателье</h1>
          <p>Войти могут GitHub-аккаунты, добавленные коллабораторами репозитория.</p>
        </div>
        {errorMessage && <p className="login-error" role="alert">{errorMessage}</p>}
        <Link className="button login-submit" href="/api/auth/github">
          <Github aria-hidden="true" size={18} />
          Продолжить через GitHub
        </Link>
      </Card>
    </main>
  );
}
