"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function SonoError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar o sono"
      back={{ href: "/assistente/humor", label: "Voltar para o Humor" }}
    />
  );
}
