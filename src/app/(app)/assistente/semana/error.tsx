"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function SemanaError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar a semana"
      back={{ href: "/assistente", label: "Voltar para o Assistente" }}
    />
  );
}
