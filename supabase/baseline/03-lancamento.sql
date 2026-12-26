-- Pacote 3: claim real, remocao, notificacoes e metricas de lancamento
-- Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.

-- 1) Detalhes do convite de claim para o organizador (sem expor a tabela ao publico).
create or replace function public.detalhes_claim(p_codigo text)
returns table (
  festa_id uuid,
  nome text,
  data_evento timestamptz,
  local_nome text,
  cidade text,
  capa_url text,
  fonte_url text,
  organizador_nome_publico text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim public.concierge_claims%rowtype;
begin
  select * into v_claim
  from public.concierge_claims
  where codigo_hash = encode(digest(upper(trim(p_codigo)), 'sha256'), 'hex');

  if not found or v_claim.status not in ('cadastrada','convite_enviado') then
    raise exception 'CLAIM_INVALIDO' using errcode = 'P0001';
  end if;
  if v_claim.expira_em < now() then
    update public.concierge_claims set status = 'expirada' where id = v_claim.id;
    raise exception 'CLAIM_EXPIRADO' using errcode = 'P0001';
  end if;

  return query
  select f.id, f.nome, f.comeca_em, f.local_nome, f.cidade, f.capa_url, f.fonte_url, f.organizador_nome_publico
  from public.festas f
  where f.id = v_claim.festa_id;
end;
$$;

revoke all on function public.detalhes_claim(text) from public, anon;
grant execute on function public.detalhes_claim(text) to authenticated;

-- 2) Aviso quando alguem passa a te seguir.
create or replace function public.notificar_novo_seguidor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.seguido_id is not null and new.seguido_id <> new.seguidor_id then
    insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
    values (new.seguido_id, 'Social', 'Novo seguidor', 'Alguém começou a seguir você.', 'profile', new.seguido_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notificar_novo_seguidor on public.follows;
create trigger trg_notificar_novo_seguidor
after insert on public.follows
for each row execute function public.notificar_novo_seguidor();

-- 3) Aviso para a equipe MOVA quando um claim e concluido.
create or replace function public.notificar_claim_concluido()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'transferida' and old.status is distinct from 'transferida' then
    insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
    select p.id, 'Sistema', 'Claim concluído', 'Uma festa concierge foi assumida.', 'event', new.festa_id
    from public.perfis p
    where p.papel_interno = 'admin';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notificar_claim_concluido on public.concierge_claims;
create trigger trg_notificar_claim_concluido
after update on public.concierge_claims
for each row execute function public.notificar_claim_concluido();
