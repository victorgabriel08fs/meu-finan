"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function AssistenteError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar o Assistente"
      back={{ href: "/inicio", label: "Voltar para o Início" }}
    />
  );
}
