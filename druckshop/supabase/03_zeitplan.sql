-- Ruft die Edge Function nur auf, wenn wirklich etwas zu tun ist.
select cron.schedule('druckshop-minute', '* * * * *', $c$
  select net.http_post(
    url := 'https://igtyknjwbfytcrgibejq.supabase.co/functions/v1/druckshop',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('aktion','cron','schluessel',(select cron_schluessel from public.ds_einstellungen))
  )
  where exists (select 1 from public.ds_auftraege where drucker_id = 'virtuell' and status = 'druckt')
     or (extract(minute from now())::int % 5 = 0 and (
          exists (select 1 from public.ds_bestellungen where status = 'offen' and paypal_order_id is not null
                  and erstellt_am < now() - interval '3 minutes' and (paypal_capture_id is not null or erstellt_am > now() - interval '6 hours'))
       or exists (select 1 from public.ds_drucker d where d.id = 'haupt' and not d.offline_gemeldet and d.letzter_kontakt < now() - interval '10 minutes'
                  and exists (select 1 from public.ds_auftraege where echt and status in ('wartet','druckt')))))
$c$);
select cron.schedule('druckshop-aufraeumen', '41 3 * * *', $c$
  select public.ds_aufraeumen();
  delete from cron.job_run_details d using cron.job j where j.jobid = d.jobid and j.jobname like 'druckshop-%' and d.end_time < now() - interval '7 days';
$c$);
