export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error ?? "Something went wrong. Please try again.")
  return json as T
}

export function errorText(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Please try again."
}
