import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Assemble des classes et laisse la dernière classe Tailwind l'emporter en cas de conflit. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
