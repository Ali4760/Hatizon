import test from "node:test";
import assert from "node:assert/strict";
import { categoryLabel, matchesShopCategory, searchScore, discountPercent, discountedPrice, validatePromotions } from "../lib/catalog-policy.ts";

const product = { name: "Wireless Bluetooth Earbuds", category: "Audio", description: "Compact rechargeable case", specs: { Connection: "Bluetooth" },
  variants: [{ name: "Black", sku: "BUD-01" }], searchKeywords: ["handsfree", "music"] };

test("search uses related words, keywords, variants and specifications", () => {
  for (const query of ["ear buds", "EARPHONES", "handsfree", "wireless black", "Bluetooth", "music", "BUD 01"]) assert.ok(searchScore(product, query) > 0, query);
  assert.equal(searchScore(product, "protein"), 0);
  assert.equal(searchScore(product, "wireless red"), 0);
  const title = { ...product, name: "Music Earbuds", description: "" };
  assert.ok(searchScore(title, "music") > searchScore({ ...product, searchKeywords: [], description: "music" }, "music"));
});

test("category names are normalized and collection filters include their children", () => {
  assert.equal(categoryLabel(" audio "), "Audio");
  assert.equal(categoryLabel("Travel   Accessories"), "Travel Accessories");
  assert.ok(matchesShopCategory(" audio ", "Tech & Accessories"));
  assert.ok(matchesShopCategory("Protein", "Gym & Supplements"));
  assert.ok(matchesShopCategory("Travel Accessories", "travel accessories"));
  assert.equal(matchesShopCategory("Protein", "Tech & Accessories"), false);
});

test("the highest applicable offer wins once without stacking", () => {
  const settings = { siteDiscountPercent: 10, categoryDiscounts: { Audio: 20, "Tech & Accessories": 15 } };
  assert.equal(discountPercent({ category: "Audio", discountPercent: 5 }, settings), 20);
  assert.equal(discountPercent({ category: "Audio", discountPercent: 30 }, settings), 30);
  assert.equal(discountPercent({ category: "Protein" }, settings), 10);
  assert.equal(discountedPrice(100000, 20), 80000);
  assert.equal(discountedPrice(1999, 15), 1699);
  assert.equal(discountedPrice(1, 99), 1);
});

test("invalid and ambiguous discount settings are rejected", () => {
  for (const percent of [-1, 100, 5.5, "10", null]) assert.throws(() => validatePromotions({ siteDiscountPercent: percent, categoryDiscounts: {} }));
  assert.throws(() => validatePromotions({ siteDiscountPercent: 0, categoryDiscounts: { Audio: 5, audio: 10 } }));
  assert.throws(() => validatePromotions({ siteDiscountPercent: 0, categoryDiscounts: { Audio: 100 } }));
  assert.deepEqual(validatePromotions({ siteDiscountPercent: 0, categoryDiscounts: {} }), { siteDiscountPercent: 0, categoryDiscounts: {} });
});
