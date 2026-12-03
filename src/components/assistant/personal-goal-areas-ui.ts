import {
  BriefcaseBusiness,
  GraduationCap,
  HeartPulse,
  type LucideIcon,
  Palette,
  Target,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { PersonalGoalArea } from "@/lib/personal-goals/rules";

/** The area icons of AREA_META (src/lib/personal-goals/rules.ts) as Lucide components. */
export const AREA_ICONS: Record<PersonalGoalArea, LucideIcon> = {
  personal: UserRound,
  professional: BriefcaseBusiness,
  health: HeartPulse,
  studies: GraduationCap,
  relationships: UsersRound,
  leisure: Palette,
  other: Target,
};
