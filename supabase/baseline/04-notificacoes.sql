-- ============================================================================
-- MOVA · PACOTE DEZ/2026 · NOTIFICAÇÕES, LISTA DE ESPERA E "QUEM VAI"
-- ----------------------------------------------------------------------------
-- Rode este arquivo no SQL Editor do Supabase (projeto PartyMova).
-- Ele NÃO altera tabelas nem colunas: só cria funções/triggers novos.
-- Pode rodar mais de uma vez (create or replace / drop trigger if exists).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) QUEM VAI ENTRE AMIGOS
-- Retorna só as contas que a pessoa logada (auth.uid()) segue e que
-- confirmaram presença na festa. A lista completa de confirmados continua
-- privada. Perfis com perfil_publico = false ficam de fora.
-- ----------------------------------------------------------------------------
create or replace function public.confirmados_que_sigo(p_festa_id uuid)
returns table (usuario_id uuid, nome text, username text, foto_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.username::text, p.foto_url
  from public.confirmados c
  join public.follows f
    on f.seguidor_id = auth.uid()
   and f.seguido_id = c.usuario_id
  join public.perfis p
    on p.id = c.usuario_id
  where c.festa_id = p_festa_id
    and c.rsvp = 'confirmado'
    and c.usuario_id is not null
    and auth.uid() is not null
    and p.perfil_publico = true
    and public.festa_visivel(p_festa_id);
$$;
revoke all on function public.confirmados_que_sigo(uuid) from public, anon;
grant execute on function public.confirmados_que_sigo(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2) FILA DE ESPERA: OFERECER VAGA AUTOMATICAMENTE
-- Regra de reserva: a vaga fica reservada por 12 horas para a primeira
-- pessoa da fila (status 'vaga_oferecida', vaga_expira_em = agora + 12h).
-- Depois desse prazo, a oferta expira e a próxima pessoa é chamada.
-- ----------------------------------------------------------------------------
create or replace function public.processar_fila_espera(p_festa_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_cap int;
  v_festa text;
  v_conf int;
  v_ofertadas int;
  v_linha public.lista_espera_festas%rowtype;
  v_total int := 0;
begin
  -- Expira ofertas vencidas desta festa.
  update public.lista_espera_festas
     set status = 'expirou', vaga_expira_em = null
   where festa_id = p_festa_id
     and status = 'vaga_oferecida'
     and vaga_expira_em is not null
     and vaga_expira_em <= now();

  select capacidade, nome into v_cap, v_festa
    from public.festas
   where id = p_festa_id and status = 'publicado';
  if not found or v_cap is null then
    return 0;
  end if;

  select count(*) into v_conf
    from public.confirmados
   where festa_id = p_festa_id and rsvp = 'confirmado';

  select count(*) into v_ofertadas
    from public.lista_espera_festas
   where festa_id = p_festa_id
     and status = 'vaga_oferecida'
     and (vaga_expira_em is null or vaga_expira_em > now());

  while (v_conf + v_ofertadas) < v_cap loop
    select * into v_linha
      from public.lista_espera_festas
     where festa_id = p_festa_id
       and status = 'aguardando'
     order by criado_em asc
     limit 1
     for update skip locked;
    exit when not found;

    update public.lista_espera_festas
       set status = 'vaga_oferecida',
           vaga_expira_em = now() + interval '12 hours'
     where id = v_linha.id;

    insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
    values (
      v_linha.usuario_id,
      'Lista de espera',
      'Abriu uma vaga!',
      'Abriu uma vaga em ' || coalesce(v_festa, 'uma festa que você salvou') ||
      '. Você tem 12 horas para confirmar sua presença no app.',
      'event',
      p_festa_id
    );

    v_ofertadas := v_ofertadas + 1;
    v_total := v_total + 1;
  end loop;

  return v_total;
end;
$$;
revoke all on function public.processar_fila_espera(uuid) from public, anon, authenticated;

-- Chama a função acima quando alguém cancela presença.
create or replace function public.trg_fila_apos_cancelar()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.rsvp = 'confirmado' and new.rsvp = 'cancelado' then
    perform public.processar_fila_espera(new.festa_id);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_fila_apos_cancelar on public.confirmados;
create trigger trg_fila_apos_cancelar
  after update of rsvp on public.confirmados
  for each row execute function public.trg_fila_apos_cancelar();

-- Chama a função acima quando a capacidade da festa aumenta.
create or replace function public.trg_fila_apos_capacidade()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.capacidade is not null and new.capacidade > coalesce(old.capacidade, 0) then
    perform public.processar_fila_espera(new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_fila_apos_capacidade on public.festas;
create trigger trg_fila_apos_capacidade
  after update of capacidade on public.festas
  for each row execute function public.trg_fila_apos_capacidade();

-- Quando a pessoa confirma presença, sai da fila (aceitou a vaga).
create or replace function public.trg_confirmado_sai_da_fila()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rsvp = 'confirmado' and new.usuario_id is not null then
    update public.lista_espera_festas
       set status = 'aceitou', vaga_expira_em = null
     where festa_id = new.festa_id
       and usuario_id = new.usuario_id
       and status in ('aguardando', 'vaga_oferecida');
  end if;
  return new;
end;
$$;
drop trigger if exists trg_confirmado_sai_da_fila on public.confirmados;
create trigger trg_confirmado_sai_da_fila
  after insert or update of rsvp on public.confirmados
  for each row execute function public.trg_confirmado_sai_da_fila();

-- Processa ofertas vencidas em todas as festas (o app chama ao abrir).
create or replace function public.processar_vagas_expiradas()
returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_total int := 0;
begin
  if auth.uid() is null then
    raise exception 'NAO_AUTENTICADO' using errcode = 'P0001';
  end if;
  for r in
    select distinct festa_id
      from public.lista_espera_festas
     where status = 'vaga_oferecida'
       and vaga_expira_em is not null
       and vaga_expira_em <= now()
  loop
    v_total := v_total + public.processar_fila_espera(r.festa_id);
  end loop;
  return v_total;
end;
$$;
revoke all on function public.processar_vagas_expiradas() from public, anon;
grant execute on function public.processar_vagas_expiradas() to authenticated;

-- ----------------------------------------------------------------------------
-- 3) NOTIFICAÇÕES DE FESTA (data/horário/local mudou, cancelada, organizador assumiu)
-- Avisa só quem salvou ou confirmou presença. O organizador não recebe do
-- próprio evento. A escrita é feita por trigger (security definer), então o
-- cliente nunca cria notificação para outra pessoa.
-- ----------------------------------------------------------------------------
create or replace function public.trg_festa_avisar_mudanca()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_cancelou boolean := (new.status = 'cancelado' and coalesce(old.status, '') <> 'cancelado');
  v_mudou_data boolean :=
    (new.comeca_em is distinct from old.comeca_em) or
    (new.termina_em is distinct from old.termina_em);
  v_mudou_local boolean :=
    (new.local_nome is distinct from old.local_nome) or
    (new.endereco is distinct from old.endereco) or
    (new.cidade is distinct from old.cidade) or
    (new.bairro is distinct from old.bairro) or
    (new.latitude is distinct from old.latitude) or
    (new.longitude is distinct from old.longitude);
  v_assumiu boolean :=
    (new.organizador_id is distinct from old.organizador_id and new.organizador_id is not null) or
    (new.status_claim = 'transferida' and coalesce(old.status_claim, '') <> 'transferida');
  v_org text;
  v_local text;
  v_data text;
  v_user uuid;
begin
  if not (v_cancelou or v_mudou_data or v_mudou_local or v_assumiu) then
    return new;
  end if;

  select nome into v_org from public.perfis where id = new.organizador_id;
  v_org := coalesce(v_org, new.organizador_nome_publico, 'o organizador');
  v_local := coalesce(nullif(trim(new.local_nome), ''), nullif(trim(new.endereco), ''), 'local atualizado');
  if new.endereco is not null and new.endereco <> '' and new.local_nome is not null and new.local_nome <> '' then
    v_local := new.local_nome || ' — ' || new.endereco;
  end if;
  v_data := to_char(new.comeca_em at time zone 'America/Bahia', 'DD/MM/YYYY HH24:MI');

  for v_user in
    select distinct usuario_id from (
      select usuario_id from public.salvos where festa_id = new.id
      union
      select usuario_id from public.confirmados
       where festa_id = new.id and rsvp = 'confirmado' and usuario_id is not null
    ) x
    where usuario_id is not null
      and usuario_id is distinct from new.organizador_id
  loop
    if v_cancelou then
      insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
      values (v_user, 'Eventos', 'Festa cancelada: ' || new.nome,
              'A festa que você salvou ou confirmou foi cancelada.', 'event', new.id);
    else
      if v_mudou_data then
        insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
        values (v_user, 'Eventos', 'Mudou data ou horário: ' || new.nome,
                'Nova data/horário: ' || v_data || '.', 'event', new.id);
      end if;
      if v_mudou_local then
        insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
        values (v_user, 'Eventos', 'Mudou o local: ' || new.nome,
                'Novo local: ' || v_local || '.', 'event', new.id);
      end if;
      if v_assumiu then
        insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
        values (v_user, 'Eventos', 'Organizador assumiu: ' || new.nome,
                'A página da festa agora é administrada por ' || v_org || '.', 'event', new.id);
      end if;
    end if;
  end loop;

  return new;
end;
$$;
drop trigger if exists trg_festa_avisar_mudanca on public.festas;
create trigger trg_festa_avisar_mudanca
  after update on public.festas
  for each row execute function public.trg_festa_avisar_mudanca();

-- ----------------------------------------------------------------------------
-- 4) LEMBRETE NO DIA DA FESTA
-- O app chama esta função ao abrir. Ela cria, para a pessoa logada, um aviso
-- por festa confirmada que acontece hoje (horário de Salvador/Bahia), sem
-- duplicar se já existir um lembrete naquele dia.
-- ----------------------------------------------------------------------------
create or replace function public.gerar_lembretes_do_dia()
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n int := 0;
  r record;
begin
  if v_uid is null then
    raise exception 'NAO_AUTENTICADO' using errcode = 'P0001';
  end if;
  for r in
    select f.id, f.nome
      from public.confirmados c
      join public.festas f on f.id = c.festa_id
     where c.usuario_id = v_uid
       and c.rsvp = 'confirmado'
       and f.status = 'publicado'
       and (f.comeca_em at time zone 'America/Bahia')::date
         = (now() at time zone 'America/Bahia')::date
  loop
    if not exists (
      select 1 from public.notificacoes n
       where n.usuario_id = v_uid
         and n.alvo_rota = 'event'
         and n.alvo_id = r.id
         and n.titulo = 'É hoje: ' || r.nome
         and (n.criado_em at time zone 'America/Bahia')::date
           = (now() at time zone 'America/Bahia')::date
    ) then
      insert into public.notificacoes (usuario_id, categoria, titulo, corpo, alvo_rota, alvo_id)
      values (
        v_uid,
        'Eventos',
        'É hoje: ' || r.nome,
        'Sua presença está confirmada. Confira horário e local antes de sair.',
        'event',
        r.id
      );
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.gerar_lembretes_do_dia() from public, anon;
grant execute on function public.gerar_lembretes_do_dia() to authenticated;

-- FIM DO PACOTE.
