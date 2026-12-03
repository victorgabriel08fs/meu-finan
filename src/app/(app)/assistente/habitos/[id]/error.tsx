"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function HabitoError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar o hábito"
      back={{ href: "/assistente/habitos", label: "Voltar para os hábitos" }}
    />
  );
}
