# MOVA

A página de entrada é `Beta_Mova.html`. Os estilos e os scripts de inicialização, mídia e aplicação ficam em `assets/`. A rota de compartilhamento fica em `functions/`.

## Desenvolvimento e testes

Use Node 24 ou superior.

```powershell
npm install
npm test
$release = node scripts/build.mjs local
python -m http.server 8765 --bind 127.0.0.1 --directory (Join-Path $release public)
```

Abra `http://127.0.0.1:8765/`. A abertura direta e o build local padrão usam a chave pública de mova-config.js e conectam ao PartyMova. Ações autenticadas afetam dados reais. Para desenvolvimento isolado, informe as variáveis de um projeto de testes. Os testes usam um PostgreSQL embutido com simulações para Auth, Storage e PostGIS. O teste de PWA valida o build, a instalação do cache, a limpeza de versões anteriores e a navegação offline.

## Banco

- Em um projeto de testes vazio, aplique primeiro `supabase/baseline/` na ordem numérica e depois `supabase/migrations/` na ordem dos nomes.
- Em banco existente, compare o esquema e o histórico antes de aplicar as migrações incrementais. No PartyMova consultado, as 33 tabelas da base existiam e o histórico de migrações estava vazio. A coluna `festas.capa_seed` ainda estava ausente. Consulte o [guia de publicação de migrações do Supabase](https://supabase.com/docs/guides/deployment/database-migrations).

## Publicação e reversão

Configure `MOVA_SUPABASE_URL` e `MOVA_SUPABASE_PUBLISHABLE_KEY` para o ambiente alvo. `MOVA_GOOGLE_MAPS_KEY` é opcional. O build grava esses valores na configuração pública do navegador. Para a Pages Function, configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no ambiente do Cloudflare correspondente. A Edge Function usa as variáveis do Supabase e aceita a lista de origens em `MOVA_ALLOWED_ORIGINS`.

```powershell
$release = node scripts/build.mjs homologacao
Set-Location $release
wrangler pages deploy public --project-name NOME_DO_PROJETO --branch homologacao
```

O build cria uma pasta por release com os arquivos estáticos em `public/` e a função do Cloudflare em `functions/`. O comando é executado na raiz dessa release. Valide o roteiro em `HOMOLOGACAO.md` antes de gerar o build `producao`. Consulte a [publicação de Pages Functions](https://developers.cloudflare.com/pages/functions/get-started/).

Registre o commit, as migrações e a versão anterior do Cloudflare antes de publicar. Em caso de incidente, volte a uma versão do site compatível com o esquema e a política de mídia atuais. Trate o banco separadamente. Para um ajuste de esquema, prepare uma migração corretiva e valide em homologação. Para perda de dados, siga o procedimento de recuperação do backup do projeto. Consulte a [reversão do Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/rollbacks/).
