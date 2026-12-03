import assert from "node:assert/strict";
import test from "node:test";
import { catalogImageUrl, hatizonPhotoBase, hatizonPhotoUrl, markazImageUrl } from "../lib/product-images.ts";

const source = "https://static.markaz.app/appContentImages/858568692126/MainImageimage_1.webp";
const exported = `https://www.markaz.app/api/export/image/MainImageimage_1.webp?src=${encodeURIComponent(source)}`;

test("Markaz export image links resolve to the original CDN image", () => {
  assert.equal(markazImageUrl(exported), source);
  assert.equal(catalogImageUrl(exported), source);
  assert.equal(markazImageUrl(source), source);
  assert.equal(markazImageUrl(source + "#photo"), source);
  const spaced = "https://static.markaz.app/appContentImages/858568692126/Main%20Image%20(1).jpg";
  assert.equal(markazImageUrl(`https://www.markaz.app/api/export/image/Main%20Image%20(1).jpg?src=${encodeURIComponent(spaced)}`), spaced);
});

test("all five image rows retain distinct original URLs", () => {
  const images = Array.from({ length: 5 }, (_, index) => exported.replaceAll("image_1", `image_${index + 1}`));
  assert.equal(new Set(images.map(markazImageUrl)).size, 5);
  assert.ok(images.every((image) => markazImageUrl(image)?.startsWith("https://static.markaz.app/appContentImages/")));
});

test("untrusted URLs cannot become remote catalog images", () => {
  for (const value of [
    "http://static.markaz.app/appContentImages/1/photo.webp",
    "https://static.markaz.app.evil.example/appContentImages/1/photo.webp",
    "https://evil.example/appContentImages/1/photo.webp",
    "https://static.markaz.app@evil.example/appContentImages/1/photo.webp",
    "https://user:password@static.markaz.app/appContentImages/1/photo.webp",
    "https://static.markaz.app:444/appContentImages/1/photo.webp",
    "https://127.0.0.1/photo.webp", "https://169.254.169.254/latest/meta-data/",
    "//static.markaz.app/appContentImages/1/photo.webp", "javascript:alert(1)",
    "data:image/svg+xml,<svg/>", "https://static.markaz.app/appContentImages/1/photo.svg",
    "https://static.markaz.app/api/private/photo.webp",
    "https://static.markaz.app/appContentImages/1/%2e%2e%2fphoto.webp",
    source + "?redirect=https://evil.example/photo.webp", source + "\n",
  ]) assert.equal(catalogImageUrl(value), null, value);
});

test("the export wrapper only unwraps a single approved Markaz image", () => {
  for (const value of [
    "https://www.markaz.app/api/export/image/x.webp?src=https://127.0.0.1/private.webp",
    "https://www.markaz.app/api/export/image/x.webp?src=https://evil.example/photo.webp",
    exported + "&src=" + encodeURIComponent(source),
    "https://www.markaz.app/api/export/image/x.webp?src=" + encodeURIComponent(exported),
    "https://www.markaz.app/not-the-export-route/x.webp?src=" + encodeURIComponent(source),
  ]) assert.equal(markazImageUrl(value), null, value);
});

test("Hatizon CDN and local catalog photos remain valid without allowing arbitrary paths", () => {
  const uploaded = `${hatizonPhotoBase}${"a".repeat(64)}.webp`;
  assert.equal(hatizonPhotoUrl(uploaded), uploaded);
  assert.equal(catalogImageUrl(uploaded), uploaded);
  assert.equal(catalogImageUrl("/products/protein.webp"), "/products/protein.webp");
  for (const value of [
    `${hatizonPhotoBase}not-a-hash.webp`,
    `${hatizonPhotoBase}${"a".repeat(64)}.png`,
    `${hatizonPhotoBase}${"a".repeat(64)}.webp?v=1`,
    "https://cdn.jsdelivr.net/gh/someone/else@main/" + "a".repeat(64) + ".webp",
    `/media/${"a".repeat(64)}.webp`,
    "/api/admin/products", "/products/../secret.jpg", "//evil.example/photo.jpg", "\\\\server\\photo.jpg", "/products/photo.webp?url=https://evil.example",
  ]) {
    assert.equal(catalogImageUrl(value), null, value);
  }
});

test("invalid cell values and oversized URLs are rejected", () => {
  for (const value of [null, undefined, {}, 42, true, "", source + "a".repeat(2048)]) assert.equal(markazImageUrl(value), null);
});
