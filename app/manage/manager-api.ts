export async function managerApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.error || (response.status === 401 ? "Your session expired. Sign in again." : "The request failed. Try again."));
  }
  return result as T;
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "The request failed. Try again.";
}
