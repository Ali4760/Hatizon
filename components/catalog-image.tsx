import Image, { type ImageProps } from "next/image";
import { markazImageUrl } from "@/lib/product-images";

export function CatalogImage({ src, ...props }: Omit<ImageProps, "src" | "unoptimized" | "loader"> & { src: string }) {
  const external = markazImageUrl(src);
  return <Image {...props} src={external || src} unoptimized={Boolean(external)} referrerPolicy="no-referrer" />;
}
