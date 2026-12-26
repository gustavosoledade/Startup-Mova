import { readFileSync, readdirSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { SourceTextModule, Script } from 'node:vm';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';

const load = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const html = load('Beta_Mova.html');
for (const [, script] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new Script(script);
for (const name of ['boot', 'media', 'app']) new Script(load('assets/' + name + '.js'));
new SourceTextModule(load('functions/festa/[slug].js'));
new SourceTextModule(stripTypeScriptTypes(load('supabase/functions/delete-account/index.ts')));

const db = new PGlite({ extensions: { citext, pgcrypto, unaccent } });
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create schema storage;
  create schema extensions;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
  create function storage.foldername(text) returns text[] language sql immutable as
    $$select (string_to_array($1,'/'))[1:cardinality(string_to_array($1,'/'))-1]$$;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(bucket_id text, name text, owner_id text);
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage to anon, authenticated, service_role;
  grant select, insert, delete on storage.objects to anon, authenticated;
  create domain extensions.geography as point;
  create function extensions.st_makepoint(float8,float8) returns point language sql as $$select point($1,$2)$$;
  create function extensions.st_setsrid(point,int) returns point language sql as $$select $1$$;
  create function extensions.st_distance(extensions.geography,extensions.geography) returns float8 language sql as $$select 0::float8$$;
  create function extensions.st_dwithin(extensions.geography,extensions.geography,float8) returns boolean language sql as $$select true$$;
`);
for (const name of readdirSync(new URL('../supabase/baseline/', import.meta.url)).filter(name => name.endsWith('.sql')).sort()) {
  await db.exec(load('supabase/baseline/' + name).replace(/create extension if not exists postgis[^;]*;/, ''));
}
for (const name of readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort()) {
  await db.exec(load('supabase/migrations/' + name));
  console.log('Migration passed:', name);
}

const account = '11111111-1111-4111-8111-111111111111';
const event = '22222222-2222-4222-8222-222222222222';
await db.exec(`
  insert into auth.users values ('${account}', 'fixture@example.com', '{"nome":"Conta Teste"}');
  insert into public.festas(id, nome, comeca_em, organizador_id, capa_url, status, visibilidade, online)
  values ('${event}', 'Festa teste', now(), '${account}',
  'https://example.test/storage/v1/object/public/capas/${event}/cover.jpg', 'publicado','privado', true);
  insert into storage.objects values ('capas','${event}/cover.jpg',null), ('stories','${account}/active.jpg','${account}'),
    ('stories','${account}/expired.jpg','${account}');
  insert into public.stories(autor_id,midia_url,expira_em) values
    ('${account}','https://example.test/storage/v1/object/public/stories/${account}/active.jpg',now()+interval '5 minutes'),
    ('${account}','https://example.test/storage/v1/object/public/stories/${account}/expired.jpg',now()-interval '5 minutes');
  update public.stories set expira_em = now()-interval '5 minutes' where midia_url like '%/expired.jpg';
`);
const rows = async (sql) => (await db.query(sql)).rows;
assert.deepEqual(await rows("select p.proname from pg_proc p where p.proname like 'proteger_%' and p.prosecdef"), []);
assert.equal((await rows("select has_function_privilege('anon','public.checkin_ingresso(text)','EXECUTE') allowed"))[0].allowed, false);
assert.equal((await rows("select has_column_privilege('authenticated','public.notificacoes','lida','UPDATE') allowed"))[0].allowed, true);
await db.exec('set role anon');
assert.deepEqual((await rows('select bucket_id from storage.objects')).map(x => x.bucket_id), ['stories']);
await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${account}';`);
assert.equal((await rows("select count(*)::int n from storage.objects where bucket_id='capas'"))[0].n, 1);
assert.equal((await rows("select count(*)::int n from storage.objects where name like '%/expired.jpg'"))[0].n, 0);
await db.exec(`update public.perfis set bio = 'Teste de perfil' where id = '${account}'; reset role;`);
await db.exec(`update public.festas set visibilidade='publico' where id='${event}';
  reset request.jwt.claim.sub; set role anon;`);
assert.equal((await rows("select count(*)::int n from storage.objects where bucket_id='capas'"))[0].n, 1);
await db.exec('reset role');
await db.exec(`delete from storage.objects where owner_id = '${account}'; set role service_role;`);
await db.query('select public.mova_finalize_account_deletion($1::uuid)', [account]);
await db.query('select public.mova_finalize_account_deletion($1::uuid)', [account]);
await db.exec('reset role');
assert.equal((await rows('select count(*)::int n from auth.users'))[0].n, 0);
assert.equal((await rows('select count(*)::int n from public.festas'))[0].n, 1);
await db.close();
console.log('Syntax, RLS, permissions and transactional deletion passed.');

