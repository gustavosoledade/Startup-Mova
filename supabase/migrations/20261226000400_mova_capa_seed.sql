-- Pacote 6 · capa gerada escolhida no wizard
-- Guarda o índice da arte gerada (scene) para a capa continuar a mesma
-- ao editar o evento e em outros aparelhos. Quando capa_url existe
-- (foto enviada), ela continua tendo prioridade.
-- Rodar em bloco separado no SQL Editor do Supabase.
alter table public.festas
  add column if not exists capa_seed int
  check (capa_seed is null or (capa_seed >= 0 and capa_seed <= 22));
