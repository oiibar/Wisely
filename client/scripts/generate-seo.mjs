// Writes robots.txt and sitemap.xml into dist/ after the build. Only public
// pages are listed; app pages require an account and are disallowed.
// SITE_URL must be the public origin, e.g. https://wisely.example.com
import { writeFileSync } from 'node:fs'

const site = (process.env.SITE_URL || 'http://localhost:3200').replace(/\/+$/, '')
const pages = ['/', '/login', '/signup']
const today = new Date().toISOString().slice(0, 10)

const robots = [
  'User-agent: *',
  'Disallow: /dashboard',
  'Disallow: /transactions',
  'Disallow: /budgets',
  'Disallow: /categories',
  'Disallow: /account',
  'Disallow: /api/',
  '',
  `Sitemap: ${site}/sitemap.xml`,
  '',
].join('\n')

const urls = pages.map((p) => `  <url><loc>${site}${p}</loc><lastmod>${today}</lastmod></url>`)
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls,
  '</urlset>',
  '',
].join('\n')

writeFileSync('dist/robots.txt', robots)
writeFileSync('dist/sitemap.xml', sitemap)
console.log(`SEO files written for ${site}`)
