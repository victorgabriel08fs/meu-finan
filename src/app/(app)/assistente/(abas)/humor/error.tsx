"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function HumorError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar o humor"
      back={{ href: "/assistente", label: "Voltar para o Assistente" }}
    />
  );
}
