# Grau 2 do MOVA

Base de trabalho: MOVA-limpo.zip. Alvo conferido pelo MCP: PartyMova (`npypjrrmedjiluduwpbm`).

## 5.2 · Esquema remoto

O projeto tem 33 tabelas públicas e as 33 têm RLS habilitada. O histórico do Supabase não contém migrações. As quatro funções de proteção usadas na primeira migração estão presentes. Não há coluna festas.capa_seed nem as três novas funções de mídia e exclusão. Os buckets capas, festas-media e stories continuam públicos. Nenhuma Edge Function foi listada. Não reaplicar a base no banco existente.

## 5.7 · Advisors antes das migrações

O relatório agrupa as ocorrências por regra. Um aviso indica um item a revisar. Os totais não medem falhas confirmadas.

| Segurança | Nível | Ocorrências |
|---|---|---:|
| [function_search_path_mutable](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) | WARN | 5 |
| [extension_in_public](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public) | WARN | 2 |
| [anon_security_definer_function_executable](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) | WARN | 37 |
| [authenticated_security_definer_function_executable](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) | WARN | 41 |
| [auth_leaked_password_protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) | WARN | 1 |

| Desempenho | Nível | Ocorrências |
|---|---|---:|
| [unindexed_foreign_keys](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys) | INFO | 31 |
| [auth_rls_initplan](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan) | WARN | 46 |
| [no_primary_key](https://supabase.com/docs/guides/database/database-linter?lint=0004_no_primary_key) | INFO | 1 |
| [unused_index](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) | INFO | 6 |
| [multiple_permissive_policies](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies) | WARN | 15 |

Saúde sem alertas. Após homologar, repetir os advisors e comparar os resultados. Revisar os privilégios das funções por papel e a configuração de proteção de senhas no Auth. O pacote não resolve automaticamente todos os alertas.

## 5.3 · Validação isolada

O teste local aplicou as cinco bases e as quatro migrações na ordem do projeto em PGlite. Passaram as verificações de sintaxe, RLS, permissões, mídia e exclusão transacional. O teste de build e PWA passou após restaurar mova-drop.svg, mova-icon-192.png e mova-icon-512.png da versão anterior do MOVA. Reproduzir com Node 24, npm ci e npm test.

Auth, Storage e PostGIS são simulados. A homologação hospedada está pendente. O MCP não listou branches e solicitou confirmação de custo para criar um. Usar um projeto separado ou um branch autorizado, com dados fictícios. Executar o [roteiro de homologação](HOMOLOGACAO.md) incluindo os testes do navegador, URL assinada, JWT e exclusão de conta.

## 5.8 · Produção pendente

Nenhum SQL de alteração foi executado no PartyMova. Publicar apenas após homologação e autorização. Aplicar as quatro [migrações](supabase/migrations) em ordem. Coordenar a mudança das mídias privadas com o frontend, a função de compartilhamento e a Edge Function delete-account. A versão antiga usa links públicos. Conferir o histórico e as permissões após a publicação.

### Verificação adicional de integração local

O teste tests/fluxos.test.mjs executou o código da função de exclusão com dependências simuladas. A primeira tentativa recebeu erro temporário de Storage e preservou a conta. A segunda concluiu a remoção antes da finalização. A função de compartilhamento recebeu uma resposta simulada do Storage e gerou o link de capa com validade solicitada de 120 segundos e resposta sem cache. Os dois casos passaram, assim como o build de PWA. Continuam pendentes os serviços hospedados.
