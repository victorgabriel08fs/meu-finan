"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function AjustesAssistenteError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar a autorização"
      back={{ href: "/ajustes", label: "Voltar para Ajustes" }}
    />
  );
}
