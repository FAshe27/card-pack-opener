-- 248_slot_pair_quest.sql
-- Bug fix (Franklin, 2026-12-04): a pair (double) on Slots pays a prize and
-- counts as a win in the client, but migration 247's pair block never called
-- cps.quest_bump, so it did not advance the 'Win on Slots' daily quest.
-- This replaces public.cps_slot_spin with the 247 body plus exactly one line:
-- a quest_bump('win_slots') inside the pair block. Nothing else changes.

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
    perform cps.quest_bump(a.id, 'win_slots', 1);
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
