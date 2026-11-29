import { randomUUID } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { fitnessSeedProducts } from "../lib/fitness-products";
import { seedProducts } from "../lib/seed-products";

// Loads the starter catalog into Cloud Firestore once, skipping slugs that already exist.
// Run locally with ADC (`gcloud auth application-default login`) or GOOGLE_APPLICATION_CREDENTIALS.
async function main() {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "hatizon-38a30";
  if (!getApps().length) initializeApp({ projectId });
  const firestore = getFirestore();
  const products = firestore.collection("products");
  const existing = await products.select("slug").get();
  const existingSlugs = new Set(existing.docs.map((doc) => doc.get("slug") as string));

  const starter = [...fitnessSeedProducts, ...seedProducts];
  let created = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  for (const [position, input] of starter.entries()) {
    if (existingSlugs.has(input.slug)) {
      skipped += 1;
      continue;
    }
    const id = randomUUID();
    await products.doc(id).set({
      id,
      slug: input.slug,
      name: input.name,
      category: input.category,
      description: input.description,
      images: input.images,
      specs: input.specs,
      warranty: input.warranty,
      status: input.status,
      searchKeywords: input.searchKeywords ?? [],
      discountPercent: input.discountPercent ?? 0,
      freeDelivery: input.freeDelivery ?? false,
      sortPosition: position,
      createdAt: now,
      updatedAt: now,
      variants: input.variants.map((variant) => ({
        id: randomUUID(),
        sku: variant.sku,
        name: variant.name,
        price: variant.price,
        stock: variant.stock,
      })),
    });
    created += 1;
  }

  const promotionsRef = firestore.collection("settings").doc("promotions");
  if (!(await promotionsRef.get()).exists) {
    await promotionsRef.set({ value: { siteDiscountPercent: 0, categoryDiscounts: {} } });
  }
  console.log(`Firestore seed complete for ${projectId}: ${created} created, ${skipped} skipped.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
