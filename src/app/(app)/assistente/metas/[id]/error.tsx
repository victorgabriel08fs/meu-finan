"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function MetaError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar a meta"
      back={{ href: "/assistente/metas", label: "Voltar para as metas" }}
    />
  );
}
