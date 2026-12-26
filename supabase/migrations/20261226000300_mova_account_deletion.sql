-- Only the Edge Function can invoke these routines. The verified session
-- supplies the user ID. Files themselves are removed through the Storage API.
create function public.mova_account_files(account_id uuid)
returns table (bucket_id text, name text)
language sql stable security definer set search_path = '' as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.owner_id = account_id::text
     or (o.bucket_id in ('avatares','stories')
         and split_part(o.name, '/', 1) = account_id::text)
  order by o.bucket_id, o.name
  limit 100;
$$;

create function public.mova_finalize_account_deletion(account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare account_email text;
begin
  select u.email into account_email from auth.users u where u.id = account_id for update;
  if not found then return; end if;
  if exists (select 1 from public.mova_account_files(account_id)) then
    raise exception 'ACCOUNT_STORAGE_NOT_EMPTY';
  end if;

  update public.confirmados set nome = 'Conta excluída', contato = null
    where usuario_id = account_id;
  update public.festas set organizador_nome_publico = null, contato_publico = null
    where organizador_id = account_id and organizacao_id is null;
  delete from public.suporte_mensagens where autor_id = account_id;
  delete from public.suporte_tickets where usuario_id = account_id;
  delete from public.analytics_eventos where usuario_id = account_id;
  delete from public.lista_espera_usuarios
    where contato_normalizado = lower(trim(account_email));

  -- Existing foreign keys remove personal profile and interaction rows and
  -- detach attribution from retained events, organizations and audit records.
  delete from auth.users where id = account_id;
end;
$$;

revoke all on function public.mova_account_files(uuid),
  public.mova_finalize_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.mova_account_files(uuid),
  public.mova_finalize_account_deletion(uuid) to service_role;
