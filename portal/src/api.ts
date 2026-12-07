const TOKEN_KEY = "queueflow.token";

let memoryToken: string | null = readStoredToken();

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export type User = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "developer";
  createdAt: string;
};

export type Session = {
  token: string;
  user: User;
};

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type UnauthorizedHandler = () => void;

let onUnauthorized: UnauthorizedHandler | null = null;

export function getToken(): string | null {
  return memoryToken;
}

export function setToken(token: string | null): void {
  memoryToken = token;

  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
    return;
  }

  sessionStorage.removeItem(TOKEN_KEY);
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

type ApiBody<T> = {
  success?: boolean;
  message?: string;
  data?: T;
};

const apiBase = import.meta.env.VITE_API_URL ?? "";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);

  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = memoryToken;

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${apiBase}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "The API is not reachable.");
  }

  let payload: ApiBody<T> = {};

  try {
    payload = (await response.json()) as ApiBody<T>;
  } catch {
    payload = {};
  }

  if (response.status === 401 && token) {
    setToken(null);
    onUnauthorized?.();
  }

  if (!response.ok) {
    throw new ApiError(response.status, payload.message ?? "Request failed");
  }

  return payload as T;
}
