-- Rode DEPOIS de criar os usuários em Authentication > Users.
-- Cria a casa (vazia) e dá acesso a TODOS os usuários cadastrados. Pode rodar de novo quando entrar mais alguém.

insert into public.casa (nome, dados)
select 'Minha casa', '{}'::jsonb
where not exists (select 1 from public.casa);

insert into public.membros (casa_id, user_id, nome)
select (select id from public.casa order by atualizado_em limit 1), u.id, split_part(u.email, '@', 1)
from auth.users u
on conflict (casa_id, user_id) do nothing;

-- Confira: tem que aparecer uma linha por pessoa.
select nome, user_id from public.membros;
