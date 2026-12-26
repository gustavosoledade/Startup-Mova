-- Pacote 2: versão do aceite de Termos/Privacidade
-- Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.

alter table public.perfis_privados
  add column if not exists consentimento_termos_versao text;

comment on column public.perfis_privados.consentimento_termos_versao is
  'Versão do texto de Termos/Privacidade aceito no cadastro.';
