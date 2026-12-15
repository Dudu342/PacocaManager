-- Paçoca Manager: assinaturas Web Push, preferências e prevenção de duplicidade.
-- Execute no SQL Editor do projeto Supabase antes de ativar as notificações.

create table if not exists public.notificacoes_push_assinaturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  chave_publica text not null,
  segredo_auth text not null,
  habilitada boolean not null default true,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);

create table if not exists public.notificacoes_push_config (
  user_id uuid primary key references auth.users(id) on delete cascade,
  habilitado boolean not null default false,
  horario_diario time not null default '09:00',
  fuso_horario text not null default 'America/Sao_Paulo',
  atualizada_em timestamptz not null default now()
);

create table if not exists public.notificacoes_push_enviadas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null default 'resumo_pendencias',
  data_referencia date not null,
  enviada_em timestamptz not null default now(),
  quantidade_pendencias integer not null default 0,
  valor_total numeric(12,2) not null default 0,
  constraint notificacoes_push_enviadas_unica unique(user_id, tipo, data_referencia)
);

create index if not exists idx_push_assinaturas_user_habilitada
  on public.notificacoes_push_assinaturas(user_id, habilitada);
create index if not exists idx_push_config_habilitado
  on public.notificacoes_push_config(habilitado, horario_diario);

alter table public.notificacoes_push_assinaturas enable row level security;
alter table public.notificacoes_push_config enable row level security;
alter table public.notificacoes_push_enviadas enable row level security;

drop policy if exists "push_assinaturas_proprias_select" on public.notificacoes_push_assinaturas;
create policy "push_assinaturas_proprias_select" on public.notificacoes_push_assinaturas
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "push_assinaturas_proprias_insert" on public.notificacoes_push_assinaturas;
create policy "push_assinaturas_proprias_insert" on public.notificacoes_push_assinaturas
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "push_assinaturas_proprias_update" on public.notificacoes_push_assinaturas;
create policy "push_assinaturas_proprias_update" on public.notificacoes_push_assinaturas
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "push_config_propria_select" on public.notificacoes_push_config;
create policy "push_config_propria_select" on public.notificacoes_push_config
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "push_config_propria_insert" on public.notificacoes_push_config;
create policy "push_config_propria_insert" on public.notificacoes_push_config
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "push_config_propria_update" on public.notificacoes_push_config;
create policy "push_config_propria_update" on public.notificacoes_push_config
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "push_enviadas_proprias_select" on public.notificacoes_push_enviadas;
create policy "push_enviadas_proprias_select" on public.notificacoes_push_enviadas
  for select to authenticated using (auth.uid() = user_id);

-- Calcula pendências da mesma forma que a tela de clientes: vendas menos pagamentos
-- e saldos iniciais menos pagamentos dos saldos. O backend chama esta função com service_role.
create or replace function public.listar_resumo_pendencias_push()
returns table (
  user_id uuid,
  quantidade_clientes bigint,
  valor_total numeric
)
language sql
security definer
set search_path = public
as $$
  with pagamentos_venda as (
    select p.venda_id, sum(p.valor_pago) as total_pago
    from public.pagamentos p
    group by p.venda_id
  ), pendencias_venda as (
    select v.user_id, v.cliente_id,
      greatest(coalesce(v.valor_total, 0) - coalesce(pv.total_pago, 0), 0) as restante
    from public.vendas v
    left join pagamentos_venda pv on pv.venda_id = v.id
  ), pagamentos_saldo as (
    select p.saldo_inicial_id, sum(p.valor_pago) as total_pago
    from public.pagamentos_saldos_iniciais p
    group by p.saldo_inicial_id
  ), pendencias_saldo as (
    select s.user_id, s.cliente_id,
      greatest(coalesce(s.valor_inicial, 0) - coalesce(ps.total_pago, 0), 0) as restante
    from public.saldos_iniciais s
    left join pagamentos_saldo ps on ps.saldo_inicial_id = s.id
  ), todas as (
    select user_id, cliente_id, restante from pendencias_venda
    union all
    select user_id, cliente_id, restante from pendencias_saldo
  ), por_cliente as (
    select user_id, cliente_id, sum(restante) as restante
    from todas
    group by user_id, cliente_id
    having sum(restante) > 0.009
  )
  select pc.user_id, count(*)::bigint, round(sum(pc.restante), 2)
  from por_cliente pc
  group by pc.user_id;
$$;

revoke all on function public.listar_resumo_pendencias_push() from public, anon, authenticated;
grant execute on function public.listar_resumo_pendencias_push() to service_role;
grant select, insert, update on public.notificacoes_push_assinaturas to authenticated;
grant select, insert, update on public.notificacoes_push_config to authenticated;
grant select on public.notificacoes_push_enviadas to authenticated;
