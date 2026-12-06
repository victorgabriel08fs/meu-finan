"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function GatilhosError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar quando você gasta"
      back={{ href: "/assistente/humor", label: "Voltar para o Humor" }}
    />
  );
}
