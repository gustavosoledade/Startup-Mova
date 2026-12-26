update storage.buckets set public = false
where id in ('capas','festas-media','stories');

drop policy if exists "mova storage: leitura publica" on storage.objects;
create policy "mova storage: ler midia autorizada" on storage.objects
for select to anon, authenticated using (
  case
    when bucket_id in ('capas','festas-media') then exists (
      select 1 from public.festas f
      where f.id::text = split_part(objects.name, '/', 1)
        and (public.pode_gerir_festa(f.id) or (
          right(f.capa_url, length(objects.name) + length(objects.bucket_id) + 2)
            = '/' || objects.bucket_id || '/' || objects.name
          or (objects.bucket_id = 'festas-media' and exists (
            select 1 from public.festa_midias m where m.festa_id = f.id
              and right(m.url, length(objects.name) + length(objects.bucket_id) + 2)
                = '/' || objects.bucket_id || '/' || objects.name
          ))
        ))
    )
    when bucket_id = 'stories' then exists (
      select 1 from public.stories s
      where s.autor_id::text = split_part(objects.name, '/', 1)
        and s.status = 'publicado' and s.expira_em > now()
        and (s.festa_id is null or public.festa_visivel(s.festa_id))
        and right(s.midia_url, length(objects.name) + 9) = '/stories/' || objects.name
    )
    when bucket_id = 'avatares' then split_part(name, '/', 1) = (select auth.uid())::text
    when bucket_id = 'organizacoes' then exists (
      select 1 from public.organizacoes o
      where o.id::text = split_part(objects.name, '/', 1)
        and public.eh_membro_organizacao(o.id, null)
    )
    else false
  end
);

alter policy "stories: ver ativos" on public.stories using (
  (status = 'publicado' and expira_em > now()
    and (festa_id is null or public.festa_visivel(festa_id)))
  or autor_id = (select auth.uid()) or (select public.eh_equipe_mova())
);

create function public.mova_can_write_media(bucket text, path text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select (select auth.uid()) is not null and case
    when bucket in ('avatares','stories') then
      split_part(path, '/', 1) = (select auth.uid())::text or (select public.eh_equipe_mova())
    when bucket in ('capas','festas-media') then exists (
      select 1 from public.festas f where f.id::text = split_part(path, '/', 1)
        and public.pode_gerir_festa(f.id)
    )
    when bucket = 'organizacoes' then exists (
      select 1 from public.organizacoes o where o.id::text = split_part(path, '/', 1)
        and (public.eh_membro_organizacao(o.id, array['proprietario','administrador','marketing'])
          or (select public.eh_equipe_mova()))
    )
    else false
  end;
$$;
revoke all on function public.mova_can_write_media(text,text) from public, anon, authenticated;
grant execute on function public.mova_can_write_media(text,text) to authenticated;

alter policy "mova storage: enviar na propria pasta" on storage.objects to authenticated
  with check (public.mova_can_write_media(bucket_id, name));
alter policy "mova storage: apagar da propria pasta" on storage.objects to authenticated
  using (public.mova_can_write_media(bucket_id, name));
