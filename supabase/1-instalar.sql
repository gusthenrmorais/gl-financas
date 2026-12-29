-- GL Finanças: cria tudo que o app precisa no Supabase. Cole inteiro no SQL Editor e clique em Run (só uma vez).

-- GL Finanças: os dados da casa ficam num documento só (o mesmo Estado do app), dividido entre os membros.
-- Quem não é membro não lê nem grava nada (RLS).

create table public.casa (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Casa',
  dados jsonb not null,
  versao bigint not null default 1,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

create table public.membros (
  casa_id uuid not null references public.casa (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null default '',
  primary key (casa_id, user_id)
);

alter table public.casa enable row level security;
alter table public.membros enable row level security;

create policy "membro lê a casa" on public.casa for select
  using (exists (select 1 from public.membros m where m.casa_id = casa.id and m.user_id = auth.uid()));
create policy "membro grava a casa" on public.casa for update
  using (exists (select 1 from public.membros m where m.casa_id = casa.id and m.user_id = auth.uid()));
create policy "vê os próprios vínculos" on public.membros for select using (user_id = auth.uid());

-- Grava só se ninguém gravou antes (versão igual). Devolve a versão nova, ou null se houve conflito.
create function public.salvar_casa(p_id uuid, p_dados jsonb, p_versao bigint)
returns bigint language plpgsql security invoker set search_path = public as $$
declare v bigint;
begin
  update public.casa
     set dados = p_dados, versao = versao + 1, atualizado_em = now(), atualizado_por = auth.uid()
   where id = p_id and versao = p_versao
  returning versao into v;
  return v;
end $$;

revoke all on function public.salvar_casa(uuid, jsonb, bigint) from anon;
grant execute on function public.salvar_casa(uuid, jsonb, bigint) to authenticated;
revoke all on public.casa, public.membros from anon;
-- o app só lê e atualiza (TRUNCATE nem passa pelo RLS): o resto fica fechado
revoke insert, delete, truncate, references, trigger on public.casa, public.membros from authenticated;
revoke update on public.membros from authenticated;
revoke execute on function public.salvar_casa(uuid, jsonb, bigint) from public;

-- Conexão com o banco (Pluggy / MeuPluggy) e o robô do WhatsApp (Zapbot).
-- O servidor (chave secreta) grava aqui; o app lê e aplica no documento da casa. O servidor nunca grava na tabela casa.

-- Conexões do Pluggy (um item por banco autorizado)
create table public.banco_itens (
  id text primary key,                 -- itemId do Pluggy
  casa_id uuid not null references public.casa (id) on delete cascade,
  nome text not null default '',
  status text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Contas que vieram do banco (conta corrente, cartão). destino = id da conta ou do cartão no app.
create table public.banco_contas (
  id text primary key,                 -- accountId do Pluggy
  casa_id uuid not null references public.casa (id) on delete cascade,
  item_id text not null references public.banco_itens (id) on delete cascade,
  tipo text not null,                  -- BANK | CREDIT
  nome text not null default '',
  numero text not null default '',
  saldo bigint,                        -- centavos (no cartão: fatura em aberto)
  limite_disponivel bigint,
  destino text,
  cursor_em timestamptz,               -- até quando já buscamos (createdAt)
  atualizado_em timestamptz not null default now()
);

-- Cada movimentação do extrato. situacao:
--   novo       chegou, ainda não decidido
--   perguntar  na fila do robô (precisa de nome/categoria)
--   pronto     decidido (nome + categoria, ou vínculo/fatura/transferência): o app aplica
--   ignorado   não entra no app
create table public.extrato (
  id text primary key,                 -- id da transação no Pluggy
  casa_id uuid not null references public.casa (id) on delete cascade,
  conta_id text not null references public.banco_contas (id) on delete cascade,
  data date not null,
  valor bigint not null,               -- centavos; negativo = saiu dinheiro / compra no cartão
  descricao text not null default '',
  contraparte text not null default '',-- quem recebeu/pagou (Pix) ou a loja
  meio text not null default '',       -- pix | debito | credito | boleto | ted | outro
  dados jsonb not null,                -- transação inteira do Pluggy
  situacao text not null default 'novo',
  acao jsonb,                          -- o que o app deve fazer (ver src/lib/conciliacao.ts)
  respondido_por text,
  aplicado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index extrato_fila on public.extrato (casa_id, situacao, data);
create index extrato_aplicar on public.extrato (casa_id) where situacao = 'pronto' and not aplicado;

-- O que o robô aprendeu: "JOÃO DA SILVA" → nome "Padaria", categoria Alimentação
create table public.regras (
  casa_id uuid not null references public.casa (id) on delete cascade,
  chave text not null,
  nome text not null,
  categoria_id text,
  usos int not null default 1,
  atualizado_em timestamptz not null default now(),
  primary key (casa_id, chave)
);

-- Estado da conversa no grupo (uma pergunta por vez)
create table public.robo (
  casa_id uuid primary key references public.casa (id) on delete cascade,
  grupo text,                          -- 120363…@g.us
  extrato_id text references public.extrato (id) on delete set null,
  etapa text,                          -- nome | categoria
  nome text,
  ultima_pergunta_em timestamptz,
  atualizado_em timestamptz not null default now()
);

alter table public.banco_itens enable row level security;
alter table public.banco_contas enable row level security;
alter table public.extrato enable row level security;
alter table public.regras enable row level security;
alter table public.robo enable row level security;

create function public.sou_membro(p_casa uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.casa_id = p_casa and m.user_id = auth.uid());
$$;
revoke all on function public.sou_membro(uuid) from public, anon;
grant execute on function public.sou_membro(uuid) to authenticated;

create policy "membro lê" on public.banco_itens for select using (public.sou_membro(casa_id));
create policy "membro lê" on public.banco_contas for select using (public.sou_membro(casa_id));
create policy "membro liga a conta" on public.banco_contas for update using (public.sou_membro(casa_id));
create policy "membro lê" on public.extrato for select using (public.sou_membro(casa_id));
create policy "membro marca aplicado" on public.extrato for update using (public.sou_membro(casa_id));
create policy "membro lê" on public.regras for select using (public.sou_membro(casa_id));
create policy "membro apaga regra" on public.regras for delete using (public.sou_membro(casa_id));
create policy "membro lê" on public.robo for select using (public.sou_membro(casa_id));

revoke all on public.banco_itens, public.banco_contas, public.extrato, public.regras, public.robo from anon;
revoke insert, update, delete, truncate, references, trigger on public.banco_itens, public.banco_contas, public.extrato, public.regras, public.robo from authenticated;
-- o app só pode: ligar a conta do banco à conta do app, marcar o extrato como aplicado e apagar uma regra
grant update (destino) on public.banco_contas to authenticated;
grant update (aplicado) on public.extrato to authenticated;
grant delete on public.regras to authenticated;

-- Boletos e recibos das transações. Privado e sem política de acesso: só o servidor (/api/anexos) lê e grava.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 4194304, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Lembretes de contas vão pro privado de alguém (número com DDI, só dígitos), separado do grupo do robô.
alter table public.robo add column if not exists lembrete_para text;

-- Notificações no celular (Web Push): uma linha por aparelho que ativou. Só o servidor (chave secreta) lê e grava.
create table if not exists public.push_inscricoes (
  endpoint text primary key,
  casa_id uuid not null references public.casa (id) on delete cascade,
  user_id uuid not null,
  p256dh text not null,
  auth text not null,
  aparelho text,
  criado_em timestamptz not null default now()
);
alter table public.push_inscricoes enable row level security;
revoke all on public.push_inscricoes from anon, authenticated;

-- Permissões explícitas (projetos novos do Supabase podem não liberar as tabelas sozinhos).
grant usage on schema public to authenticated, service_role;
grant select, update on public.casa to authenticated;
grant select on public.membros, public.banco_itens, public.banco_contas, public.extrato, public.regras, public.robo to authenticated;
grant all on public.casa, public.membros, public.banco_itens, public.banco_contas, public.extrato, public.regras, public.robo, public.push_inscricoes to service_role;
