import type { ProductInput } from "./commerce";

// Local catalog for exercising the storefront before real SKUs are entered.
export const seedProducts: ProductInput[] = [
  {
    slug: "pulse-nc-headphones", name: "Pulse NC Headphones", category: "Audio",
    description: "Wireless over-ear headphones with active noise cancellation, cushioned ear cups, and a foldable design for everyday listening.",
    images: ["/products/headphones.webp"], specs: { Connection: "Bluetooth 5.3", Charging: "USB-C", "Noise control": "Active noise cancellation", "Battery life": "Up to 35 hours" },
    warranty: "6-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-PULSE-NC-STN", name: "Stone", price: 1249900, stock: 22 }],
  },
  {
    slug: "aero-buds-pro", name: "Aero Buds Pro", category: "Audio",
    description: "Compact wireless earbuds with touch controls, a pocket-sized charging case, and microphones for calls.",
    images: ["/products/earbuds.webp"], specs: { Connection: "Bluetooth 5.3", Charging: "USB-C case", "In the box": "Earbuds, case, three pairs of tips", "Battery life": "Up to 24 hours with case" },
    warranty: "6-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-AERO-BLK", name: "Graphite", price: 649900, stock: 32 }],
  },
  {
    slug: "loop-s1-smartwatch", name: "Loop S1 Smartwatch", category: "Smartwatches",
    description: "A slim everyday smartwatch for notifications, activity tracking, and customizable watch faces.",
    images: ["/products/watch.webp"], specs: { Compatibility: "Android and iOS with companion app", Display: "1.8-inch touch display", Connection: "Bluetooth", Charging: "Magnetic charging cable" },
    warranty: "6-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-LOOP-S1-BLK", name: "Midnight", price: 999900, stock: 19 }],
  },
  {
    slug: "flex-usb-c-cable", name: "Flex USB-C Cable", category: "Cables & Charging",
    description: "Braided USB-C to USB-C cable for charging and everyday data sync with compatible devices.",
    images: ["/products/cable.webp"], specs: { Connectors: "USB-C to USB-C", "Maximum power": "60 W USB Power Delivery", Data: "USB 2.0", Video: "No video output" },
    warranty: "3-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-FLEX-C-1M", name: "1 metre", price: 149900, stock: 55 }, { sku: "HZ-FLEX-C-2M", name: "2 metres", price: 189900, stock: 30 }],
  },
  {
    slug: "clearcall-wired-handsfree", name: "ClearCall Wired Handsfree", category: "Audio",
    description: "Wired in-ear handsfree with an inline microphone and playback controls.",
    images: ["/products/handsfree.webp"], specs: { Connector: "USB-C", "Cable length": "1.2 metres", Microphone: "Inline microphone" },
    warranty: "3-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-CLEARCALL-C", name: "Black", price: 129900, stock: 38 }],
  },
  {
    slug: "volt-30w-wall-charger", name: "Volt 30W Wall Charger", category: "Cables & Charging",
    description: "A compact single-port wall charger for compatible USB-C phones and accessories.",
    images: ["/products/charger.webp"], specs: { Output: "Up to 30 W USB Power Delivery", Port: "USB-C", "In the box": "Wall charger" },
    warranty: "6-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-VOLT-30W", name: "White", price: 299900, stock: 25 }],
  },
  {
    slug: "arc-foldable-stand", name: "Arc Foldable Stand", category: "Accessories",
    description: "A fold-flat desk stand with an adjustable viewing angle and soft pads to hold your phone steady.",
    images: ["/products/stand.webp"], specs: { Material: "Aluminium alloy", Compatibility: "Phones up to 7 inches", Finish: "Matte" },
    warranty: "3-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-ARC-STAND", name: "Graphite", price: 199900, stock: 33 }],
  },
  {
    slug: "core-10k-power-bank", name: "Core 10K Power Bank", category: "Cables & Charging",
    description: "A portable power bank with USB-C charging and an easy-to-read battery indicator.",
    images: ["/products/powerbank.webp"], specs: { Capacity: "10,000 mAh nominal", Port: "USB-C", "Maximum power": "20 W on compatible devices" },
    warranty: "6-month limited warranty on manufacturing defects", status: "published",
    variants: [{ sku: "HZ-CORE-10K", name: "Charcoal", price: 449900, stock: 24 }],
  },
];

