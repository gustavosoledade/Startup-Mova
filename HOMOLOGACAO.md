# Correções de segurança da MOVA

## Publicação em homologação

1. Use um projeto de homologação com dados fictícios. Se o projeto estiver vazio, aplique primeiro as bases em `supabase/baseline/` na ordem numérica. Gere o frontend de homologação com as variáveis indicadas no README.
2. Aplique as quatro migrações em `supabase/migrations/` na ordem dos nomes, sobre o esquema existente.
3. Configure `MOVA_ALLOWED_ORIGINS` como segredo da Edge Function se o site usar outro domínio. Use origens exatas, separadas por vírgula e sem barra no fim. Os padrões são `https://partymova.app` e `https://www.partymova.app`. Publique `delete-account` com validação JWT no gateway.
4. Publique o frontend e a Pages Function junto com as alterações de Storage. Versões anteriores do frontend ainda tentam abrir os endereços públicos.
5. Em contas fictícias, teste cadastro, edição de perfil, organização, publicação, check-in e exclusão. Confira as permissões de visitante, usuário e equipe separadamente.
6. Verifique que um visitante consegue visualizar a capa de uma festa publicada e um story ativo, e que o acesso é negado a mídia de festa privada, story expirado e objetos sem referência pública. Confira o compartilhamento da festa em um navegador sem sessão.
7. Teste a exclusão com avatar e stories. Confirme no Supabase que o usuário, o perfil e os objetos pessoais foram removidos, e que festas antigas podem permanecer sem referência ao perfil. Simule uma falha de Storage e repita a solicitação.

## Comportamento

- Capas, galerias e stories mantêm o mesmo caminho no Storage. O frontend solicita URLs assinadas de dois minutos. Avatares e mídia de organizações continuam públicos para divulgação.
- A exclusão remove também objetos enviados pela conta sob sua propriedade. Capas ou galerias antigas que apontem para esses arquivos podem perder a mídia. As festas continuam no banco.
- A etapa final de remoção da conta e limpeza relacional usa uma transação. Remoções de objetos já concluídas no Storage persistem se a etapa final falhar. Nova tentativa processa o restante.
- Use os resultados da homologação para decidir a publicação em produção. Se houve cache de arquivos antes da troca para privado, verifique o acesso às URLs antigas e a política de expiração de cache.
