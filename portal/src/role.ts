import type { User } from "./api.js";

export function roleLabel(role: User["role"] | undefined): string {
  if (role === "admin") {
    return "Admin";
  }

  if (role === "developer") {
    return "Developer";
  }

  return "";
}
