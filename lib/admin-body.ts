export async function readAdminBody(request: Request, maximum: number) {
  if (Number(request.headers.get("content-length")) > maximum) throw new Error("The upload is too large.");
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel().catch(() => undefined);
        throw new Error("The upload is too large.");
      }
      parts.push(value);
    }
    return Buffer.concat(parts, size);
  } finally {
    reader.releaseLock();
  }
}

export async function readAdminForm(request: Request, maximumFileBytes: number) {
  const bytes = await readAdminBody(request, maximumFileBytes + 16_384);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
}
