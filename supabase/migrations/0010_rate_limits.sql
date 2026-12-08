-- allow-destructive: funcția de mai jos șterge periodic ferestrele de
-- rate-limit expirate (garbage collection). Nu atinge date de business.
--
-- Plafonare a cererilor pentru asistentul AI din director (director/).
-- Fără ea, endpointul cheamă API-ul Anthropic pentru orice vizitator,
-- fără autentificare și fără limită — adică factură nelimitată.
-- Contoarele în memorie nu funcționează pe serverless (fiecare invocare
-- poate fi o instanță nouă), deci numărătoarea stă în baza de date.
--
-- Migrare aditivă și idempotentă.

create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

-- `key` conține DOAR un HMAC al adresei IP, niciodată IP-ul brut (GDPR).
comment on column public.rate_limits.key is
  'Hash HMAC al identificatorului (IP), nu valoarea brută.';

alter table public.rate_limits enable row level security;

-- Nicio politică: tabelul nu e accesibil direct prin API, doar prin funcția
-- security definer de mai jos, apelată cu service role.
revoke all on public.rate_limits from anon, authenticated;

create index if not exists rate_limits_window_idx
  on public.rate_limits (window_start);

create or replace function public.check_rate_limit (
  p_key text,
  p_window_seconds int,
  p_max int
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_hits int;
begin
  if p_window_seconds is null or p_window_seconds <= 0
     or p_max is null or p_max <= 0 or p_key is null then
    return false;
  end if;

  -- Fereastră fixă: toate cererile din același interval cad pe același rând,
  -- deci incrementarea e atomică și nu se poate curse.
  v_start := to_timestamp (
    floor (extract (epoch from now ()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rate_limits as rl (key, window_start, hits)
  values (p_key, v_start, 1)
  on conflict (key, window_start)
    do update set hits = rl.hits + 1
  returning rl.hits into v_hits;

  -- Curățare oportunistă a ferestrelor vechi (1% din apeluri).
  if random () < 0.01 then
    delete from public.rate_limits
      where window_start < now () - interval '2 days';
  end if;

  return v_hits <= p_max;
end;
$$;

revoke all on function public.check_rate_limit (text, int, int)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit (text, int, int)
  to service_role;
