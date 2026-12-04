"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function DiarioDiaError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar a página do diário"
      back={{ href: "/assistente/diario", label: "Voltar para o diário" }}
    />
  );
}
