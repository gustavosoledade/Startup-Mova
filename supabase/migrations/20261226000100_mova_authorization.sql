-- Restore the caller's role for direct writes. Privileged server routines
-- remain able to perform transfers and referential actions.
alter function public.proteger_campos_perfil() security invoker;
alter function public.proteger_campos_organizacao() security invoker;
alter function public.proteger_campos_festa() security invoker;
alter function public.proteger_identidade_confirmado() security invoker;

alter policy "perfis: editar o proprio sem virar admin" on public.perfis
  with check (id = (select auth.uid()) or (select public.eh_admin_mova()));

alter policy "organizacoes: criar logado" on public.organizacoes
  with check (
    (select public.eh_equipe_mova())
    or (criada_por = (select auth.uid()) and plano = 'starter' and not verificada)
  );

create or replace function public.proteger_campos_festa()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon','authenticated') and not public.eh_equipe_mova() then
    if new.origem is distinct from old.origem
       or new.criado_por is distinct from old.criado_por
       or new.status_claim is distinct from old.status_claim
       or new.organizador_id is distinct from old.organizador_id then
      raise exception 'CAMPO_PROTEGIDO' using errcode = '42501';
    end if;
    if new.organizacao_id is distinct from old.organizacao_id
       and (old.organizador_id is distinct from auth.uid()
         or (new.organizacao_id is not null and not public.eh_membro_organizacao(
           new.organizacao_id, array['proprietario','administrador']))) then
      raise exception 'SEM_PERMISSAO_ORGANIZACAO' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Remove broad permissions from application objects. Extension objects and
-- the service role are outside the scope of these revocations.
do $$
declare r record;
begin
  for r in
    select c.oid::regclass as object_name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p')
      and exists (select 1 from pg_policies p
        where p.schemaname = n.nspname and p.tablename = c.relname)
  loop
    execute format('revoke all on table %s from public, anon, authenticated', r.object_name);
  end loop;
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.signature);
  end loop;
end;
$$;

grant select on public.perfis, public.organizacoes, public.festas, public.festa_midias,
  public.lotes, public.follows, public.publicacoes, public.comentarios,
  public.curtidas_publicacao, public.stories, public.curtidas_story,
  public.interesses to anon, authenticated;
grant select on public.perfis_privados, public.organizacao_dados_privados,
  public.organizacao_membros, public.festa_membros, public.cupons, public.confirmados,
  public.ingressos, public.lista_espera_festas, public.salvos, public.publicacoes_salvas,
  public.despesas, public.cota_livro_caixa, public.concierge_claims, public.denuncias,
  public.acoes_moderacao, public.suporte_tickets, public.suporte_mensagens,
  public.lista_espera_usuarios, public.notificacoes, public.audit_log,
  public.analytics_eventos to authenticated;
grant insert on public.suporte_tickets, public.lista_espera_usuarios,
  public.analytics_eventos to anon, authenticated;
grant insert, update on public.organizacoes, public.organizacao_dados_privados to authenticated;
grant update on public.perfis, public.perfis_privados, public.lista_espera_usuarios to authenticated;
grant update (lida), delete on public.notificacoes to authenticated;
grant insert on public.denuncias, public.suporte_mensagens to authenticated;
grant insert, delete on public.salvos, public.publicacoes_salvas, public.interesses,
  public.follows, public.comentarios, public.curtidas_publicacao, public.stories,
  public.curtidas_story to authenticated;
grant insert, update, delete on public.organizacao_membros, public.festas,
  public.festa_midias, public.festa_membros, public.lotes, public.cupons,
  public.confirmados, public.publicacoes, public.despesas to authenticated;

revoke all on sequence public.denuncias_protocolo_seq, public.suporte_protocolo_seq
  from public, anon, authenticated;
grant usage on sequence public.denuncias_protocolo_seq to authenticated;
grant usage on sequence public.suporte_protocolo_seq to anon, authenticated;

grant execute on function public.eh_equipe_mova(), public.pode_gerir_festa(uuid),
  public.eh_membro_organizacao(uuid,text[]), public.festa_visivel(uuid),
  public.contagem_confirmados(uuid), public.contagem_interesses(uuid),
  public.festas_perto(double precision,double precision,double precision) to anon, authenticated;
grant execute on function public.eh_admin_mova(), public.pode_checkin_festa(uuid),
  public.confirmar_presenca(uuid), public.cancelar_presenca(uuid),
  public.entrar_lista_espera(uuid), public.sair_lista_espera(uuid),
  public.oferecer_vaga_lista_espera(uuid,integer), public.checkin_ingresso(text),
  public.checkin_confirmado(uuid), public.gerar_convite_claim(uuid,text),
  public.registrar_envio_claim(uuid), public.claim_festa(text,uuid),
  public.moderar_denuncia(uuid,text,text), public.responder_suporte(uuid,text,text),
  public.confirmados_que_sigo(uuid), public.processar_vagas_expiradas(),
  public.gerar_lembretes_do_dia(), public.detalhes_claim(text) to authenticated;

alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
