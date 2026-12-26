import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('exclusão só finaliza depois da recuperação de uma falha no Storage',async()=>{
  let handle, finalized=0, attempts=0;
  const files=[{bucket_id:'stories',name:'fixture/photo.jpg'}];
  const client={
    auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},
    async rpc(name,args){
      assert.equal(args.account_id,'fixture');
      if(name==='mova_account_files')return {data:files};
      assert.equal(name,'mova_finalize_account_deletion');
      finalized++;
      return {};
    },
    storage:{from:bucket=>({async remove(paths){
      assert.equal(bucket,'stories');
      assert.equal(paths.join(','),'fixture/photo.jpg');
      if(++attempts===1)return {error:{code:'temporary'}};
      files.length=0;
      return {};
    }})}
  };
  const source=stripTypeScriptTypes(read('supabase/functions/delete-account/index.ts').replace(/^import .*$/gm,''));
  runInNewContext(source,{Response,Headers,corsHeaders:{},createClient:()=>client,
    Deno:{serve:fn=>handle=fn,env:{get:k=>k==='MOVA_ALLOWED_ORIGINS'?undefined:'fixture'}}});
  const send=()=>handle(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer fixture'}}));
  const first=await send();
  assert.equal(first.status,503);
  assert.equal(finalized,0);
  assert.equal(files.length,1);
  assert.equal((await send()).status,200);
  assert.equal(finalized,1);
  assert.equal(attempts,2);
});

test('compartilhamento público usa capa assinada e evita cache de links temporários',async()=>{
  const host='https://example.test';
  const source=read('functions/festa/[slug].js').replace('export async function','async function');
  const handler=runInNewContext(source+'\nonRequestGet',{URL,URLSearchParams,Response,fetch:async(url,opts)=>{
    if(url.startsWith(host+'/rest/v1/festas?'))return Response.json([{nome:'Teste',slug:'teste',comeca_em:'2030-01-01T20:00:00Z',capa_url:host+'/storage/v1/object/public/capas/fixture/c.jpg'}]);
    assert.equal(url,host+'/storage/v1/object/sign/capas/fixture/c.jpg');
    assert.equal(JSON.parse(opts.body).expiresIn,120);
    return Response.json({signedURL:'/object/sign/capas/fixture/c.jpg?token=fixture'});
  }});
  const r=await handler({request:new Request(host+'/festa/teste'),params:{slug:'teste'},env:{SUPABASE_URL:host,SUPABASE_PUBLISHABLE_KEY:'fixture'}});
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.ok((await r.text()).includes(host+'/storage/v1/object/sign/capas/fixture/c.jpg?token=fixture'));
});
