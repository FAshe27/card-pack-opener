-- 247_arcade_retune.sql
-- Arcade balance retune (Franklin, 2026-12-03):
--   * Plinko: Table A bins (25 / 4+4 / 2J / 1 token / 4 / 1 token / 2J / 4+4 / 25)
--     -> modelled 2.227 packs + 0.4375 tokens back per 3-token drop (0.74 packs/token).
--   * Scratchoffs: every prize in cps.scratch_prize doubled; odds unchanged.
--     Top prizes become 10+10 / 40+40 / 100+50 (Jumbled / Lucky / Chase tiers).
--   * Slots: triple payouts doubled, and exactly-two-of-a-kind (a pair) now
--     pays 1 Jumbled pack. Modelled 1.45 packs per 2-token spin (0.73/token);
--     pairs pay on ~53% of spins, triples on ~13%.
--   * High/Low, WordGuesser, Vault Breaker unchanged. Roulette is retired
--     client-side only (tile + includes removed); its server functions and
--     the cps.roulette_spins ledger are left in place, untouched.
-- Replaces three function bodies only; no table or data changes.

CREATE OR REPLACE FUNCTION cps.plinko_prize(p_bin integer)
 RETURNS integer[]
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'cps', 'pg_temp'
AS $function$
begin
  case p_bin
    when 0, 8 then return array[0, 25, 0];
    when 1, 7 then return array[0, 4, 4];
    when 2, 6 then return array[0, 0, 2];
    when 3, 5 then return array[1, 0, 0];
    when 4    then return array[0, 4, 0];
    else raise exception 'Bad bin %', p_bin;
  end case;
end $function$;

CREATE OR REPLACE FUNCTION cps.scratch_prize(p_tier text, p_outcome text)
 RETURNS integer[]
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'cps', 'pg_temp'
AS $function$
begin
  if p_outcome is null then return array[0, 0]; end if;
  case p_tier
    when 'jumbled' then
      case p_outcome
        when 'common' then return array[0, 2];
        when 'uncommon' then return array[0, 4];
        when 'rare' then return array[2, 4];
        when 'epic' then return array[4, 4];
        when 'legendary' then return array[6, 6];
        when 'chase' then return array[10, 10];
      end case;
    when 'lucky' then
      case p_outcome
        when 'common' then return array[2, 2];
        when 'uncommon' then return array[4, 4];
        when 'rare' then return array[8, 8];
        when 'epic' then return array[12, 12];
        when 'legendary' then return array[20, 20];
        when 'chase' then return array[40, 40];
      end case;
    when 'chase' then
      case p_outcome
        when 'common' then return array[4, 4];
        when 'uncommon' then return array[8, 8];
        when 'rare' then return array[16, 16];
        when 'epic' then return array[24, 24];
        when 'legendary' then return array[50, 50];
        when 'chase' then return array[100, 50];
      end case;
  end case;
  return array[0, 0];
end $function$;

CREATE OR REPLACE FUNCTION public.cps_slot_spin(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'cps', 'pg_temp'
AS $function$
declare
  a           cps.accounts%rowtype;
  bal         int;
  s1 text; s2 text; s3 text;
  tier        text := null;
  is_pair     boolean := false;
  n_random    int := 0;
  n_jumbled   int := 0;
  active_sets text[];
  grants      jsonb := '[]';
  i           int;
  rset        text;
  vtext       text;
begin
  a := cps.auth(p_token);

  -- lock the account row and charge 2 tokens
  select game_tokens into bal from cps.accounts where id = a.id for update;
  if coalesce(bal, 0) < 2 then
    raise exception 'Not enough game tokens (need 2).';
  end if;
  update cps.accounts set game_tokens = game_tokens - 2 where id = a.id;

  -- roll the reels (server-authoritative)
  s1 := cps.slot_reel();
  s2 := cps.slot_reel();
  s3 := cps.slot_reel();
  if s1 = s2 and s2 = s3 then tier := s1; end if;

  if tier is not null then
    case tier
      when 'common'    then n_random := 0;  n_jumbled := 6;
      when 'uncommon'  then n_random := 6;  n_jumbled := 6;
      when 'rare'      then n_random := 10; n_jumbled := 10;
      when 'epic'      then n_random := 20; n_jumbled := 20;
      when 'legendary' then n_random := 40; n_jumbled := 40;
      when 'chase'     then n_random := 100; n_jumbled := 50;
    end case;

    -- jumbled packs first (single grant)
    if n_jumbled > 0 then
      perform cps.add_packs(a.id, 'jumbled', n_jumbled, 'slot_win', tier, null);
    end if;

    -- random-set packs: uniform-random active set per pack
    if n_random > 0 then
      select coalesce(array_agg(id order by id), '{}') into active_sets
        from cps.card_sets where active and id <> 'jumbled';
      if coalesce(array_length(active_sets, 1), 0) = 0 then
        raise exception 'No active sets available for slot prizes.';
      end if;
      for i in 1..n_random loop
        rset := active_sets[1 + floor(cps.rand01() * array_length(active_sets, 1))::int];
        perform cps.add_packs(a.id, rset, 1, 'slot_win', tier, null);
        grants := grants || jsonb_build_object('set_id', rset, 'packs', 1);
      end loop;
    end if;

    -- daily quest hook: 'win_slots' (registered by 062)
    perform cps.quest_bump(a.id, 'win_slots', 1);

    -- global announcement for legendary + chase tiers (everyone but winner)
    if tier in ('legendary', 'chase') then
      vtext := '🎰 ' || a.display_name || ' hit ' || upper(tier) ||
               ' on the slots and won ' || (n_random + n_jumbled) || ' packs!';
      insert into cps.notifications (account_id, kind, text, target_view)
        select xx.id, 'slot_win', vtext, 'arcade'
        from cps.accounts xx where xx.id <> a.id and not coalesce(xx.disabled, false);
    end if;
  end if;

  -- pair pays: exactly two matching reels pay 1 Jumbled pack (retune 247)
  if tier is null and (s1 = s2 or s2 = s3 or s1 = s3) then
    is_pair := true;
    n_jumbled := 1;
    perform cps.add_packs(a.id, 'jumbled', 1, 'slot_win', 'pair', null);
  end if;

  insert into cps.slot_spins (account_id, tier, symbols, packs_random, packs_jumbled)
    values (a.id, tier, array[s1, s2, s3], n_random, n_jumbled);

  select coalesce(game_tokens, 0) into bal from cps.accounts where id = a.id;
  return jsonb_build_object(
    'symbols',       jsonb_build_array(s1, s2, s3),
    'tier',          tier,
    'win',           tier is not null or is_pair,
    'pair',          is_pair,
    'packs_random',  n_random,
    'packs_jumbled', n_jumbled,
    'grants',        grants,
    'tokens_now',    bal
  );
end $function$
;
