"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function MetasError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar as metas"
      back={{ href: "/assistente", label: "Voltar para o Assistente" }}
    />
  );
}
