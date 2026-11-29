import Image, { type ImageProps } from "next/image";
import { hatizonPhotoUrl, markazImageUrl } from "@/lib/product-images";

export function CatalogImage({ src, ...props }: Omit<ImageProps, "src" | "unoptimized" | "loader"> & { src: string }) {
  const external = hatizonPhotoUrl(src) ?? markazImageUrl(src);
  return <Image {...props} src={external || src} unoptimized={Boolean(external)} referrerPolicy="no-referrer" />;
}
