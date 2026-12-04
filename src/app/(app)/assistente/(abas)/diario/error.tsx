"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function DiarioError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar o diário"
      back={{ href: "/assistente", label: "Voltar para o Assistente" }}
    />
  );
}
