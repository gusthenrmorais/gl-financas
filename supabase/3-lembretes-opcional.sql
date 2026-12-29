-- OPCIONAL: lembrete de contas a vencer (20h da véspera e 14h do dia, horário de Brasília).
-- Antes de rodar: ative as extensões pg_cron e pg_net (Database > Extensions) e troque os 2 textos em MAIÚSCULAS
-- (o CRON_SECRET é o mesmo que você colocou nas variáveis da Vercel).

select cron.schedule('contas-vespera', '0 23 * * *', $$
  select net.http_get(url := 'https://SEU-SITE.vercel.app/api/robo/lembretes?quando=vespera',
    headers := '{"Authorization":"Bearer SEU_CRON_SECRET"}'::jsonb, timeout_milliseconds := 60000);
$$);
select cron.schedule('contas-dia', '0 17 * * *', $$
  select net.http_get(url := 'https://SEU-SITE.vercel.app/api/robo/lembretes?quando=dia',
    headers := '{"Authorization":"Bearer SEU_CRON_SECRET"}'::jsonb, timeout_milliseconds := 60000);
$$);
