import type { ProductInput } from "./commerce";

// Fictional preview products. Live supplement listings require the supplier's verified label and photos.
export const fitnessSeedProducts: ProductInput[] = [
  {
    slug: "whey-protein", name: "Whey Protein", category: "Protein",
    description: "A sample whey protein listing for the Haziton catalog. Ingredients, allergens, nutrition, and product directions will be supplied from the verified manufacturer label before sale.",
    images: ["/products/protein.webp"], specs: { "Product type": "Protein powder", "Pack size": "1 kg sample pack", "Label information": "Pending supplier verification" },
    warranty: "See returns policy for supplement return conditions", status: "published",
    variants: [{ sku: "HZ-WHEY-1KG", name: "Sample pack", price: 949900, stock: 20 }],
  },
  {
    slug: "pre-workout", name: "Pre-workout", category: "Pre-workout",
    description: "A sample pre-workout listing. Ingredients, caffeine content, warnings, and directions will be taken from the verified product label before sale.",
    images: ["/products/pre-workout.webp"], specs: { "Product type": "Pre-workout supplement", "Label information": "Pending supplier verification" },
    warranty: "See returns policy for supplement return conditions", status: "published",
    variants: [{ sku: "HZ-PREWORKOUT", name: "Sample pack", price: 499900, stock: 16 }],
  },
  {
    slug: "padded-lifting-belt", name: "Padded Lifting Belt", category: "Lifting Belts",
    description: "A padded fabric waist belt with an adjustable buckle closure for your lifting kit. Check the waist measurement before choosing a size.",
    images: ["/products/lifting-belt.webp"], specs: { Material: "Padded fabric", Closure: "Buckle", "Waist sizes": "Medium 75–95 cm · Large 90–110 cm" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-BELT-M", name: "Medium", price: 299900, stock: 18 }, { sku: "HZ-BELT-L", name: "Large", price: 299900, stock: 14 }],
  },
  {
    slug: "training-gloves", name: "Training Gloves", category: "Training Gloves",
    description: "Fingerless gym gloves with padded palms and an adjustable wrist fastening. Supplied as a pair.",
    images: ["/products/gloves.webp"], specs: { Design: "Fingerless", Contents: "One pair", Color: "Black and charcoal" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-GLOVES-M", name: "Medium", price: 189900, stock: 24 }, { sku: "HZ-GLOVES-L", name: "Large", price: 189900, stock: 19 }],
  },
  {
    slug: "cotton-lifting-straps", name: "Cotton Lifting Straps", category: "Lifting Straps",
    description: "Cotton hand straps with wrist loops for your gym bag. Supplied as a pair.",
    images: ["/products/straps.webp"], specs: { Material: "Cotton webbing", Contents: "One pair", Color: "Black" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-LIFTING-STRAPS", name: "Black", price: 119900, stock: 30 }],
  },
  {
    slug: "wrist-wraps", name: "Wrist Wraps", category: "Wrist Wraps",
    description: "Fabric wrist wraps with hook-and-loop fastening and a thumb loop. Supplied as a pair.",
    images: ["/products/wrist-wraps.webp"], specs: { Closure: "Hook and loop", Contents: "One pair", Color: "Black and purple" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-WRIST-WRAPS", name: "Black and purple", price: 139900, stock: 23 }],
  },
  {
    slug: "gym-shaker", name: "Gym Shaker", category: "Shakers",
    description: "A smoky translucent shaker with a flip-top lid for mixing and carrying your drink.",
    images: ["/products/shaker.webp"], specs: { Capacity: "600 ml", Lid: "Flip top", Care: "Hand wash" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-SHAKER-SMOKE", name: "Smoke", price: 99900, stock: 32 }],
  },
  {
    slug: "training-knee-sleeves", name: "Training Knee Sleeves", category: "Knee Sleeves",
    description: "Flexible fabric knee sleeves for your training kit. Supplied as a pair. Check the size before ordering.",
    images: ["/products/knee-sleeves.webp"], specs: { Contents: "One pair", Color: "Charcoal" },
    warranty: "See returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-KNEE-SLEEVES-M", name: "Medium", price: 249900, stock: 12 }, { sku: "HZ-KNEE-SLEEVES-L", name: "Large", price: 249900, stock: 13 }],
  },
];