export const departmentSeedProducts: ProductInput[] = [
  {
    slug: "insulated-travel-tumbler", name: "Insulated Travel Tumbler", category: "Home & Kitchen",
    description: "A stainless steel tumbler with a removable lid for drinks at home or on the commute.",
    images: ["/products/tumbler.webp"], specs: { Capacity: "500 ml", Material: "Stainless steel", Care: "Hand wash" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-TUMBLER-RUST", name: "Terracotta", price: 219900, stock: 24 }],
  },
  {
    slug: "sage-stoneware-bowls", name: "Sage Stoneware Bowls", category: "Home & Kitchen",
    description: "Three nesting bowls for serving snacks, breakfast, or sides.",
    images: ["/products/bowls.webp"], specs: { Material: "Glazed stoneware", Quantity: "Set of 3", Finish: "Speckled sage" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-BOWLS-SAGE-3", name: "Sage", price: 289900, stock: 18 }],
  },
  {
    slug: "everyday-canvas-tote", name: "Everyday Canvas Tote", category: "Fashion",
    description: "An open-top cotton canvas bag with long handles for shopping and daily errands.",
    images: ["/products/tote.webp"], specs: { Material: "Cotton canvas", Dimensions: "38 × 42 cm", Color: "Natural ivory" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-TOTE-NATURAL", name: "Natural", price: 149900, stock: 32 }],
  },
  {
    slug: "amber-bathroom-set", name: "Amber Bathroom Set", category: "Beauty & Care",
    description: "A refillable pump and matching jar for organizing your bathroom counter.",
    images: ["/products/bath-set.webp"], specs: { Material: "Amber glass", Contents: "Pump bottle and jar", Fill: "Supplied empty" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-BATH-AMBER", name: "Amber", price: 179900, stock: 27 }],
  },
  {
    slug: "sage-exercise-mat", name: "Sage Exercise Mat", category: "Sports & Outdoors",
    description: "A textured roll-up mat with a carry strap for stretching and floor workouts.",
    images: ["/products/exercise-mat.webp"], specs: { Dimensions: "183 × 61 cm", Thickness: "6 mm", Contents: "Mat and strap" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-MAT-SAGE", name: "Sage", price: 359900, stock: 16 }],
  },
  {
    slug: "plum-notebook-set", name: "Plum Notebook Set", category: "Stationery",
    description: "A hardbound lined notebook and pen for desk notes, lists, and journaling.",
    images: ["/products/notebook.webp"], specs: { Size: "A5", Pages: "160 lined pages", Contents: "Notebook and pen" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-NOTEBOOK-PLUM", name: "Plum", price: 119900, stock: 35 }],
  },
  {
    slug: "wooden-building-blocks", name: "Wooden Building Blocks", category: "Toys & Games",
    description: "Colorful wooden blocks in simple geometric shapes for stacking and building.",
    images: ["/products/blocks.webp"], specs: { Material: "Wood", Shapes: "Assorted", Finish: "Painted" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-BLOCKS-COLOUR", name: "Multicolor", price: 199900, stock: 21 }],
  },
  {
    slug: "blue-pet-bowl", name: "Blue Pet Bowl", category: "Pet Supplies",
    description: "An everyday food or water bowl with a rubber base.",
    images: ["/products/pet-bowl.webp"], specs: { Capacity: "450 ml", Base: "Rubber", Care: "Hand wash" },
    warranty: "See the store’s returns and warranty policy", status: "published",
    variants: [{ sku: "HZ-PET-BOWL-BLUE", name: "Dusty blue", price: 109900, stock: 29 }],
  },
];
