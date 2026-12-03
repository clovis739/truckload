import { Prisma, PrismaClient } from '@prisma/client';
import { readFileSync, existsSync } from 'node:fs';

async function main() {
  const issues: string[] = [];
  const refs: string[] = [];
  for (const key of ['DATABASE_URL','DATABASE_URL_UNPOOLED']) {
    let url: URL; try { url = new URL(process.env[key] || ''); } catch { throw Error(`${key} is missing or is not a valid connection URL`); }
    if (!['postgres:','postgresql:'].includes(url.protocol) || !/(\.pooler\.supabase\.com|\.supabase\.co)$/.test(url.hostname)) throw Error(`${key} must point to the new Supabase project`);
    const ref = url.hostname.endsWith('.pooler.supabase.com') ? decodeURIComponent(url.username).split('.').at(-1) : url.hostname.match(/^db\.([^.]+)\.supabase\.co$/)?.[1];
    if (!ref || !url.password) throw Error(`${key} needs the project database username and password`);
    refs.push(ref);
  }
  if (refs[0] !== refs[1]) throw Error('Database URLs point to different Supabase projects');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((process.env.FRESH_ADMIN_EMAIL || '').trim())) issues.push('FRESH_ADMIN_EMAIL must be a valid email');
  const password = process.env.FRESH_ADMIN_PASSWORD || '';
  if (password.length < 12 || new TextEncoder().encode(password).length > 72) issues.push('FRESH_ADMIN_PASSWORD needs at least 12 characters and at most 72 UTF-8 bytes');
  if (!process.env.AUTH_SECRET) issues.push('AUTH_SECRET is missing');
  if (!existsSync('prisma/fresh-catalog.json')) throw Error('The prepared catalog is missing');
  const catalog = JSON.parse(readFileSync('prisma/fresh-catalog.json','utf8'));
  if (!catalog.products?.length) throw Error('Prepared catalog has no products');
  console.log(JSON.stringify({configurationValid:issues.length===0,sameSupabaseProject:true,catalogProducts:catalog.products.length,adminConfigured:!issues.some(issue=>issue.startsWith('FRESH_ADMIN')),authSecretConfigured:Boolean(process.env.AUTH_SECRET),issues}));
  const db = new PrismaClient({ datasourceUrl:process.env.DATABASE_URL_UNPOOLED });
  try {
    await db.$queryRaw`SELECT 1`;
    const tables = await db.$queryRaw<{table_name:string}[]>`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`;
    const names = new Set(tables.map(row=>row.table_name));
    const populated: string[] = [];
    let existingApplicationTables = 0;
    for (const model of Prisma.dmmf.datamodel.models) {
      const table = model.dbName || model.name;
      if (!names.has(table)) continue;
      existingApplicationTables++;
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw Error('Invalid table identifier');
      const [row] = await db.$queryRawUnsafe<{populated:boolean}[]>(`SELECT EXISTS(SELECT 1 FROM public."${table}" LIMIT 1) AS populated`);
      if (row.populated) populated.push(model.name);
    }
    if (populated.length) throw Error(`This database already has application data (${populated.join(', ')}). Fresh setup will not overwrite it.`);
    console.log(JSON.stringify({migrationConnectionWorks:true,existingApplicationTables,populatedApplicationTables:0,readyForFreshSetup:true}));
  } finally { await db.$disconnect(); }
  if (issues.length) throw Error('Complete the listed environment fields before creating the admin account');
}
main().catch(error=>{console.error(error?.code || error?.message || 'Preflight failed');process.exitCode=1;});
