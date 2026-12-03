"use client";

import {
  RouteError,
  type RouteErrorProps,
} from "@/components/dashboard/route-error";

export default function HabitosError(props: RouteErrorProps) {
  return (
    <RouteError
      {...props}
      title="Não deu para carregar os hábitos"
      back={{ href: "/assistente", label: "Voltar para o Assistente" }}
    />
  );
}
