-- ============================================================================
-- MOVA · SCHEMA V1 PARA SUPABASE (projeto PartyMova)
-- ============================================================================
-- O QUE É ESTE ARQUIVO, EM PORTUGUÊS SIMPLES:
--   É a "planta da casa" do banco de dados da MOVA. Ele cria as tabelas
--   (as gavetas onde cada tipo de informação mora), as regras de permissão
--   (quem pode ver/criar/editar/apagar cada coisa) e algumas automações.
--
-- COMO USAR:
--   1. Abra o projeto PartyMova no site do Supabase.
--   2. No menu da esquerda, clique em "SQL Editor".
--   3. Clique em "New query", apague o que estiver lá, cole ESTE ARQUIVO
--      INTEIRO e clique em "Run" (ou aperte Ctrl+Enter).
--   4. Se aparecer "Success. No rows returned", deu certo.
--
-- SEGURANÇA:
--   * Este arquivo NÃO contém nenhuma chave/senha. Nunca cole chaves aqui.
--   * A chave "anon" pode ir para o front-end (quem protege é o RLS abaixo).
--   * A chave "service_role" é a chave-mestra: NUNCA no front, NUNCA no
--     GitHub, NUNCA em chat. Ela só vive em servidor/Edge Function.
--   * Pagamento (Mercado Pago) NÃO entra nesta versão. Fica para depois,
--     com tabelas próprias de pedidos/pagamentos e webhook no servidor.
--
-- PODE RODAR DE NOVO?
--   Sim, com cuidado: tabelas/índices usam "if not exists", políticas são
--   recriadas e funções usam "create or replace". Rodar de novo NÃO apaga
--   dados. Mesmo assim, depois que houver usuários reais, mudanças devem
--   ser feitas em arquivos novos de migração, não editando este.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0) EXTENSÕES (ferramentas extras do banco)
-- ----------------------------------------------------------------------------
-- pgcrypto: gerar códigos aleatórios seguros e embaralhar (hash) o código
--           de claim, para o banco nunca guardar o código em texto puro.
-- postgis : busca por proximidade no mapa ("festas perto de mim").
-- unaccent: tirar acentos para gerar o slug (endereço) da festa.
-- citext  : texto que ignora maiúsculas/minúsculas (ex.: @Usuario = @usuario).
create extension if not exists pgcrypto;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists unaccent;
create extension if not exists citext;

-- ============================================================================
-- 1) PERFIS — quem é cada pessoa na MOVA
-- ============================================================================
-- A conta de login mora em auth.users (criada pelo Supabase Auth).
-- Aqui mora o perfil público. Dados sensíveis (nascimento, telefone,
-- preferências) ficam em perfis_privados, porque a regra de permissão do
-- banco protege LINHAS, não colunas: se nascimento estivesse nesta tabela
-- pública, qualquer visitante poderia lê-lo.
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (char_length(trim(nome)) >= 2),
  username citext unique check (username is null or username ~ '^[a-z0-9][a-z0-9._]{2,29}$'),
  -- Conta única: Usuário (pessoa física) ou Empresa (pessoa jurídica).
  -- Administração NÃO é tipo de conta: é papel_interno, dado só pela equipe.
  tipo_conta text not null default 'usuario' check (tipo_conta in ('usuario','empresa')),
  papel_interno text check (papel_interno is null or papel_interno in ('admin','moderacao','suporte')),
  foto_url text,
  cidade text,
  bairro text,
  bio text check (bio is null or char_length(bio) <= 300),
  estilos text[] not null default '{}',
  -- Plano atual (a cobrança/assinatura entra depois; aqui é só o rótulo
  -- que define a cota mensal de festas criadas).
  plano text not null default 'starter' check (plano in ('starter','pro','business','enterprise')),
  perfil_publico boolean not null default true,
  onboarding_concluido boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.perfis_privados (
  id uuid primary key references public.perfis(id) on delete cascade,
  nascimento date check (nascimento is null or nascimento <= current_date),
  telefone text,
  -- Preferências do app (notificações, privacidade, consentimentos etc.)
  preferencias jsonb not null default '{}'::jsonb,
  consentimento_termos_em timestamptz,
  consentimento_marketing boolean not null default false,
  consentimento_analytics boolean not null default false,
  atualizado_em timestamptz not null default now()
);

