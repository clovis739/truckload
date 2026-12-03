import { Prisma, PrismaClient } from '@prisma/client';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

async function main() {
  const connection = process.env.DATABASE_URL_UNPOOLED;
  const url = new URL(connection || '');
  if (!/(\.pooler\.supabase\.com|\.supabase\.co)$/.test(url.hostname)) throw Error('Schema initialization requires the new Supabase connection');
  const db = new PrismaClient({ datasourceUrl:connection });
  try {
    const tables = await db.$queryRaw<{table_name:string}[]>`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`;
    const existing = new Set(tables.map(row=>row.table_name));
    if (Prisma.dmmf.datamodel.models.some(model=>existing.has(model.dbName || model.name))) throw Error('Application tables already exist; refusing a from-empty schema initialization');
  } finally { await db.$disconnect(); }
  const cli = path.resolve('node_modules/prisma/build/index.js');
  const env = { ...process.env,DATABASE_URL:connection,DATABASE_URL_UNPOOLED:connection };
  const generated = spawnSync(process.execPath,[cli,'migrate','diff','--from-empty','--to-schema-datamodel','prisma/schema.prisma','--script'],{encoding:'utf8',env,windowsHide:true,timeout:60000,maxBuffer:4*1024*1024});
  if (generated.status !== 0 || !generated.stdout.includes('CREATE TABLE')) throw Error('Prisma schema generation failed');
  const security = Prisma.dmmf.datamodel.models.map(model=>{
    const name = model.dbName || model.name;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw Error('Invalid model table');
    return `ALTER TABLE public."${name}" ENABLE ROW LEVEL SECURITY;\nREVOKE ALL ON TABLE public."${name}" FROM anon, authenticated;`;
  }).join('\n');
  mkdirSync('tmp',{recursive:true});
  const file = path.resolve('tmp/new-supabase-schema.sql');
  // RLS is enabled in the same transaction that creates the tables, before any application data is added.
  writeFileSync(file,`BEGIN;\nSELECT pg_advisory_xact_lock(80421623);\n${generated.stdout}\n${security}\nCOMMIT;\n`);
  const executed = spawnSync(process.execPath,[cli,'db','execute','--schema','prisma/schema.prisma','--file',file],{encoding:'utf8',env,windowsHide:true,timeout:90000,maxBuffer:1024*1024});
  if (executed.status !== 0) throw Error('Schema application failed. No credentials or raw provider output logged.');
  console.log(`Created ${Prisma.dmmf.datamodel.models.length} application tables with RLS and restricted public API access. No users or products created yet.`);
}
main().catch(error=>{console.error(error?.code || error?.message || 'Schema initialization failed');process.exitCode=1;});
