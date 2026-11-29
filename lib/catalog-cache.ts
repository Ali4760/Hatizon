const catalogTag = "catalog";
const wrappers = new Map<string, () => Promise<unknown>>();

function cacheEnabled() {
  return process.env.HAZITON_CATALOG !== "memory";
}

// Shoppers read a copy that refreshes every few minutes, keeping Firestore reads well inside the free quota.
// Falls back to direct execution outside Next.js (for example, unit tests).
export async function runCached<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cacheEnabled()) return load();
  try {
    let wrapped = wrappers.get(key) as (() => Promise<T>) | undefined;
    if (!wrapped) {
      const { unstable_cache } = await import("next/cache");
      wrapped = unstable_cache(load, [key], { revalidate: 300, tags: [catalogTag] });
      wrappers.set(key, wrapped);
    }
    return await wrapped();
  } catch (error) {
    if (error instanceof Error && error.message.includes("incrementalCache missing")) return load();
    throw error;
  }
}

export async function invalidateCatalogCache() {
  if (!cacheEnabled()) return;
  try {
    const { revalidateTag } = await import("next/cache");
    revalidateTag(catalogTag, { expire: 0 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("static generation store missing")) return;
    throw error;
  }
}
