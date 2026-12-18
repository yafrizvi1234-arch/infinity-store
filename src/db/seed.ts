import { count, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import {
  blogPosts,
  brands,
  categories,
  coupons,
  giftCards,
  products,
  promotionalBanners,
  shippingZones,
  storeSettings,
  warehouses,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export const DEFAULT_STORE_SETTINGS = {
  storeName: 'INFINITY STORE',
  tagline: 'Precision Objects & Modern Essentials',
  supportEmail: 'concierge@infinitystore.example',
  supportPhone: '+1 (415) 890-4420',
  headquarters: 'Zurich · Tokyo · New York',
  currencyCode: 'USD',
  currencySymbol: '$',
  freeShippingThresholdCents: 25000,
  flatShippingCents: 1800,
  taxRateBps: 0,
  promoBannerEnabled: true,
  promoBannerText: 'Complimentary express courier shipping on orders over $250 · Demo code: INFINITY10',
  codEnabled: true,
  bkashEnabled: true,
  bkashNumber: '01700-000000',
  bkashAccountType: 'Personal',
  nagadEnabled: true,
  nagadNumber: '01800-000000',
  nagadAccountType: 'Personal',
  onlineDemoEnabled: true,
  guestCheckoutEnabled: true,
  maintenanceMode: false,
  seoTitle: 'INFINITY STORE — Precision Objects & Modern Essentials',
  seoDescription:
    'Architectural electronics, brushed titanium horology, studio lighting, and minimalist travel goods curated with verified provenance.',
  loyaltyPointsPerDollar: 1,
  referralRewardCents: 1500,
};

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      // Ensure default website settings exist
      const existingSettings = await db.select({ value: count() }).from(storeSettings);
      if (Number(existingSettings[0]?.value ?? 0) === 0) {
        await db
          .insert(storeSettings)
          .values({
            key: 'general',
            value: DEFAULT_STORE_SETTINGS,
          })
          .onConflictDoNothing();
      }

      // Ensure featured brands exist
      const existingBrands = await db.select({ value: count() }).from(brands);
      if (Number(existingBrands[0]?.value ?? 0) === 0) {
        await db
          .insert(brands)
          .values([
            {
              name: 'Aether Acoustics',
              slug: 'aether-acoustics',
              logoUrl: '/src/assets/images/product_audio_headphones_1797563183531.jpg',
              description: 'Swiss-tuned studio transducers and reference-grade noise cancellation.',
              country: 'Switzerland',
              isFeatured: true,
            },
            {
              name: 'Meridian Horology',
              slug: 'meridian-horology',
              logoUrl: '/src/assets/images/product_chronograph_watch_1797563185214.jpg',
              description: 'Grade-5 brushed titanium mechanical chronographs built for 10 ATM endurance.',
              country: 'Switzerland',
              isFeatured: true,
            },
            {
              name: 'Atelier Light',
              slug: 'atelier-light',
              logoUrl: '/src/assets/images/product_desk_lamp_1797563187036.jpg',
              description: '97+ CRI optical architectural desk and studio lighting instruments.',
              country: 'Germany',
              isFeatured: true,
            },
            {
              name: 'Monolith Leather',
              slug: 'monolith-leather',
              logoUrl: '/src/assets/images/product_leather_weekender_1797563185442.jpg',
              description: 'Vegetable-tanned full-grain European leather travel architecture.',
              country: 'Italy',
              isFeatured: true,
            },
            {
              name: 'Kuro Atelier',
              slug: 'kuro-atelier',
              logoUrl: '/src/assets/images/product_ceramic_espresso_1797563184575.jpg',
              description: 'High-fired Kyoto stoneware and precision coffee ritual objects.',
              country: 'Japan',
              isFeatured: true,
            },
          ])
          .onConflictDoNothing();
      }

      // Ensure shipping zones exist
      const existingZones = await db.select({ value: count() }).from(shippingZones);
      if (Number(existingZones[0]?.value ?? 0) === 0) {
        await db.insert(shippingZones).values([
          {
            name: 'Bangladesh Local Courier',
            countries: ['Bangladesh'],
            flatRateCents: 300,
            freeThresholdCents: 15000,
            perKgCents: 100,
            estimatedDays: '1–3 Business Days',
            taxRateBps: 0,
            isActive: true,
          },
          {
            name: 'North America & Europe Express',
            countries: ['United States', 'Canada', 'United Kingdom', 'Germany', 'Switzerland', 'France'],
            flatRateCents: 1800,
            freeThresholdCents: 25000,
            perKgCents: 400,
            estimatedDays: '3–5 Business Days',
            taxRateBps: 500,
            isActive: true,
          },
          {
            name: 'Asia-Pacific & Global Priority',
            countries: ['Japan', 'Singapore', 'Australia', 'United Arab Emirates', 'International'],
            flatRateCents: 2200,
            freeThresholdCents: 30000,
            perKgCents: 500,
            estimatedDays: '4–7 Business Days',
            taxRateBps: 300,
            isActive: true,
          },
        ]);
      }

      // Ensure primary warehouse exists
      const existingWarehouses = await db.select({ value: count() }).from(warehouses);
      if (Number(existingWarehouses[0]?.value ?? 0) === 0) {
        await db
          .insert(warehouses)
          .values([
            { name: 'Zurich Global Vault', code: 'ZRH-01', city: 'Zurich', country: 'Switzerland', isPrimary: true },
            { name: 'Dhaka Dispatch Hub', code: 'DAC-01', city: 'Dhaka', country: 'Bangladesh', isPrimary: false },
          ])
          .onConflictDoNothing();
      }

      // Ensure promotional banners exist
      const existingBanners = await db.select({ value: count() }).from(promotionalBanners);
      if (Number(existingBanners[0]?.value ?? 0) === 0) {
        await db.insert(promotionalBanners).values([
          {
            title: 'Architectural Hardware & Everyday Permanence',
            subtitle:
              'Curated electronics, Grade-5 titanium horology, and tactile workspace essentials dispatched globally.',
            ctaLabel: 'Explore Catalog',
            ctaPath: '/shop',
            imageUrl: '/src/assets/images/hero_infinity_flagship_1797563183607.jpg',
            placement: 'hero',
            isActive: true,
          },
          {
            title: 'Studio Desk Collectors Bundle — Save $90',
            subtitle: 'Combine reference acoustic headphones with ceramic pour-over vessels in one curated suite.',
            ctaLabel: 'Shop Studio Bundle',
            ctaPath: '/product/infinity-studio-desk-bundle',
            imageUrl: '/src/assets/images/product_audio_headphones_1797563183531.jpg',
            placement: 'deal',
            isActive: true,
          },
        ]);
      }

      // Ensure editorial journal posts exist
      const existingBlogs = await db.select({ value: count() }).from(blogPosts);
      if (Number(existingBlogs[0]?.value ?? 0) === 0) {
        await db
          .insert(blogPosts)
          .values([
            {
              title: 'Why Grade-5 Titanium Outperforms Stainless Steel in Daily Horology',
              slug: 'grade-5-titanium-in-horology',
              category: 'Materials',
              excerpt:
                'Examining strength-to-weight ratios, micro-brushed finishes, and thermal comfort on the wrist.',
              content:
                'Titanium Grade-5 (Ti-6Al-4V) balances aerospace tensile strength with 43% lower mass than 316L steel. For chronographs worn twelve hours a day, reduced inertia eliminates wrist fatigue while preserving sharp chamfers across bezels and lugs.',
              coverImage: '/src/assets/images/product_chronograph_watch_1797563185214.jpg',
              authorName: 'Hendrik Vance, Lead Industrial Designer',
              isPublished: true,
            },
            {
              title: 'Designing Zero-Glare Studio Lighting for High-Contrast Displays',
              slug: 'zero-glare-studio-lighting-optics',
              category: 'Workspace',
              excerpt:
                'How asymmetric 97+ CRI optical diffusers protect visual acuity during deep engineering sessions.',
              content:
                'Traditional omni-directional desk lamps wash monitors in stray reflections. Asymmetric linear collimation directs neutral 4000K light across paper and aluminum surfaces without hitting vertical glass panels.',
              coverImage: '/src/assets/images/product_desk_lamp_1797563187036.jpg',
              authorName: 'Dr. Elena Sato, Optics Lab',
              isPublished: true,
            },
            {
              title: 'Full-Grain Vegetable-Tanned Bullhide: Patina Over Five Years of Transit',
              slug: 'vegetable-tanned-leather-patina',
              category: 'Craftsmanship',
              excerpt:
                'A field look at oak-bark tanning, solid gunmetal Excella zippers, and modular cabin durability.',
              content:
                'Unlike split-grain leather sealed under polyurethane paint, open-pore full-grain hides absorb natural oils and burnish along high-touch handles, developing a singular patina unique to every itinerary.',
              coverImage: '/src/assets/images/product_leather_weekender_1797563185442.jpg',
              authorName: 'Marco Bellini, Milan Workshop',
              isPublished: true,
            },
          ])
          .onConflictDoNothing();
      }

      // Ensure sample gift card exists
      const existingGiftCards = await db.select({ value: count() }).from(giftCards);
      if (Number(existingGiftCards[0]?.value ?? 0) === 0) {
        await db
          .insert(giftCards)
          .values([
            {
              code: 'INF-GIFT-50',
              initialAmountCents: 5000,
              balanceCents: 5000,
              purchaserEmail: 'concierge@infinitystore.example',
              recipientEmail: '',
              isActive: true,
            },
          ])
          .onConflictDoNothing();
      }

      // Ensure demo categories and products exist if database is empty
      const existingProducts = await db.select({ value: count() }).from(products);
      const brandRows = await db.select().from(brands);
      const brandMap = new Map(brandRows.map((b) => [b.slug, b.id]));

      if (Number(existingProducts[0]?.value ?? 0) > 0) {
        // Backfill brand links on demo products missing a brandId without overwriting custom data
        const skuBrandPairs: Array<[string, string]> = [
          ['INF-AUD-001', 'aether-acoustics'],
          ['INF-HOR-002', 'meridian-horology'],
          ['INF-LGT-003', 'atelier-light'],
          ['INF-TRV-004', 'monolith-leather'],
          ['INF-LIV-005', 'kuro-atelier'],
          ['INF-BND-006', 'aether-acoustics'],
        ];
        for (const [sku, bSlug] of skuBrandPairs) {
          const bId = brandMap.get(bSlug);
          if (bId) {
            await db
              .update(products)
              .set({ brandId: bId })
              .where(eq(products.sku, sku));
          }
        }
        return;
      }

      const insertedCategories = await db
        .insert(categories)
        .values([
          {
            name: 'Acoustic Audio',
            slug: 'acoustic-audio',
            description: 'Reference-grade wireless headphones and studio monitors crafted from anodized aluminum.',
            imageUrl: '/src/assets/images/product_audio_headphones_1797563183531.jpg',
          },
          {
            name: 'Horology',
            slug: 'horology',
            description: 'Grade-5 brushed titanium chronographs and sapphire crystal timepieces.',
            imageUrl: '/src/assets/images/product_chronograph_watch_1797563185214.jpg',
          },
          {
            name: 'Architectural Lighting',
            slug: 'architectural-lighting',
            description: 'Precision-balanced desk luminaires with high-CRI neutral daylight optics.',
            imageUrl: '/src/assets/images/product_desk_lamp_1797563187036.jpg',
          },
          {
            name: 'Carry & Travel',
            slug: 'carry-travel',
            description: 'Full-grain European leather weekenders and modular transit organizers.',
            imageUrl: '/src/assets/images/product_leather_weekender_1797563185442.jpg',
          },
          {
            name: 'Living & Ritual',
            slug: 'living-ritual',
            description: 'Architectural stoneware vessels and precision pour-over coffee instruments.',
            imageUrl: '/src/assets/images/product_ceramic_espresso_1797563184575.jpg',
          },
        ])
        .onConflictDoNothing()
        .returning();

      const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

      await db
        .insert(products)
        .values([
          {
            categoryId: catMap.get('acoustic-audio') ?? null,
            brandId: brandMap.get('aether-acoustics') ?? null,
            name: 'Aether Reference ANC Headphones',
            slug: 'aether-reference-anc-headphones',
            sku: 'INF-AUD-001',
            productType: 'physical',
            status: 'published',
            shortDescription: '40mm beryllium drivers, CNC aluminum yokes, 48-hour battery.',
            description:
              'Engineered for analytical listening and serene transit. The Aether Reference pairs custom 40mm dynamic drivers with adaptive hybrid noise cancellation, memory-foam lambskin ear cushions, and USB-C lossless wired playback.',
            priceCents: 44900,
            compareAtPriceCents: 49900,
            stock: 24,
            moq: 1,
            weightGrams: 420,
            tierPricing: [
              { minQty: 5, unitPriceCents: 41900 },
              { minQty: 15, unitPriceCents: 38900 },
            ],
            attributes: { Material: 'Anodized Aluminum', Connectivity: 'Bluetooth 5.4 + USB-C' },
            images: [
              '/src/assets/images/product_audio_headphones_1797563183531.jpg',
              '/src/assets/images/hero_infinity_flagship_1797563183607.jpg',
            ],
            variants: [
              { name: 'Finish', options: ['Obsidian Matte', 'Brushed Titanium'] },
              { name: 'Edition', options: ['Standard', 'Studio Balanced Cable Kit'] },
            ],
            specs: [
              { label: 'Transducer', value: '40mm Custom Dynamic' },
              { label: 'Battery Life', value: '48 Hours ANC Active' },
              { label: 'Weight', value: '286 g' },
              { label: 'Connectivity', value: 'Bluetooth 5.4 · USB-C Audio' },
            ],
            isFeatured: true,
            isNewArrival: true,
            isBestSeller: true,
            isTrending: true,
            ratingAvg: '4.90',
            reviewCount: 18,
            isDemo: true,
          },
          {
            categoryId: catMap.get('horology') ?? null,
            brandId: brandMap.get('meridian-horology') ?? null,
            name: 'Meridian Grade-5 Titanium Chronograph',
            slug: 'meridian-titanium-chronograph',
            sku: 'INF-HOR-002',
            productType: 'physical',
            status: 'published',
            shortDescription: '40mm Grade-5 titanium case, midnight sunray dial, 100m water resistance.',
            description:
              'Machined from solid Grade-5 titanium and sealed beneath double-domed sapphire crystal with multi-layer anti-reflective coating. Powered by a regulated automatic chronograph caliber with 62-hour power reserve.',
            priceCents: 128000,
            compareAtPriceCents: null,
            stock: 9,
            moq: 1,
            weightGrams: 180,
            attributes: { Material: 'Grade-5 Titanium', WaterResistance: '100m' },
            images: [
              '/src/assets/images/product_chronograph_watch_1797563185214.jpg',
              '/src/assets/images/hero_infinity_flagship_1797563183607.jpg',
            ],
            variants: [
              { name: 'Strap', options: ['Obsidian FKM Rubber', 'Titanium Bracelet'] },
              { name: 'Dial', options: ['Midnight Cobalt', 'Slate Charcoal'] },
            ],
            specs: [
              { label: 'Case Material', value: 'Grade-5 Brushed Titanium' },
              { label: 'Case Diameter', value: '40.0 mm × 11.4 mm' },
              { label: 'Crystal', value: 'Sapphire w/ AR Coating' },
              { label: 'Water Resistance', value: '10 ATM / 100 Meters' },
            ],
            isFeatured: true,
            isNewArrival: false,
            isBestSeller: true,
            isTrending: true,
            ratingAvg: '4.95',
            reviewCount: 14,
            isDemo: true,
          },
          {
            categoryId: catMap.get('architectural-lighting') ?? null,
            brandId: brandMap.get('atelier-light') ?? null,
            name: 'Cantilever 01 Architectural Desk Lamp',
            slug: 'cantilever-01-desk-lamp',
            sku: 'INF-LGT-003',
            productType: 'physical',
            status: 'published',
            shortDescription: '97+ CRI studio optics, stepless brass rotary dimmer, zero-flicker beam.',
            description:
              'Designed for studios, architectural drafting desks, and focused workspaces. Dual counterbalanced friction hinges hold any angle effortlessly while custom linear optics illuminate your surface without screen glare.',
            priceCents: 32000,
            compareAtPriceCents: 36500,
            flashSalePriceCents: 28900,
            flashSaleEndsAt: new Date(Date.now() + 72 * 3600 * 1000),
            stock: 19,
            moq: 1,
            weightGrams: 1650,
            tierPricing: [{ minQty: 4, unitPriceCents: 29500 }],
            attributes: { Material: '6061 Aluminum', CRI: '97+' },
            images: ['/src/assets/images/product_desk_lamp_1797563187036.jpg'],
            variants: [
              { name: 'Finish', options: ['Anodized Black', 'Raw Silver'] },
              { name: 'Plug Region', options: ['Universal USB-C PD', 'US/JP', 'EU/UK'] },
            ],
            specs: [
              { label: 'Color Rendering', value: 'CRI 97+ Full Spectrum' },
              { label: 'Color Temperature', value: '2700K – 5000K Tunable' },
              { label: 'Body', value: 'Extruded 6061 Aluminum' },
              { label: 'Reach', value: '680 mm Articulated Arm' },
            ],
            isFeatured: true,
            isNewArrival: true,
            isBestSeller: false,
            isTrending: false,
            ratingAvg: '4.80',
            reviewCount: 11,
            isDemo: true,
          },
          {
            categoryId: catMap.get('carry-travel') ?? null,
            brandId: brandMap.get('monolith-leather') ?? null,
            name: 'Monolith Full-Grain Weekender',
            slug: 'monolith-full-grain-weekender',
            sku: 'INF-TRV-004',
            productType: 'physical',
            status: 'published',
            shortDescription: '42L cabin-compliant carryall in vegetable-tanned European pebble leather.',
            description:
              'Cut from full-grain European bullhide and reinforced with solid gunmetal YKK Excella zippers. Features a dedicated padded 16-inch laptop vault, structured base studs, and detachable shoulder harness.',
            priceCents: 58000,
            compareAtPriceCents: null,
            stock: 12,
            moq: 1,
            weightGrams: 1900,
            attributes: { Material: 'European Bullhide', Capacity: '42L' },
            images: ['/src/assets/images/product_leather_weekender_1797563185442.jpg'],
            variants: [
              { name: 'Colorway', options: ['Charcoal Black', 'Deep Slate'] },
              { name: 'Capacity', options: ['42L Cabin', '32L Compact'] },
            ],
            specs: [
              { label: 'Exterior', value: 'Full-Grain Pebble Leather' },
              { label: 'Hardware', value: 'PVD Gunmetal Brass' },
              { label: 'Dimensions', value: '52 × 28 × 26 cm' },
              { label: 'Volume', value: '42 Liters' },
            ],
            isFeatured: true,
            isNewArrival: false,
            isBestSeller: true,
            isTrending: false,
            ratingAvg: '4.88',
            reviewCount: 22,
            isDemo: true,
          },
          {
            categoryId: catMap.get('living-ritual') ?? null,
            brandId: brandMap.get('kuro-atelier') ?? null,
            name: 'Kuro Stoneware Pour-Over Set',
            slug: 'kuro-stoneware-pour-over-set',
            sku: 'INF-LIV-005',
            productType: 'physical',
            status: 'published',
            shortDescription: 'Hand-finished stoneware dripper, borosilicate window carafe, and two tumblers.',
            description:
              'Thrown in small batches from mineral-rich clay and paired with a double-walled thermal extraction chamber. Built to preserve delicate floral aromatics and keep espresso or filter coffee at ideal drinking temperature.',
            priceCents: 16500,
            compareAtPriceCents: 19500,
            flashSalePriceCents: 14500,
            flashSaleEndsAt: new Date(Date.now() + 48 * 3600 * 1000),
            stock: 36,
            moq: 1,
            weightGrams: 1100,
            tierPricing: [
              { minQty: 6, unitPriceCents: 14900 },
              { minQty: 20, unitPriceCents: 12900 },
            ],
            attributes: { Material: 'Kyoto Stoneware', Capacity: '600ml' },
            images: ['/src/assets/images/product_ceramic_espresso_1797563184575.jpg'],
            variants: [
              { name: 'Glaze', options: ['Chalk & Basalt', 'Obsidian Matte'] },
              { name: 'Set Size', options: ['Carafe + 2 Tumblers', 'Carafe Only'] },
            ],
            specs: [
              { label: 'Capacity', value: '600 ml Server · 2 × 180 ml Cups' },
              { label: 'Material', value: 'High-Fired Stoneware & Glass' },
              { label: 'Filter Compatibility', value: '02 Conical Paper Filters' },
              { label: 'Care', value: 'Dishwasher Safe (Top Rack)' },
            ],
            isFeatured: true,
            isNewArrival: true,
            isBestSeller: true,
            isTrending: true,
            ratingAvg: '4.85',
            reviewCount: 31,
            isDemo: true,
          },
          {
            categoryId: catMap.get('acoustic-audio') ?? null,
            brandId: brandMap.get('aether-acoustics') ?? null,
            name: 'Infinity Studio Desk Bundle',
            slug: 'infinity-studio-desk-bundle',
            sku: 'INF-BND-006',
            productType: 'bundle',
            status: 'published',
            shortDescription: 'Curated pairing of Aether Headphones and architectural desk centerpiece.',
            description:
              'A cohesive workspace suite combining our flagship acoustic headphones, architectural stone vessel, and brushed titanium desk essentials at a curated collector price.',
            priceCents: 62000,
            compareAtPriceCents: 71000,
            stock: 7,
            moq: 1,
            weightGrams: 1850,
            attributes: { Type: 'Curated Bundle', Warranty: '3 Years' },
            images: [
              '/src/assets/images/hero_infinity_flagship_1797563183607.jpg',
              '/src/assets/images/product_audio_headphones_1797563183531.jpg',
            ],
            variants: [{ name: 'Configuration', options: ['Obsidian Edition', 'Titanium Edition'] }],
            specs: [
              { label: 'Included', value: 'Aether ANC + Ceramic Vessel + Stand' },
              { label: 'Warranty', value: '3-Year International Coverage' },
              { label: 'Packaging', value: 'Recycled Molded Pulp Vault' },
            ],
            isFeatured: false,
            isNewArrival: true,
            isBestSeller: false,
            isTrending: true,
            ratingAvg: '4.92',
            reviewCount: 8,
            isDemo: true,
          },
        ])
        .onConflictDoNothing();

      await db
        .insert(coupons)
        .values([
          {
            code: 'INFINITY10',
            discountType: 'percentage',
            discountValue: 10,
            minOrderCents: 10000,
            maxUses: 500,
            usedCount: 0,
            isActive: true,
          },
          {
            code: 'WELCOME25',
            discountType: 'fixed',
            discountValue: 2500,
            minOrderCents: 20000,
            maxUses: 200,
            usedCount: 0,
            isActive: true,
          },
        ])
        .onConflictDoNothing();
    } catch (error) {
      seedPromise = null;
      console.error('Seed error:', error);
    }
  })();

  return seedPromise;
}

// Unused import prevention
void isNull;
