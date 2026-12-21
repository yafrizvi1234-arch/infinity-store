import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db, isDatabaseConfigured } from './src/db/index.ts';
import { blogPosts, brands, categories, products } from './src/db/schema.ts';
import { storeRouter } from './src/server/routes/store.ts';
import { accountRouter } from './src/server/routes/account.ts';
import { adminRouter } from './src/server/routes/admin.ts';
import { paymentsRouter } from './src/server/routes/payments.ts';
import { vendorRouter } from './src/server/routes/vendor.ts';
import { getObjectStorageStatus } from './src/server/storage/objectStorage.ts';

const app = express();
const PORT = Number(process.env['PORT']) || 3000;
const isProduction = process.env['NODE_ENV'] === 'production';

app.set('trust proxy', true);
app.use(express.json({ limit: '6mb' }));

// Security response headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve uploaded product & avatar images safely with strict script isolation
const uploadsDir = path.resolve(process.cwd(), 'uploads');
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
  },
  express.static(uploadsDir),
);

// API routes
app.use('/api', storeRouter);
app.use('/api', accountRouter);
app.use('/api', paymentsRouter);
app.use('/api/vendor', vendorRouter);
app.use('/api/admin', adminRouter);

// Health check
app.get('/api/health', (_req, res) => {
  const storage = getObjectStorageStatus();
  res.json({
    ok: true,
    dbConfigured: isDatabaseConfigured(),
    adminAllowlistConfigured: Boolean(process.env['ADMIN_EMAIL']?.trim()),
    storageDriver: storage.provider,
    persistentMedia: storage.persistent,
  });
});

// Dynamic SEO robots.txt & sitemap.xml
app.get('/robots.txt', (req, res) => {
  const baseUrl =
    process.env['APP_URL']?.replace(/\/+$/, '') ||
    `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nSitemap: ${baseUrl}/sitemap.xml\n`,
  );
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    const baseUrl =
      process.env['APP_URL']?.replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    const [prodRows, catRows, brandRows, blogRows] = await Promise.all([
      db.select({ slug: products.slug }).from(products).where(eq(products.status, 'published')),
      db.select({ slug: categories.slug }).from(categories),
      db.select({ slug: brands.slug }).from(brands),
      db.select({ slug: blogPosts.slug }).from(blogPosts).where(eq(blogPosts.isPublished, true)),
    ]);

    const urls = [
      '/',
      '/shop',
      '/compare',
      '/track',
      '/blog',
      '/about',
      '/contact',
      '/faq',
      '/shipping-policy',
      '/return-policy',
      '/privacy',
      '/terms',
      '/vendor/register',
      ...catRows.map((c) => `/category/${c.slug}`),
      ...brandRows.map((b) => `/brand/${b.slug}`),
      ...prodRows.map((p) => `/product/${p.slug}`),
      ...blogRows.map((p) => `/blog/${p.slug}`),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${baseUrl}${u}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  } catch (error) {
    console.error('Sitemap generation failed:', error);
    res.status(500).type('text/plain').send('Sitemap unavailable');
  }
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`INFINITY STORE server running on http://0.0.0.0:${PORT}`);
    if (!isDatabaseConfigured()) {
      console.warn(
        '[CONFIG WARNING] PostgreSQL is not configured (set DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME). Database-backed API routes will return 500 until configured.',
      );
    }
    if (!process.env['ADMIN_EMAIL']?.trim()) {
      console.warn(
        '[CONFIG WARNING] ADMIN_EMAIL allowlist is not set. Verified administrator auto-bootstrap is disabled.',
      );
    }
    const storage = getObjectStorageStatus();
    if (!storage.persistent) {
      console.warn(`[CONFIG WARNING] ${storage.ephemeralWarning}`);
    }
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
