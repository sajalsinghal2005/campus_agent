const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

if (!configuredApiBaseUrl) {
  throw new Error("NEXT_PUBLIC_API_URL must be configured for the frontend.");
}

const apiBaseUrl = configuredApiBaseUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${apiBaseUrl}/${path.replace(/^\/+/, "")}`;
}
