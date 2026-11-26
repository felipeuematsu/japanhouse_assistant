-- Central de Vendas Japan House: tabelas de documentos (id + dados jsonb).
-- Rodar uma vez no SQL Editor do Supabase.

create table if not exists public.membros (
  email text primary key,
  criado_em timestamptz not null default now()
);

create or replace function public.eh_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

do $$
declare t text;
begin
  foreach t in array array['produtos','pedidos','notas_entrada','marcacoes','de_para','importacoes'] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      dados jsonb not null,
      atualizado_em timestamptz not null default now()
    )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists membros_leem on public.%I', t);
    execute format('drop policy if exists membros_gravam on public.%I', t);
    execute format('create policy membros_leem on public.%I for select to authenticated using (public.eh_membro())', t);
    execute format('create policy membros_gravam on public.%I for all to authenticated using (public.eh_membro()) with check (public.eh_membro())', t);
  end loop;
end $$;

create or replace function public.tocar_atualizado_em() returns trigger language plpgsql as $$
begin new.atualizado_em = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['produtos','pedidos','notas_entrada','marcacoes','de_para','importacoes'] loop
    execute format('drop trigger if exists tocar on public.%I', t);
    execute format('create trigger tocar before update on public.%I for each row execute function public.tocar_atualizado_em()', t);
  end loop;
end $$;

alter table public.membros enable row level security;
drop policy if exists membro_ve_a_si on public.membros;
create policy membro_ve_a_si on public.membros for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

-- Quem pode entrar (troque pelo seu e-mail; repita para cada pessoa):
-- insert into public.membros (email) values ('seu-email@exemplo.com');
