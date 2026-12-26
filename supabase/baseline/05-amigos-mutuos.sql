-- ============================================================================
-- MOVA · QUEM VAI: APENAS AMIGOS MÚTUOS
-- ----------------------------------------------------------------------------
-- Rode este arquivo no SQL Editor do Supabase se a função antiga
-- confirmados_que_sigo ainda estiver ativa. Ela substitui a função pela
-- versão mútua (follow nos dois sentidos).
-- ============================================================================

create or replace function public.confirmados_que_sigo(p_festa_id uuid)
returns table (usuario_id uuid, nome text, username text, foto_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.username::text, p.foto_url
  from public.confirmados c
  join public.follows f1
    on f1.seguidor_id = auth.uid()
   and f1.seguido_id = c.usuario_id
  join public.follows f2
    on f2.seguidor_id = c.usuario_id
   and f2.seguido_id = auth.uid()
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