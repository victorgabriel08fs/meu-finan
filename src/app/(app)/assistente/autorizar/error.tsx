"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function AutorizarError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para abrir a autorização"
      back={{ href: "/inicio", label: "Voltar para o Início" }}
    />
  );
}