-- ============================================================================
-- 2) ORGANIZAÇÕES — produtoras, atléticas, casas de evento
-- ============================================================================
-- Parte pública (nome, logo, categoria) separada dos dados privados
-- (CNPJ, e-mail/telefone comerciais, endereço, responsável).
create table if not exists public.organizacoes (
  id uuid primary key default gen_random_uuid(),
  slug citext unique,
  nome text not null check (char_length(trim(nome)) >= 2),
  nome_fantasia text,
  categoria text,
  descricao text,
  logo_url text,
  capa_url text,
  cidade text,
  verificada boolean not null default false,
  plano text not null default 'starter' check (plano in ('starter','pro','business','enterprise')),
  criada_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.organizacao_dados_privados (
  organizacao_id uuid primary key references public.organizacoes(id) on delete cascade,
  cnpj text unique check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  email_comercial text,
  telefone_comercial text,
  endereco text,
  responsavel_nome text,
  atualizado_em timestamptz not null default now()
);

-- Quem faz parte de cada organização e com qual papel.
create table if not exists public.organizacao_membros (
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  papel text not null default 'operacional'
    check (papel in ('proprietario','administrador','financeiro','marketing','operacional','checkin','analista')),
  criado_em timestamptz not null default now(),
  primary key (organizacao_id, usuario_id)
);

-- ============================================================================
-- 3) FESTAS — o coração da MOVA
-- ============================================================================
create table if not exists public.festas (
  id uuid primary key default gen_random_uuid(),
  -- Endereço bonito e único da festa: mova.../festa/baile-da-laje-a1b2c3d4
  slug citext unique,
  nome text not null check (char_length(trim(nome)) >= 3),
  categoria text not null default 'Festas',
  descricao text,
  -- Dono: uma pessoa e/ou uma organização. Festa concierge nasce sem dono
  -- (organizador_id nulo) até a organização assumir pelo claim.
  organizador_id uuid references public.perfis(id) on delete set null,
  organizacao_id uuid references public.organizacoes(id) on delete set null,
  criado_por uuid references public.perfis(id) on delete set null,
  organizador_nome_publico text,
  -- De onde a festa veio: criada pelo usuário/empresa ou cadastrada pela
  -- equipe MOVA a partir de informação pública (concierge).
  origem text not null default 'usuario' check (origem in ('usuario','empresa','concierge')),
  fonte_url text,
  status_claim text not null default 'nao_aplicavel'
    check (status_claim in ('nao_aplicavel','cadastrada','convite_enviado','transferida','removida')),
  -- Situação e quem pode ver.
  status text not null default 'rascunho'
    check (status in ('rascunho','publicado','arquivado','cancelado')),
  visibilidade text not null default 'publico'
    check (visibilidade in ('publico','nao_listado','privado')),
  tipo text not null default 'gratuito' check (tipo in ('gratuito','pago')),
  -- Quando e onde.
  comeca_em timestamptz not null,
  termina_em timestamptz check (termina_em is null or termina_em > comeca_em),
  online boolean not null default false,
  local_nome text,
  endereco text,
  cidade text,
  bairro text,
  google_place_id text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  -- Regras da festa.
  idade_minima int not null default 0 check (idade_minima between 0 and 21),
  capacidade int check (capacidade is null or capacidade between 1 and 100000),
  estilos text[] not null default '{}',
  beneficios text[] not null default '{}',
  -- Estacionamento é escolha do organizador, nunca padrão para todas.
  estacionamento boolean not null default false,
  regras text,
  acessibilidade text,
  contato_publico text,
  politica_cancelamento text,
  -- Capa e enquadramento (arrastar a foto na página da festa).
  capa_url text,
  capa_posicao_x numeric not null default 50 check (capa_posicao_x between 0 and 100),
  capa_posicao_y numeric not null default 50 check (capa_posicao_y between 0 and 100),
  -- Orçamento interno do organizador (não é movimentação financeira).
  orcamento_centavos bigint not null default 0 check (orcamento_centavos >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (origem <> 'concierge' or (fonte_url is not null and fonte_url ~ '^https?://')),
  check (online or local_nome is not null or cidade is not null)
);
create index if not exists festas_publicas_idx
  on public.festas (status, visibilidade, comeca_em);
create index if not exists festas_cidade_idx on public.festas (cidade, comeca_em);
create index if not exists festas_organizador_idx on public.festas (organizador_id, comeca_em desc);
create index if not exists festas_organizacao_idx on public.festas (organizacao_id, comeca_em desc);
create index if not exists festas_concierge_idx on public.festas (origem, status_claim);

-- Fotos/vídeos da galeria da festa (arquivos moram no Storage).
create table if not exists public.festa_midias (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  tipo text not null default 'foto' check (tipo in ('foto','video')),
  url text not null,
  ordem int not null default 0,
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists festa_midias_festa_idx on public.festa_midias (festa_id, ordem);

-- Equipe de uma festa específica (além dos membros da organização).
create table if not exists public.festa_membros (
  festa_id uuid not null references public.festas(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  papel text not null default 'operacional'
    check (papel in ('proprietario','administrador','financeiro','marketing','operacional','checkin','analista')),
  criado_em timestamptz not null default now(),
  primary key (festa_id, usuario_id)
);

-- Lotes de ingresso (Pista 1º lote, VIP etc.). Preço em centavos:
-- R$ 30,00 = 3000. Dinheiro nunca é número com vírgula no banco.
create table if not exists public.lotes (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  nome text not null check (char_length(trim(nome)) >= 2),
  preco_centavos bigint not null default 0 check (preco_centavos >= 0),
  estoque int not null default 0 check (estoque >= 0),
  limite_por_pessoa int not null default 4 check (limite_por_pessoa >= 1),
  vendas_de timestamptz,
  vendas_ate timestamptz check (vendas_ate is null or vendas_de is null or vendas_ate > vendas_de),
  ativo boolean not null default true,
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists lotes_festa_idx on public.lotes (festa_id, ordem);

-- Cupons: a tabela já nasce, mas a validação de verdade só acontece no
-- checkout do servidor (fase de pagamento). Nada de desconto só no front.
create table if not exists public.cupons (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  codigo citext not null,
  desconto_percentual int check (desconto_percentual between 1 and 100),
  desconto_centavos bigint check (desconto_centavos is null or desconto_centavos >= 0),
  limite_usos int check (limite_usos is null or limite_usos > 0),
  usos int not null default 0 check (usos >= 0),
  valido_ate timestamptz,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (festa_id, codigo),
  check (desconto_percentual is not null or desconto_centavos is not null)
);

-- ============================================================================
-- 4) PRESENÇA, INGRESSOS E LISTA DE ESPERA DA FESTA
-- ============================================================================
-- Confirmados: quem disse "eu vou" (RSVP) + convidados lançados pelo
-- organizador. A LISTA é privada: só a própria pessoa e a equipe da festa
-- veem as linhas. O público vê apenas o NÚMERO (função contagem_confirmados).
create table if not exists public.confirmados (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  usuario_id uuid references public.perfis(id) on delete set null,
  nome text not null check (char_length(trim(nome)) >= 2),
  contato text,
  origem text not null default 'mova' check (origem in ('mova','manual','cortesia','importado')),
  rsvp text not null default 'confirmado' check (rsvp in ('confirmado','pendente','cancelado')),
  vip boolean not null default false,
  acompanhantes int not null default 0 check (acompanhantes between 0 and 20),
  checkin_em timestamptz,
  checkin_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- A mesma pessoa não confirma duas vezes na mesma festa.
create unique index if not exists confirmados_festa_usuario_unico
  on public.confirmados (festa_id, usuario_id) where usuario_id is not null;
create index if not exists confirmados_festa_idx on public.confirmados (festa_id, rsvp);
create index if not exists confirmados_usuario_idx on public.confirmados (usuario_id, criado_em desc);

-- Ingressos da carteira, com código do QR. O QR guarda um código aleatório
-- longo (token); quem lê na porta chama a função checkin_ingresso, que
-- confere e marca como usado uma única vez.
create table if not exists public.ingressos (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  lote_id uuid references public.lotes(id) on delete set null,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  confirmado_id uuid references public.confirmados(id) on delete set null,
  codigo_qr text not null unique default encode(gen_random_bytes(24), 'hex'),
  origem text not null default 'rsvp_gratuito' check (origem in ('rsvp_gratuito','compra','cortesia')),
  preco_centavos bigint not null default 0 check (preco_centavos >= 0),
  status text not null default 'valido' check (status in ('valido','utilizado','cancelado','expirado')),
  emitido_em timestamptz not null default now(),
  utilizado_em timestamptz,
  utilizado_por uuid references public.perfis(id) on delete set null
);
-- Um RSVP gratuito válido por pessoa/festa (duplo clique não duplica).
create unique index if not exists ingressos_rsvp_unico
  on public.ingressos (festa_id, usuario_id)
  where origem = 'rsvp_gratuito' and status = 'valido';
create index if not exists ingressos_usuario_idx on public.ingressos (usuario_id, emitido_em desc);
create index if not exists ingressos_festa_idx on public.ingressos (festa_id, status);

-- Fila quando a festa lota.
create table if not exists public.lista_espera_festas (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  status text not null default 'aguardando'
    check (status in ('aguardando','vaga_oferecida','aceitou','recusou','expirou','saiu')),
  vaga_expira_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (festa_id, usuario_id)
);
create index if not exists lista_espera_festas_fila_idx
  on public.lista_espera_festas (festa_id, status, criado_em);

-- ============================================================================
-- 5) SOCIAL — salvos, interesse, seguir, publicações, stories
-- ============================================================================
create table if not exists public.salvos (
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  festa_id uuid not null references public.festas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, festa_id)
);

create table if not exists public.interesses (
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  festa_id uuid not null references public.festas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, festa_id)
);

-- Seguir pessoa OU organização (exatamente um dos dois).
create table if not exists public.follows (
  seguidor_id uuid not null references public.perfis(id) on delete cascade,
  seguido_id uuid references public.perfis(id) on delete cascade,
  organizacao_id uuid references public.organizacoes(id) on delete cascade,
  criado_em timestamptz not null default now(),
  check ((seguido_id is not null) <> (organizacao_id is not null)),
  check (seguido_id is null or seguido_id <> seguidor_id)
);
create unique index if not exists follows_pessoa_unico
  on public.follows (seguidor_id, seguido_id) where seguido_id is not null;
create unique index if not exists follows_org_unico
  on public.follows (seguidor_id, organizacao_id) where organizacao_id is not null;

create table if not exists public.publicacoes (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references public.perfis(id) on delete cascade,
  festa_id uuid references public.festas(id) on delete set null,
  legenda text check (legenda is null or char_length(legenda) <= 2200),
  midia_url text,
  midia_tipo text check (midia_tipo is null or midia_tipo in ('foto','video')),
  visibilidade text not null default 'publico' check (visibilidade in ('publico','privado')),
  status text not null default 'publicado' check (status in ('publicado','removido')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists publicacoes_feed_idx on public.publicacoes (status, visibilidade, criado_em desc);
create index if not exists publicacoes_autor_idx on public.publicacoes (autor_id, criado_em desc);

create table if not exists public.comentarios (
  id uuid primary key default gen_random_uuid(),
  publicacao_id uuid not null references public.publicacoes(id) on delete cascade,
  autor_id uuid not null references public.perfis(id) on delete cascade,
  texto text not null check (char_length(trim(texto)) between 1 and 1000),
  status text not null default 'publicado' check (status in ('publicado','removido')),
  criado_em timestamptz not null default now()
);
create index if not exists comentarios_publicacao_idx on public.comentarios (publicacao_id, criado_em);

create table if not exists public.curtidas_publicacao (
  publicacao_id uuid not null references public.publicacoes(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (publicacao_id, usuario_id)
);

create table if not exists public.publicacoes_salvas (
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  publicacao_id uuid not null references public.publicacoes(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, publicacao_id)
);

-- Stories somem em 24h: o banco impõe a expiração (trigger mais abaixo),
-- não adianta o front pedir prazo maior.
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references public.perfis(id) on delete cascade,
  festa_id uuid references public.festas(id) on delete set null,
  midia_url text not null,
  midia_tipo text not null default 'foto' check (midia_tipo in ('foto','video')),
  legenda text check (legenda is null or char_length(legenda) <= 280),
  status text not null default 'publicado' check (status in ('publicado','removido')),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default (now() + interval '24 hours')
);
create index if not exists stories_ativos_idx on public.stories (expira_em desc) where status = 'publicado';
create index if not exists stories_festa_idx on public.stories (festa_id, criado_em desc);

create table if not exists public.curtidas_story (
  story_id uuid not null references public.stories(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (story_id, usuario_id)
);

-- ============================================================================
-- 6) ORGANIZADOR — despesas e cota mensal (livro-caixa)
-- ============================================================================
create table if not exists public.despesas (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  categoria text not null default 'Outros',
  descricao text,
  valor_centavos bigint not null check (valor_centavos >= 0),
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists despesas_festa_idx on public.despesas (festa_id, criado_em);

-- Livro-caixa da cota: cada festa criada vira uma linha que NUNCA some.
-- Excluir a festa não devolve cota; festa assumida por claim não consome
-- cota (não cria linha); cada ocorrência recorrente consome uma.
create table if not exists public.cota_livro_caixa (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  organizacao_id uuid references public.organizacoes(id) on delete set null,
  festa_id uuid unique references public.festas(id) on delete set null,
  mes date not null default date_trunc('month', now())::date,
  origem text not null default 'criacao' check (origem in ('criacao','recorrencia')),
  criado_em timestamptz not null default now()
);
create index if not exists cota_usuario_mes_idx on public.cota_livro_caixa (usuario_id, mes);

-- ============================================================================
-- 7) CONCIERGE + CLAIM — a MOVA cadastra, a organização assume
-- ============================================================================
-- O código de claim NUNCA fica em texto puro no banco: guardamos só o
-- "resumo embaralhado" (hash). O código legível aparece uma única vez,
-- quando a equipe gera o convite, e vai no link enviado à organização.
create table if not exists public.concierge_claims (
  id uuid primary key default gen_random_uuid(),
  festa_id uuid not null references public.festas(id) on delete cascade,
  codigo_hash text not null unique,
  contato text,
  status text not null default 'cadastrada'
    check (status in ('cadastrada','convite_enviado','transferida','revogada','expirada')),
  expira_em timestamptz not null default (now() + interval '60 days'),
  criado_por uuid references public.perfis(id) on delete set null,
  assumido_por uuid references public.perfis(id) on delete set null,
  organizacao_assumida_id uuid references public.organizacoes(id) on delete set null,
  assumido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists concierge_claims_festa_idx on public.concierge_claims (festa_id, status);

-- ============================================================================
-- 8) MODERAÇÃO, SUPORTE, LISTA DE ESPERA DE USUÁRIOS, NOTIFICAÇÕES
-- ============================================================================
create sequence if not exists public.denuncias_protocolo_seq;
create table if not exists public.denuncias (
  id uuid primary key default gen_random_uuid(),
  protocolo text unique,
  denunciante_id uuid references public.perfis(id) on delete set null,
  alvo_tipo text not null check (alvo_tipo in ('festa','publicacao','comentario','story','perfil','organizacao','outro')),
  alvo_id uuid,
  alvo_descricao text,
  motivo text not null check (char_length(trim(motivo)) >= 3),
  detalhes text,
  status text not null default 'pendente' check (status in ('pendente','em_analise','mantido','removido','arquivado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists denuncias_fila_idx on public.denuncias (status, criado_em);

create table if not exists public.acoes_moderacao (
  id uuid primary key default gen_random_uuid(),
  denuncia_id uuid references public.denuncias(id) on delete set null,
  moderador_id uuid references public.perfis(id) on delete set null,
  acao text not null,
  justificativa text,
  criado_em timestamptz not null default now()
);

create sequence if not exists public.suporte_protocolo_seq;
create table if not exists public.suporte_tickets (
  id uuid primary key default gen_random_uuid(),
  protocolo text unique,
  usuario_id uuid references public.perfis(id) on delete set null,
  nome text,
  contato text,
  categoria text not null default 'Geral',
  assunto text not null check (char_length(trim(assunto)) >= 3),
  mensagem text not null check (char_length(trim(mensagem)) >= 3),
  status text not null default 'aberto' check (status in ('aberto','em_atendimento','resolvido','fechado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists suporte_fila_idx on public.suporte_tickets (status, criado_em);
create index if not exists suporte_usuario_idx on public.suporte_tickets (usuario_id, criado_em desc);

create table if not exists public.suporte_mensagens (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.suporte_tickets(id) on delete cascade,
  autor_id uuid references public.perfis(id) on delete set null,
  da_equipe boolean not null default false,
  texto text not null check (char_length(trim(texto)) >= 1),
  criado_em timestamptz not null default now()
);
create index if not exists suporte_mensagens_ticket_idx on public.suporte_mensagens (ticket_id, criado_em);

-- Lista de espera de quem quer entrar na MOVA (destino do anúncio é o
-- login; a lista fica a um toque). Visitante pode ENTRAR, só a equipe lê.
create table if not exists public.lista_espera_usuarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(trim(nome)) >= 2),
  contato text not null,
  contato_normalizado text generated always as (lower(trim(contato))) stored,
  cidade text,
  consentimento_lgpd boolean not null default false check (consentimento_lgpd),
  status text not null default 'aguardando' check (status in ('aguardando','convidado','entrou','removido')),
  criado_em timestamptz not null default now(),
  unique (contato_normalizado)
);

create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  categoria text not null default 'Sistema',
  titulo text not null,
  corpo text,
  alvo_rota text,
  alvo_id uuid,
  lida boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists notificacoes_usuario_idx on public.notificacoes (usuario_id, lida, criado_em desc);

-- Trilha de auditoria: quem fez o quê, quando e por quê.
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  ator_id uuid references public.perfis(id) on delete set null,
  acao text not null,
  objeto_tipo text,
  objeto_id uuid,
  justificativa text,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists audit_log_objeto_idx on public.audit_log (objeto_tipo, objeto_id, criado_em desc);

-- Métricas de funil, só com consentimento (o front já respeita isso).
create table if not exists public.analytics_eventos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.perfis(id) on delete set null,
  nome text not null,
  propriedades jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists analytics_nome_idx on public.analytics_eventos (nome, criado_em desc);

-- ============================================================================
-- 9) FUNÇÕES AJUDANTES (usadas pelas regras de permissão)
-- ============================================================================
-- "security definer" = a função roda com permissão do dono para conseguir
-- consultar as tabelas de apoio sem cair nas próprias regras (evita loop).
-- O search_path fixo é uma trava de segurança padrão.

create or replace function public.eh_equipe_mova()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel_interno is not null
  );
$$;

create or replace function public.eh_admin_mova()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel_interno = 'admin'
  );
$$;

create or replace function public.eh_membro_organizacao(p_organizacao_id uuid, p_papeis text[] default null)
returns boolean language sql stable security definer set search_path = public as $$
  select p_organizacao_id is not null and exists (
    select 1 from public.organizacao_membros
    where organizacao_id = p_organizacao_id
      and usuario_id = auth.uid()
      and (p_papeis is null or papel = any(p_papeis))
  );
$$;

-- Quem pode gerir uma festa: dono, equipe da festa, equipe da organização
-- (papéis de gestão) ou equipe MOVA.
create or replace function public.pode_gerir_festa(p_festa_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_equipe_mova() or exists (
    select 1 from public.festas f
    where f.id = p_festa_id and (
      f.organizador_id = auth.uid()
      or exists (
        select 1 from public.festa_membros fm
        where fm.festa_id = f.id and fm.usuario_id = auth.uid()
          and fm.papel in ('proprietario','administrador','financeiro','marketing','operacional')
      )
      or exists (
        select 1 from public.organizacao_membros om
        where om.organizacao_id = f.organizacao_id and om.usuario_id = auth.uid()
          and om.papel in ('proprietario','administrador','financeiro','marketing','operacional')
      )
    )
  );
$$;

-- Quem pode fazer check-in na porta (inclui o papel 'checkin').
create or replace function public.pode_checkin_festa(p_festa_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.pode_gerir_festa(p_festa_id) or exists (
    select 1 from public.festas f
    where f.id = p_festa_id and (
      exists (select 1 from public.festa_membros fm
              where fm.festa_id = f.id and fm.usuario_id = auth.uid() and fm.papel = 'checkin')
      or exists (select 1 from public.organizacao_membros om
                 where om.organizacao_id = f.organizacao_id and om.usuario_id = auth.uid() and om.papel = 'checkin')
    )
  );
$$;

-- Festa visível para o visitante: publicada e pública (ou não listada,
-- para quem tem o link). Rascunho/privada/cancelada só para a equipe dela.
create or replace function public.festa_visivel(p_festa_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.festas f
    where f.id = p_festa_id
      and f.status = 'publicado'
      and f.visibilidade in ('publico','nao_listado')
  ) or public.pode_gerir_festa(p_festa_id);
$$;

create or replace function public.limite_plano(p_plano text)
returns int language sql immutable as $$
  select case p_plano
    when 'starter' then 2
    when 'pro' then 8
    when 'business' then 25
    else null  -- enterprise: sem limite
  end;
$$;

-- ============================================================================
-- 10) AUTOMAÇÕES (triggers = "quando acontecer X, faça Y sozinho")
-- ============================================================================

-- Atualiza atualizado_em automaticamente.
create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'perfis','perfis_privados','organizacoes','organizacao_dados_privados',
    'festas','lotes','confirmados','lista_espera_festas','publicacoes',
    'concierge_claims','denuncias','suporte_tickets'
  ] loop
    execute format('drop trigger if exists tocar_atualizado_em on public.%I', t);
    execute format(
      'create trigger tocar_atualizado_em before update on public.%I
       for each row execute function public.tocar_atualizado_em()', t);
  end loop;
end;
$$;

-- Perfil nasce junto com o cadastro (auth.users -> perfis + privados).
-- O front manda nome/username/tipo_conta/nascimento/telefone/cidade no
-- signUp (options.data). Papel interno NUNCA vem do cadastro.
create or replace function public.criar_perfil_no_cadastro()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_nome text := coalesce(nullif(trim(new.raw_user_meta_data->>'nome'), ''),
                          split_part(coalesce(new.email, 'usuario'), '@', 1));
  v_username text := lower(nullif(trim(new.raw_user_meta_data->>'username'), ''));
  v_base text;
  v_tentativa int := 0;
begin
  if v_username is null or v_username !~ '^[a-z0-9][a-z0-9._]{2,29}$' then
    v_base := regexp_replace(lower(unaccent(v_nome)), '[^a-z0-9]+', '.', 'g');
    v_base := trim(both '.' from v_base);
    if char_length(v_base) < 3 then v_base := 'usuario'; end if;
    v_username := left(v_base, 24);
  end if;
  v_base := coalesce(v_base, v_username);
  -- Se o @ já existir, acrescenta sufixo até caber.
  while exists (select 1 from public.perfis where username = v_username::citext) loop
    v_tentativa := v_tentativa + 1;
    v_username := left(v_base, 24) || '.' || v_tentativa::text;
  end loop;

  insert into public.perfis (id, nome, username, tipo_conta, cidade)
  values (
    new.id,
    v_nome,
    v_username::citext,
    case when new.raw_user_meta_data->>'tipo_conta' = 'empresa' then 'empresa' else 'usuario' end,
    nullif(trim(new.raw_user_meta_data->>'cidade'), '')
  )
  on conflict (id) do nothing;

  insert into public.perfis_privados (id, nascimento, telefone, consentimento_termos_em, consentimento_marketing)
  values (
    new.id,
    nullif(new.raw_user_meta_data->>'nascimento', '')::date,
    nullif(trim(new.raw_user_meta_data->>'telefone'), ''),
    case when (new.raw_user_meta_data->>'consentimento_termos')::boolean then now() end,
    coalesce((new.raw_user_meta_data->>'consentimento_marketing')::boolean, false)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists criar_perfil_no_cadastro on auth.users;
create trigger criar_perfil_no_cadastro
  after insert on auth.users
  for each row execute function public.criar_perfil_no_cadastro();

-- Slug único da festa/organização, gerado pelo servidor.
create or replace function public.gerar_slug_unico(p_texto text, p_tabela text)
returns citext language plpgsql security definer set search_path = public as $$
declare
  v_base text;
  v_slug text;
  v_n int := 0;
  v_existe boolean;
begin
  v_base := regexp_replace(lower(unaccent(coalesce(p_texto, 'festa'))), '[^a-z0-9]+', '-', 'g');
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 3 then v_base := 'festa'; end if;
  v_base := left(v_base, 48);
  v_slug := v_base || '-' || left(replace(gen_random_uuid()::text, '-', ''), 8);
  loop
    if p_tabela = 'festas' then
      select exists (select 1 from public.festas where slug = v_slug::citext) into v_existe;
    else
      select exists (select 1 from public.organizacoes where slug = v_slug::citext) into v_existe;
    end if;
    exit when not v_existe;
    v_n := v_n + 1;
    v_slug := v_base || '-' || left(replace(gen_random_uuid()::text, '-', ''), 8);
    if v_n > 20 then raise exception 'Não foi possível gerar slug único'; end if;
  end loop;
  return v_slug::citext;
end;
$$;

create or replace function public.preencher_slug_festa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.slug is null or trim(new.slug::text) = '' then
    new.slug := public.gerar_slug_unico(new.nome, 'festas');
  end if;
  return new;
end;
$$;
drop trigger if exists preencher_slug_festa on public.festas;
create trigger preencher_slug_festa before insert on public.festas
  for each row execute function public.preencher_slug_festa();

create or replace function public.preencher_slug_organizacao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.slug is null or trim(new.slug::text) = '' then
    new.slug := public.gerar_slug_unico(new.nome, 'organizacoes');
  end if;
  return new;
end;
$$;
drop trigger if exists preencher_slug_organizacao on public.organizacoes;
create trigger preencher_slug_organizacao before insert on public.organizacoes
  for each row execute function public.preencher_slug_organizacao();

-- Story expira em 24h, imposto pelo banco.
create or replace function public.forcar_expiracao_story()
returns trigger language plpgsql as $$
begin
  new.criado_em := now();
  new.expira_em := now() + interval '24 hours';
  return new;
end;
$$;
drop trigger if exists forcar_expiracao_story on public.stories;
create trigger forcar_expiracao_story before insert on public.stories
  for each row execute function public.forcar_expiracao_story();

-- Cota mensal: ao criar festa (rascunho incluso), confere o limite do plano
-- e grava no livro-caixa. Concierge não consome; claim é update, não insert,
-- então também não consome. Excluir não apaga a linha do livro-caixa.
create or replace function public.registrar_cota_festa()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plano text;
  v_limite int;
  v_usadas int;
  v_mes date := date_trunc('month', now())::date;
begin
  if new.origem = 'concierge' or new.criado_por is null then
    return new;
  end if;
  select plano into v_plano from public.perfis where id = new.criado_por;
  v_limite := public.limite_plano(coalesce(v_plano, 'starter'));
  if v_limite is not null then
    select count(*) into v_usadas
    from public.cota_livro_caixa
    where usuario_id = new.criado_por and mes = v_mes;
    if v_usadas >= v_limite then
      raise exception 'LIMITE_PLANO: você já criou % de % festas neste mês no plano %',
        v_usadas, v_limite, coalesce(v_plano, 'starter')
        using errcode = 'P0001';
    end if;
  end if;
  insert into public.cota_livro_caixa (usuario_id, organizacao_id, festa_id, mes, origem)
  values (new.criado_por, new.organizacao_id, new.id, v_mes, 'criacao')
  on conflict (festa_id) do nothing;
  return new;
end;
$$;
drop trigger if exists registrar_cota_festa on public.festas;
create trigger registrar_cota_festa after insert on public.festas
  for each row execute function public.registrar_cota_festa();

-- Protocolos legíveis de denúncia (DEN-000001) e suporte (SUP-000001).
create or replace function public.gerar_protocolo_denuncia()
returns trigger language plpgsql as $$
begin
  if new.protocolo is null then
    new.protocolo := 'DEN-' || lpad(nextval('public.denuncias_protocolo_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
drop trigger if exists gerar_protocolo_denuncia on public.denuncias;
create trigger gerar_protocolo_denuncia before insert on public.denuncias
  for each row execute function public.gerar_protocolo_denuncia();

create or replace function public.gerar_protocolo_suporte()
returns trigger language plpgsql as $$
begin
  if new.protocolo is null then
    new.protocolo := 'SUP-' || lpad(nextval('public.suporte_protocolo_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
drop trigger if exists gerar_protocolo_suporte on public.suporte_tickets;
create trigger gerar_protocolo_suporte before insert on public.suporte_tickets
  for each row execute function public.gerar_protocolo_suporte();

-- ============================================================================
-- 11) FUNÇÕES DO APP (RPC = operações que o front chama pelo nome)
-- ============================================================================

-- Quantas pessoas confirmaram (número público; a lista continua privada).
create or replace function public.contagem_confirmados(p_festa_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(1 + acompanhantes), 0)::int
  from public.confirmados
  where festa_id = p_festa_id and rsvp = 'confirmado';
$$;

create or replace function public.contagem_interesses(p_festa_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.interesses where festa_id = p_festa_id;
$$;

-- Festas públicas perto de um ponto (mapa / "perto de mim").
create or replace function public.festas_perto(
  p_latitude double precision,
  p_longitude double precision,
  p_raio_km double precision default 25
)
returns table (
  id uuid, slug citext, nome text, cidade text, bairro text,
  comeca_em timestamptz, latitude double precision, longitude double precision,
  distancia_km double precision
)
language sql stable security definer set search_path = public as $$
  select f.id, f.slug, f.nome, f.cidade, f.bairro, f.comeca_em,
         f.latitude, f.longitude,
         extensions.ST_Distance(
           extensions.ST_SetSRID(extensions.ST_MakePoint(f.longitude, f.latitude), 4326)::extensions.geography,
           extensions.ST_SetSRID(extensions.ST_MakePoint(p_longitude, p_latitude), 4326)::extensions.geography
         ) / 1000.0 as distancia_km
  from public.festas f
  where f.status = 'publicado'
    and f.visibilidade = 'publico'
    and f.comeca_em >= now() - interval '12 hours'
    and f.latitude is not null and f.longitude is not null
    and extensions.ST_DWithin(
          extensions.ST_SetSRID(extensions.ST_MakePoint(f.longitude, f.latitude), 4326)::extensions.geography,
          extensions.ST_SetSRID(extensions.ST_MakePoint(p_longitude, p_latitude), 4326)::extensions.geography,
          greatest(p_raio_km, 0) * 1000
        )
  order by distancia_km, f.comeca_em
  limit 100;
$$;

-- Confirmar presença (RSVP) com trava de idade e lotação, emitindo o
-- ingresso gratuito com QR quando a festa é gratuita. Idempotente:
-- clicar duas vezes devolve o mesmo confirmado/ingresso.
create or replace function public.confirmar_presenca(p_festa_id uuid)
returns table (confirmado_id uuid, ingresso_id uuid, codigo_qr text)
language plpgsql security definer set search_path = public as $$
declare
  v_usuario uuid := auth.uid();
  v_festa public.festas%rowtype;
  v_nascimento date;
  v_idade int;
  v_confirmado uuid;
  v_ingresso public.ingressos%rowtype;
begin
  if v_usuario is null then
    raise exception 'NAO_AUTENTICADO: entre na sua conta para confirmar presença' using errcode = 'P0001';
  end if;

  select * into v_festa from public.festas where id = p_festa_id for update;
  if not found or v_festa.status <> 'publicado' or v_festa.visibilidade = 'privado' then
    raise exception 'FESTA_INDISPONIVEL: esta festa não está aberta para confirmação' using errcode = 'P0001';
  end if;

  -- Idade: só exige nascimento quando a festa tem classificação etária.
  if v_festa.idade_minima > 0 then
    select nascimento into v_nascimento from public.perfis_privados where id = v_usuario;
    if v_nascimento is null then
      raise exception 'NASCIMENTO_NECESSARIO: informe sua data de nascimento para esta festa %s+',
        v_festa.idade_minima using errcode = 'P0001';
    end if;
    v_idade := extract(year from age(current_date, v_nascimento))::int;
    if v_idade < v_festa.idade_minima then
      raise exception 'IDADE_INSUFICIENTE: esta festa é para maiores de % anos', v_festa.idade_minima
        using errcode = 'P0001';
    end if;
  end if;

  -- Já confirmou? Devolve o que já existe (sem duplicar).
  select id into v_confirmado
  from public.confirmados
  where festa_id = p_festa_id and usuario_id = v_usuario and rsvp = 'confirmado';
  if v_confirmado is not null then
    select * into v_ingresso from public.ingressos
    where festa_id = p_festa_id and usuario_id = v_usuario
      and origem = 'rsvp_gratuito' and status = 'valido';
    return query select v_confirmado, v_ingresso.id, v_ingresso.codigo_qr;
    return;
  end if;

  -- Lotação (conta acompanhantes).
  if v_festa.capacidade is not null
     and public.contagem_confirmados(p_festa_id) >= v_festa.capacidade then
    raise exception 'FESTA_LOTADA: a festa lotou; entre na lista de espera' using errcode = 'P0001';
  end if;

  insert into public.confirmados (festa_id, usuario_id, nome, origem, rsvp)
  select p_festa_id, v_usuario, nome, 'mova', 'confirmado'
  from public.perfis where id = v_usuario
  on conflict (festa_id, usuario_id) where usuario_id is not null
  do update set rsvp = 'confirmado', atualizado_em = now()
  returning id into v_confirmado;

  if v_festa.tipo = 'gratuito' then
    insert into public.ingressos (festa_id, usuario_id, confirmado_id, origem, preco_centavos)
    values (p_festa_id, v_usuario, v_confirmado, 'rsvp_gratuito', 0)
    on conflict (festa_id, usuario_id) where origem = 'rsvp_gratuito' and status = 'valido'
    do nothing
    returning * into v_ingresso;
    if v_ingresso.id is null then
      select * into v_ingresso from public.ingressos
      where festa_id = p_festa_id and usuario_id = v_usuario
        and origem = 'rsvp_gratuito' and status = 'valido';
    end if;
  end if;

  return query select v_confirmado, v_ingresso.id, v_ingresso.codigo_qr;
end;
$$;

create or replace function public.cancelar_presenca(p_festa_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_usuario uuid := auth.uid();
begin
  if v_usuario is null then
    raise exception 'NAO_AUTENTICADO' using errcode = 'P0001';
  end if;
  update public.confirmados set rsvp = 'cancelado'
  where festa_id = p_festa_id and usuario_id = v_usuario and rsvp = 'confirmado';
  update public.ingressos set status = 'cancelado'
  where festa_id = p_festa_id and usuario_id = v_usuario
    and origem = 'rsvp_gratuito' and status = 'valido';
  return true;
end;
$$;

-- Lista de espera da festa.
create or replace function public.entrar_lista_espera(p_festa_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADO' using errcode = 'P0001'; end if;
  insert into public.lista_espera_festas (festa_id, usuario_id, status)
  values (p_festa_id, auth.uid(), 'aguardando')
  on conflict (festa_id, usuario_id)
  do update set status = 'aguardando', vaga_expira_em = null
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.sair_lista_espera(p_festa_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADO' using errcode = 'P0001'; end if;
  update public.lista_espera_festas set status = 'saiu', vaga_expira_em = null
  where festa_id = p_festa_id and usuario_id = auth.uid()
    and status in ('aguardando','vaga_oferecida');
  return true;
end;
$$;

-- Equipe da festa oferece a vaga ao próximo da fila (aviso push/e-mail é
-- fase futura, via Edge Function; aqui fica o registro + notificação no app).
create or replace function public.oferecer_vaga_lista_espera(p_festa_id uuid, p_prazo_horas int default 12)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_linha public.lista_espera_festas%rowtype;
begin
  if not public.pode_gerir_festa(p_festa_id) then
    raise exception 'SEM_PERMISSAO' using errcode = 'P0001';
  end if;
  select * into v_linha from public.lista_espera_festas
  where festa_id = p_festa_id and status = 'aguardando'
  order by criado_em limit 1 for update;
  if not found then return null; end if;
  update public.lista_espera_festas
  set status = 'vaga_oferecida', vaga_expira_em = now() + make_interval(hours => greatest(p_prazo_horas, 1))
  where id = v_linha.id;
  insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
  values (v_linha.usuario_id, 'Lista de espera', 'Abriu uma vaga!',
          'Uma vaga abriu na festa que você estava esperando. Confirme antes do prazo.',
          'event', p_festa_id);
  return v_linha.id;
end;
$$;

-- Check-in pelo QR (porta da festa). Segunda leitura do mesmo código falha.
create or replace function public.checkin_ingresso(p_codigo_qr text)
returns table (ingresso_id uuid, festa_id uuid, nome text, status text)
language plpgsql security definer set search_path = public as $$
declare v_ing public.ingressos%rowtype; v_nome text;
begin
  select * into v_ing from public.ingressos where codigo_qr = p_codigo_qr for update;
  if not found then
    raise exception 'INGRESSO_NAO_ENCONTRADO' using errcode = 'P0001';
  end if;
  if not public.pode_checkin_festa(v_ing.festa_id) then
    raise exception 'SEM_PERMISSAO_CHECKIN' using errcode = 'P0001';
  end if;
  if v_ing.status <> 'valido' then
    raise exception 'INGRESSO_JA_UTILIZADO_OU_INVALIDO: status %', v_ing.status using errcode = 'P0001';
  end if;
  update public.ingressos
  set status = 'utilizado', utilizado_em = now(), utilizado_por = auth.uid()
  where id = v_ing.id;
  if v_ing.confirmado_id is not null then
    update public.confirmados set checkin_em = now(), checkin_por = auth.uid()
    where id = v_ing.confirmado_id;
  end if;
  -- Qualificado com alias: a variavel OUT "nome" da returns table conflita com a coluna perfis.nome.
  select p.nome into v_nome from public.perfis p where p.id = v_ing.usuario_id;
  return query select v_ing.id, v_ing.festa_id, v_nome, 'utilizado'::text;
end;
$$;

-- Check-in manual pela lista de convidados (equipe da festa).
create or replace function public.checkin_confirmado(p_confirmado_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_conf public.confirmados%rowtype;
begin
  select * into v_conf from public.confirmados where id = p_confirmado_id for update;
  if not found then raise exception 'CONFIRMADO_NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if not public.pode_checkin_festa(v_conf.festa_id) then
    raise exception 'SEM_PERMISSAO_CHECKIN' using errcode = 'P0001';
  end if;
  if v_conf.checkin_em is not null then
    raise exception 'CHECKIN_JA_FEITO' using errcode = 'P0001';
  end if;
  update public.confirmados set checkin_em = now(), checkin_por = auth.uid()
  where id = p_confirmado_id;
  return true;
end;
$$;

-- Gerar convite de claim (só equipe MOVA). Devolve o código legível UMA vez;
-- no banco fica só o hash. Gerar de novo revoga o convite anterior.
create or replace function public.gerar_convite_claim(p_festa_id uuid, p_contato text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_codigo text;
begin
  if not public.eh_equipe_mova() then
    raise exception 'SEM_PERMISSAO: só a equipe MOVA gera convite de claim' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.festas where id = p_festa_id and origem = 'concierge') then
    raise exception 'FESTA_NAO_CONCIERGE' using errcode = 'P0001';
  end if;
  update public.concierge_claims set status = 'revogada'
  where festa_id = p_festa_id and status in ('cadastrada','convite_enviado');
  v_codigo := 'MOVA-' || upper(encode(gen_random_bytes(8), 'hex'));
  insert into public.concierge_claims (festa_id, codigo_hash, contato, status, criado_por)
  values (p_festa_id, encode(digest(v_codigo, 'sha256'), 'hex'), p_contato, 'cadastrada', auth.uid());
  update public.festas set status_claim = 'cadastrada' where id = p_festa_id;
  insert into public.audit_log (ator_id, acao, objeto_tipo, objeto_id, justificativa)
  values (auth.uid(), 'gerou convite de claim', 'festa', p_festa_id, p_contato);
  return v_codigo;
end;
$$;

create or replace function public.registrar_envio_claim(p_festa_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe_mova() then raise exception 'SEM_PERMISSAO' using errcode = 'P0001'; end if;
  update public.concierge_claims set status = 'convite_enviado'
  where festa_id = p_festa_id and status = 'cadastrada';
  update public.festas set status_claim = 'convite_enviado'
  where id = p_festa_id and status_claim = 'cadastrada';
  insert into public.audit_log (ator_id, acao, objeto_tipo, objeto_id)
  values (auth.uid(), 'enviou convite de claim', 'festa', p_festa_id);
  return true;
end;
$$;

-- Assumir a festa concierge com o código do link. Transfere a administração
-- para a conta logada (e, se informado, para a organização dela), sem
-- consumir cota. Código errado/expirado/usado é recusado.
create or replace function public.claim_festa(p_codigo text, p_organizacao_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_usuario uuid := auth.uid();
  v_claim public.concierge_claims%rowtype;
begin
  if v_usuario is null then
    raise exception 'NAO_AUTENTICADO: crie sua conta ou entre para assumir a festa' using errcode = 'P0001';
  end if;
  if p_organizacao_id is not null
     and not public.eh_membro_organizacao(p_organizacao_id, array['proprietario','administrador']) then
    raise exception 'SEM_PERMISSAO_ORGANIZACAO' using errcode = 'P0001';
  end if;

  select * into v_claim from public.concierge_claims
  where codigo_hash = encode(digest(upper(trim(p_codigo)), 'sha256'), 'hex')
  for update;
  if not found or v_claim.status not in ('cadastrada','convite_enviado') then
    raise exception 'CLAIM_INVALIDO: código inválido ou já utilizado' using errcode = 'P0001';
  end if;
  if v_claim.expira_em < now() then
    update public.concierge_claims set status = 'expirada' where id = v_claim.id;
    raise exception 'CLAIM_EXPIRADO: peça um novo link para a equipe MOVA' using errcode = 'P0001';
  end if;

  update public.festas
  set organizador_id = v_usuario,
      organizacao_id = coalesce(p_organizacao_id, organizacao_id),
      status_claim = 'transferida'
  where id = v_claim.festa_id;

  update public.concierge_claims
  set status = 'transferida', assumido_por = v_usuario,
      organizacao_assumida_id = p_organizacao_id, assumido_em = now()
  where id = v_claim.id;

  insert into public.audit_log (ator_id, acao, objeto_tipo, objeto_id, justificativa)
  values (v_usuario, 'assumiu festa concierge (claim)', 'festa', v_claim.festa_id,
          'Transferência de administração via código de claim');

  return v_claim.festa_id;
end;
$$;

-- Moderação: decidir denúncia registrando quem/quando/por quê.
create or replace function public.moderar_denuncia(
  p_denuncia_id uuid, p_acao text, p_justificativa text default null
)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_den public.denuncias%rowtype;
begin
  if not public.eh_equipe_mova() then raise exception 'SEM_PERMISSAO' using errcode = 'P0001'; end if;
  if p_acao not in ('manter','remover','arquivar') then
    raise exception 'ACAO_INVALIDA' using errcode = 'P0001';
  end if;
  select * into v_den from public.denuncias where id = p_denuncia_id for update;
  if not found then raise exception 'DENUNCIA_NAO_ENCONTRADA' using errcode = 'P0001'; end if;

  if p_acao = 'remover' then
    if v_den.alvo_tipo = 'publicacao' then
      update public.publicacoes set status = 'removido' where id = v_den.alvo_id;
    elsif v_den.alvo_tipo = 'comentario' then
      update public.comentarios set status = 'removido' where id = v_den.alvo_id;
    elsif v_den.alvo_tipo = 'story' then
      update public.stories set status = 'removido' where id = v_den.alvo_id;
    elsif v_den.alvo_tipo = 'festa' then
      update public.festas set status = 'arquivado' where id = v_den.alvo_id;
    end if;
  end if;

  update public.denuncias
  set status = case p_acao when 'remover' then 'removido'
                           when 'manter' then 'mantido'
                           else 'arquivado' end
  where id = p_denuncia_id;

  insert into public.acoes_moderacao (denuncia_id, moderador_id, acao, justificativa)
  values (p_denuncia_id, auth.uid(), p_acao, p_justificativa);
  insert into public.audit_log (ator_id, acao, objeto_tipo, objeto_id, justificativa)
  values (auth.uid(), 'moderou denúncia: ' || p_acao, 'denuncia', p_denuncia_id, p_justificativa);
  return true;
end;
$$;

-- Suporte: equipe responde e muda o status, com mensagem registrada.
create or replace function public.responder_suporte(
  p_ticket_id uuid, p_texto text, p_status text default 'em_atendimento'
)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe_mova() then raise exception 'SEM_PERMISSAO' using errcode = 'P0001'; end if;
  insert into public.suporte_mensagens (ticket_id, autor_id, da_equipe, texto)
  values (p_ticket_id, auth.uid(), true, p_texto);
  update public.suporte_tickets
  set status = case when p_status in ('aberto','em_atendimento','resolvido','fechado')
                    then p_status else status end
  where id = p_ticket_id;
  return true;
end;
$$;

-- ============================================================================
-- 12) REGRAS DE PERMISSÃO (RLS — Row Level Security)
-- ============================================================================
-- RLS é o "cadeado" de cada tabela: mesmo com a chave anon no front,
-- ninguém lê/escreve o que a política não deixar. Sem política = sem acesso.
-- A chave service_role ignora RLS (por isso ela nunca vai para o front).

alter table public.perfis enable row level security;
alter table public.perfis_privados enable row level security;
alter table public.organizacoes enable row level security;
alter table public.organizacao_dados_privados enable row level security;
alter table public.organizacao_membros enable row level security;
alter table public.festas enable row level security;
alter table public.festa_midias enable row level security;
alter table public.festa_membros enable row level security;
alter table public.lotes enable row level security;
alter table public.cupons enable row level security;
alter table public.confirmados enable row level security;
alter table public.ingressos enable row level security;
alter table public.lista_espera_festas enable row level security;
alter table public.salvos enable row level security;
alter table public.interesses enable row level security;
alter table public.follows enable row level security;
alter table public.publicacoes enable row level security;
alter table public.comentarios enable row level security;
alter table public.curtidas_publicacao enable row level security;
alter table public.publicacoes_salvas enable row level security;
alter table public.stories enable row level security;
alter table public.curtidas_story enable row level security;
alter table public.despesas enable row level security;
alter table public.cota_livro_caixa enable row level security;
alter table public.concierge_claims enable row level security;
alter table public.denuncias enable row level security;
alter table public.acoes_moderacao enable row level security;
alter table public.suporte_tickets enable row level security;
alter table public.suporte_mensagens enable row level security;
alter table public.lista_espera_usuarios enable row level security;
alter table public.notificacoes enable row level security;
alter table public.audit_log enable row level security;
alter table public.analytics_eventos enable row level security;

-- Permissões básicas de acesso às tabelas (o RLS acima filtra as linhas).
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- ---- PERFIS ----
drop policy if exists "perfis: ver publicos ou o proprio" on public.perfis;
create policy "perfis: ver publicos ou o proprio" on public.perfis for select
  using (perfil_publico or id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "perfis: editar o proprio sem virar admin" on public.perfis;
create policy "perfis: editar o proprio sem virar admin" on public.perfis for update
  using (id = auth.uid() or public.eh_admin_mova())
  with check (
    public.eh_admin_mova()
    or (id = auth.uid() and papel_interno is null)
  );
-- Insert de perfil é só pelo trigger de cadastro; delete só pela conta (cascade).

drop policy if exists "perfis_privados: so o dono ou equipe" on public.perfis_privados;
create policy "perfis_privados: so o dono ou equipe" on public.perfis_privados for select
  using (id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "perfis_privados: editar o proprio" on public.perfis_privados;
create policy "perfis_privados: editar o proprio" on public.perfis_privados for update
  using (id = auth.uid()) with check (id = auth.uid());

-- ---- ORGANIZAÇÕES ----
drop policy if exists "organizacoes: ver todas" on public.organizacoes;
create policy "organizacoes: ver todas" on public.organizacoes for select using (true);
drop policy if exists "organizacoes: criar logado" on public.organizacoes;
create policy "organizacoes: criar logado" on public.organizacoes for insert
  with check (auth.uid() is not null and criada_por = auth.uid());
drop policy if exists "organizacoes: editar membros gestores" on public.organizacoes;
create policy "organizacoes: editar membros gestores" on public.organizacoes for update
  using (public.eh_membro_organizacao(id, array['proprietario','administrador']) or public.eh_equipe_mova())
  with check (public.eh_membro_organizacao(id, array['proprietario','administrador']) or public.eh_equipe_mova());

drop policy if exists "org_privados: membros ou equipe" on public.organizacao_dados_privados;
create policy "org_privados: membros ou equipe" on public.organizacao_dados_privados for select
  using (public.eh_membro_organizacao(organizacao_id) or public.eh_equipe_mova());
drop policy if exists "org_privados: criar dono" on public.organizacao_dados_privados;
create policy "org_privados: criar dono" on public.organizacao_dados_privados for insert
  with check (
    public.eh_equipe_mova()
    or exists (select 1 from public.organizacoes o
               where o.id = organizacao_id and o.criada_por = auth.uid())
    or public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador'])
  );
drop policy if exists "org_privados: editar gestores" on public.organizacao_dados_privados;
create policy "org_privados: editar gestores" on public.organizacao_dados_privados for update
  using (public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador']) or public.eh_equipe_mova())
  with check (public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador']) or public.eh_equipe_mova());

drop policy if exists "org_membros: ver membros" on public.organizacao_membros;
create policy "org_membros: ver membros" on public.organizacao_membros for select
  using (public.eh_membro_organizacao(organizacao_id) or usuario_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "org_membros: fundador entra como proprietario" on public.organizacao_membros;
create policy "org_membros: fundador entra como proprietario" on public.organizacao_membros for insert
  with check (
    public.eh_equipe_mova()
    or public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador'])
    or (
      usuario_id = auth.uid() and papel = 'proprietario'
      and exists (select 1 from public.organizacoes o
                  where o.id = organizacao_id and o.criada_por = auth.uid())
      and not exists (select 1 from public.organizacao_membros m
                      where m.organizacao_id = organizacao_id)
    )
  );
drop policy if exists "org_membros: gestores editam" on public.organizacao_membros;
create policy "org_membros: gestores editam" on public.organizacao_membros for update
  using (public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador']) or public.eh_equipe_mova())
  with check (public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador']) or public.eh_equipe_mova());
drop policy if exists "org_membros: gestores removem ou sair" on public.organizacao_membros;
create policy "org_membros: gestores removem ou sair" on public.organizacao_membros for delete
  using (usuario_id = auth.uid()
         or public.eh_membro_organizacao(organizacao_id, array['proprietario','administrador'])
         or public.eh_equipe_mova());

-- ---- FESTAS ----
drop policy if exists "festas: ver publicadas ou da equipe" on public.festas;
create policy "festas: ver publicadas ou da equipe" on public.festas for select
  using (
    (status = 'publicado' and visibilidade in ('publico','nao_listado'))
    or public.pode_gerir_festa(id)
  );
drop policy if exists "festas: criar propria ou concierge da equipe" on public.festas;
create policy "festas: criar propria ou concierge da equipe" on public.festas for insert
  with check (
    public.eh_equipe_mova()
    or (
      auth.uid() is not null
      and criado_por = auth.uid()
      and organizador_id = auth.uid()
      and origem in ('usuario','empresa')
      and status_claim = 'nao_aplicavel'
      and (organizacao_id is null
           or public.eh_membro_organizacao(organizacao_id,
                array['proprietario','administrador','marketing','operacional']))
    )
  );
drop policy if exists "festas: editar quem gere" on public.festas;
create policy "festas: editar quem gere" on public.festas for update
  using (public.pode_gerir_festa(id))
  with check (public.pode_gerir_festa(id));
drop policy if exists "festas: apagar quem gere" on public.festas;
create policy "festas: apagar quem gere" on public.festas for delete
  using (public.pode_gerir_festa(id));

drop policy if exists "festa_midias: ver de festa visivel" on public.festa_midias;
create policy "festa_midias: ver de festa visivel" on public.festa_midias for select
  using (public.festa_visivel(festa_id));
drop policy if exists "festa_midias: gerir quem gere a festa" on public.festa_midias;
create policy "festa_midias: gerir quem gere a festa" on public.festa_midias for all
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));

drop policy if exists "festa_membros: ver equipe" on public.festa_membros;
create policy "festa_membros: ver equipe" on public.festa_membros for select
  using (public.pode_gerir_festa(festa_id) or usuario_id = auth.uid());
drop policy if exists "festa_membros: gerir quem gere" on public.festa_membros;
create policy "festa_membros: gerir quem gere" on public.festa_membros for all
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));

drop policy if exists "lotes: ver de festa visivel" on public.lotes;
create policy "lotes: ver de festa visivel" on public.lotes for select
  using (public.festa_visivel(festa_id));
drop policy if exists "lotes: gerir quem gere a festa" on public.lotes;
create policy "lotes: gerir quem gere a festa" on public.lotes for all
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));

-- Cupom é segredo comercial: só a equipe da festa lê (validação no checkout).
drop policy if exists "cupons: so equipe da festa" on public.cupons;
create policy "cupons: so equipe da festa" on public.cupons for all
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));

-- ---- CONFIRMADOS / INGRESSOS / LISTA DE ESPERA DA FESTA ----
-- Lista de confirmados NUNCA é pública.
drop policy if exists "confirmados: dono ou equipe da festa" on public.confirmados;
create policy "confirmados: dono ou equipe da festa" on public.confirmados for select
  using (usuario_id = auth.uid() or public.pode_checkin_festa(festa_id));
drop policy if exists "confirmados: equipe adiciona convidado" on public.confirmados;
create policy "confirmados: equipe adiciona convidado" on public.confirmados for insert
  with check (public.pode_gerir_festa(festa_id) and usuario_id is null);
drop policy if exists "confirmados: equipe edita" on public.confirmados;
create policy "confirmados: equipe edita" on public.confirmados for update
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));
drop policy if exists "confirmados: equipe remove" on public.confirmados;
create policy "confirmados: equipe remove" on public.confirmados for delete
  using (public.pode_gerir_festa(festa_id));
-- Confirmar/cancelar a própria presença é pela função confirmar_presenca /
-- cancelar_presenca (elas conferem idade e lotação). Sem insert direto.

drop policy if exists "ingressos: dono ou equipe da festa" on public.ingressos;
create policy "ingressos: dono ou equipe da festa" on public.ingressos for select
  using (usuario_id = auth.uid() or public.pode_checkin_festa(festa_id));
-- Ingresso nasce por função (RSVP) ou, no futuro, pelo webhook de pagamento.
-- Sem insert/update/delete direto pelo front.

drop policy if exists "lista_espera_festa: dono ou equipe" on public.lista_espera_festas;
create policy "lista_espera_festa: dono ou equipe" on public.lista_espera_festas for select
  using (usuario_id = auth.uid() or public.pode_gerir_festa(festa_id));
-- Entrar/sair/ofertar vaga: pelas funções entrar_lista_espera etc.

-- ---- SOCIAL ----
drop policy if exists "salvos: so o dono" on public.salvos;
create policy "salvos: so o dono" on public.salvos for all
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

drop policy if exists "interesses: dono escreve, contagem publica" on public.interesses;
create policy "interesses: dono escreve, contagem publica" on public.interesses for select
  using (usuario_id = auth.uid() or public.pode_gerir_festa(festa_id));
drop policy if exists "interesses: dono gerencia" on public.interesses;
create policy "interesses: dono gerencia" on public.interesses for insert
  with check (usuario_id = auth.uid() and public.festa_visivel(festa_id));
drop policy if exists "interesses: dono remove" on public.interesses;
create policy "interesses: dono remove" on public.interesses for delete
  using (usuario_id = auth.uid());

drop policy if exists "follows: ver publico" on public.follows;
create policy "follows: ver publico" on public.follows for select using (true);
drop policy if exists "follows: seguir por si" on public.follows;
create policy "follows: seguir por si" on public.follows for insert
  with check (seguidor_id = auth.uid());
drop policy if exists "follows: deixar de seguir por si" on public.follows;
create policy "follows: deixar de seguir por si" on public.follows for delete
  using (seguidor_id = auth.uid());

drop policy if exists "publicacoes: ver publicadas" on public.publicacoes;
create policy "publicacoes: ver publicadas" on public.publicacoes for select
  using ((status = 'publicado' and visibilidade = 'publico')
         or autor_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "publicacoes: publicar por si" on public.publicacoes;
create policy "publicacoes: publicar por si" on public.publicacoes for insert
  with check (autor_id = auth.uid() and status = 'publicado');
drop policy if exists "publicacoes: editar as proprias" on public.publicacoes;
create policy "publicacoes: editar as proprias" on public.publicacoes for update
  using (autor_id = auth.uid() or public.eh_equipe_mova())
  with check (autor_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "publicacoes: apagar as proprias" on public.publicacoes;
create policy "publicacoes: apagar as proprias" on public.publicacoes for delete
  using (autor_id = auth.uid() or public.eh_equipe_mova());

drop policy if exists "comentarios: ver publicados" on public.comentarios;
create policy "comentarios: ver publicados" on public.comentarios for select
  using (status = 'publicado' or autor_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "comentarios: comentar por si" on public.comentarios;
create policy "comentarios: comentar por si" on public.comentarios for insert
  with check (autor_id = auth.uid() and status = 'publicado');
drop policy if exists "comentarios: apagar os proprios" on public.comentarios;
create policy "comentarios: apagar os proprios" on public.comentarios for delete
  using (autor_id = auth.uid() or public.eh_equipe_mova());

drop policy if exists "curtidas_publicacao: ver publico" on public.curtidas_publicacao;
create policy "curtidas_publicacao: ver publico" on public.curtidas_publicacao for select using (true);
drop policy if exists "curtidas_publicacao: curtir por si" on public.curtidas_publicacao;
create policy "curtidas_publicacao: curtir por si" on public.curtidas_publicacao for insert
  with check (usuario_id = auth.uid());
drop policy if exists "curtidas_publicacao: descurtir por si" on public.curtidas_publicacao;
create policy "curtidas_publicacao: descurtir por si" on public.curtidas_publicacao for delete
  using (usuario_id = auth.uid());

drop policy if exists "publicacoes_salvas: so o dono" on public.publicacoes_salvas;
create policy "publicacoes_salvas: so o dono" on public.publicacoes_salvas for all
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

drop policy if exists "stories: ver ativos" on public.stories;
create policy "stories: ver ativos" on public.stories for select
  using ((status = 'publicado' and expira_em > now())
         or autor_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "stories: postar por si" on public.stories;
create policy "stories: postar por si" on public.stories for insert
  with check (autor_id = auth.uid() and status = 'publicado');
drop policy if exists "stories: apagar os proprios" on public.stories;
create policy "stories: apagar os proprios" on public.stories for delete
  using (autor_id = auth.uid() or public.eh_equipe_mova());

drop policy if exists "curtidas_story: ver publico" on public.curtidas_story;
create policy "curtidas_story: ver publico" on public.curtidas_story for select using (true);
drop policy if exists "curtidas_story: curtir por si" on public.curtidas_story;
create policy "curtidas_story: curtir por si" on public.curtidas_story for insert
  with check (usuario_id = auth.uid());
drop policy if exists "curtidas_story: descurtir por si" on public.curtidas_story;
create policy "curtidas_story: descurtir por si" on public.curtidas_story for delete
  using (usuario_id = auth.uid());

-- ---- DESPESAS E COTA ----
drop policy if exists "despesas: equipe da festa" on public.despesas;
create policy "despesas: equipe da festa" on public.despesas for all
  using (public.pode_gerir_festa(festa_id))
  with check (public.pode_gerir_festa(festa_id));

drop policy if exists "cota: dono le o proprio livro-caixa" on public.cota_livro_caixa;
create policy "cota: dono le o proprio livro-caixa" on public.cota_livro_caixa for select
  using (usuario_id = auth.uid() or public.eh_equipe_mova());
-- Escrita da cota é só pelo trigger. Sem insert/update/delete pelo front.

-- ---- CLAIM (só equipe MOVA lê; assumir é pela função claim_festa) ----
drop policy if exists "claims: so equipe MOVA" on public.concierge_claims;
create policy "claims: so equipe MOVA" on public.concierge_claims for select
  using (public.eh_equipe_mova());

-- ---- DENÚNCIAS / SUPORTE / LISTA DE ESPERA / NOTIFICAÇÕES / AUDITORIA ----
drop policy if exists "denuncias: denunciante ou equipe" on public.denuncias;
create policy "denuncias: denunciante ou equipe" on public.denuncias for select
  using (denunciante_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "denuncias: denunciar logado" on public.denuncias;
create policy "denuncias: denunciar logado" on public.denuncias for insert
  with check (auth.uid() is not null and denunciante_id = auth.uid() and status = 'pendente');

drop policy if exists "acoes_moderacao: so equipe" on public.acoes_moderacao;
create policy "acoes_moderacao: so equipe" on public.acoes_moderacao for select
  using (public.eh_equipe_mova());

drop policy if exists "suporte: dono ou equipe" on public.suporte_tickets;
create policy "suporte: dono ou equipe" on public.suporte_tickets for select
  using (usuario_id = auth.uid() or public.eh_equipe_mova());
drop policy if exists "suporte: abrir logado ou visitante com contato" on public.suporte_tickets;
create policy "suporte: abrir logado ou visitante com contato" on public.suporte_tickets for insert
  with check (
    status = 'aberto'
    and ((auth.uid() is not null and usuario_id = auth.uid())
         or (auth.uid() is null and usuario_id is null and contato is not null))
  );

drop policy if exists "suporte_mensagens: dono do ticket ou equipe" on public.suporte_mensagens;
create policy "suporte_mensagens: dono do ticket ou equipe" on public.suporte_mensagens for select
  using (
    public.eh_equipe_mova()
    or exists (select 1 from public.suporte_tickets t
               where t.id = ticket_id and t.usuario_id = auth.uid())
  );
drop policy if exists "suporte_mensagens: dono responde" on public.suporte_mensagens;
create policy "suporte_mensagens: dono responde" on public.suporte_mensagens for insert
  with check (
    autor_id = auth.uid() and da_equipe = false
    and exists (select 1 from public.suporte_tickets t
                where t.id = ticket_id and t.usuario_id = auth.uid())
  );

drop policy if exists "lista_espera_usuarios: entrar publico" on public.lista_espera_usuarios;
create policy "lista_espera_usuarios: entrar publico" on public.lista_espera_usuarios for insert
  with check (consentimento_lgpd and status = 'aguardando');
drop policy if exists "lista_espera_usuarios: so equipe le" on public.lista_espera_usuarios;
create policy "lista_espera_usuarios: so equipe le" on public.lista_espera_usuarios for select
  using (public.eh_equipe_mova());
drop policy if exists "lista_espera_usuarios: equipe atualiza" on public.lista_espera_usuarios;
create policy "lista_espera_usuarios: equipe atualiza" on public.lista_espera_usuarios for update
  using (public.eh_equipe_mova()) with check (public.eh_equipe_mova());

drop policy if exists "notificacoes: so o dono" on public.notificacoes;
create policy "notificacoes: so o dono" on public.notificacoes for select
  using (usuario_id = auth.uid());
drop policy if exists "notificacoes: dono marca lida" on public.notificacoes;
create policy "notificacoes: dono marca lida" on public.notificacoes for update
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
drop policy if exists "notificacoes: dono apaga" on public.notificacoes;
create policy "notificacoes: dono apaga" on public.notificacoes for delete
  using (usuario_id = auth.uid());

drop policy if exists "audit_log: so equipe" on public.audit_log;
create policy "audit_log: so equipe" on public.audit_log for select
  using (public.eh_equipe_mova());

drop policy if exists "analytics: registrar com consentimento" on public.analytics_eventos;
create policy "analytics: registrar com consentimento" on public.analytics_eventos for insert
  with check (usuario_id is null or usuario_id = auth.uid());
drop policy if exists "analytics: so equipe le" on public.analytics_eventos;
create policy "analytics: so equipe le" on public.analytics_eventos for select
  using (public.eh_equipe_mova());

-- ============================================================================
-- 13) STORAGE — pastas de arquivos (capas, galeria, stories, avatares, logos)
-- ============================================================================
-- Bucket público = o arquivo abre por link direto (bom para capa de festa).
-- Quem pode ENVIAR/apagar é controlado pelas políticas abaixo.
-- Convenção de caminho:
--   avatares/<id-do-usuario>/<arquivo>
--   stories/<id-do-usuario>/<arquivo>
--   organizacoes/<id-da-organizacao>/<arquivo>
--   capas/<id-da-festa>/<arquivo>
--   festas-media/<id-da-festa>/<arquivo>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('capas', 'capas', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('festas-media', 'festas-media', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  ('stories', 'stories', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  ('avatares', 'avatares', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('organizacoes', 'organizacoes', true, 10485760, array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Leitura pública dos arquivos desses buckets.
drop policy if exists "mova storage: leitura publica" on storage.objects;
create policy "mova storage: leitura publica" on storage.objects for select
  using (bucket_id in ('capas','festas-media','stories','avatares','organizacoes'));

-- Envio: cada um na sua pasta / na pasta da festa que gere / da sua organização.
drop policy if exists "mova storage: enviar na propria pasta" on storage.objects;
create policy "mova storage: enviar na propria pasta" on storage.objects for insert
  with check (
    auth.uid() is not null and (
      (bucket_id in ('avatares','stories')
        and (storage.foldername(name))[1] = auth.uid()::text)
      or (bucket_id in ('capas','festas-media')
        and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and public.pode_gerir_festa(((storage.foldername(name))[1])::uuid))
      or (bucket_id = 'organizacoes'
        and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and public.eh_membro_organizacao(((storage.foldername(name))[1])::uuid,
              array['proprietario','administrador','marketing']))
      or public.eh_equipe_mova()
    )
  );

drop policy if exists "mova storage: apagar da propria pasta" on storage.objects;
create policy "mova storage: apagar da propria pasta" on storage.objects for delete
  using (
    auth.uid() is not null and (
      (bucket_id in ('avatares','stories')
        and (storage.foldername(name))[1] = auth.uid()::text)
      or (bucket_id in ('capas','festas-media')
        and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and public.pode_gerir_festa(((storage.foldername(name))[1])::uuid))
      or (bucket_id = 'organizacoes'
        and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and public.eh_membro_organizacao(((storage.foldername(name))[1])::uuid,
              array['proprietario','administrador','marketing']))
      or public.eh_equipe_mova()
    )
  );

-- ============================================================================
-- 14) CONFERÊNCIA FINAL (rode e veja a lista de tabelas criadas)
-- ============================================================================
-- select table_name from information_schema.tables
-- where table_schema = 'public' order by table_name;
--
-- FIM. Próximos passos estão no guia: guia-supabase-passo-a-passo.md
-- ============================================================================

-- ============================================================================
-- 15) TRAVAS ANTI-ESPERTEZA (campos que só a equipe/servidor mudam)
-- ============================================================================
-- Sem isto, um usuário poderia editar o próprio perfil e virar "enterprise"
-- (cota infinita) ou "admin", ou transferir uma festa trocando o dono na mão.
-- Chamadas internas das funções do app (claim, RSVP) rodam como o dono do
-- banco (current_user diferente de anon/authenticated) e passam.
create or replace function public.proteger_campos_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_user in ('anon','authenticated') and not public.eh_admin_mova() then
    if new.papel_interno is distinct from old.papel_interno
       or new.plano is distinct from old.plano then
      raise exception 'CAMPO_PROTEGIDO: plano e papel interno só mudam pela equipe MOVA'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_campos_perfil on public.perfis;
create trigger proteger_campos_perfil before update on public.perfis
  for each row execute function public.proteger_campos_perfil();

create or replace function public.proteger_campos_organizacao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_user in ('anon','authenticated') and not public.eh_equipe_mova() then
    if new.verificada is distinct from old.verificada
       or new.plano is distinct from old.plano
       or new.criada_por is distinct from old.criada_por then
      raise exception 'CAMPO_PROTEGIDO: verificação e plano da organização só mudam pela equipe MOVA'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_campos_organizacao on public.organizacoes;
create trigger proteger_campos_organizacao before update on public.organizacoes
  for each row execute function public.proteger_campos_organizacao();

create or replace function public.proteger_campos_festa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_user in ('anon','authenticated') and not public.eh_equipe_mova() then
    if new.origem is distinct from old.origem
       or new.criado_por is distinct from old.criado_por
       or new.status_claim is distinct from old.status_claim
       or new.organizador_id is distinct from old.organizador_id then
      raise exception 'CAMPO_PROTEGIDO: dono, origem e claim só mudam pelas funções do app'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_campos_festa on public.festas;
create trigger proteger_campos_festa before update on public.festas
  for each row execute function public.proteger_campos_festa();

create or replace function public.proteger_identidade_confirmado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_user in ('anon','authenticated') and not public.eh_equipe_mova() then
    if new.festa_id is distinct from old.festa_id
       or new.usuario_id is distinct from old.usuario_id then
      raise exception 'CAMPO_PROTEGIDO: não dá para mover confirmado de festa ou de pessoa'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_identidade_confirmado on public.confirmados;
create trigger proteger_identidade_confirmado before update on public.confirmados
  for each row execute function public.proteger_identidade_confirmado();
