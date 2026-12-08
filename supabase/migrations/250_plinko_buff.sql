-- 250_plinko_buff.sql
-- Plinko prize buff — Franklin's table (2026-12-08). Display copy lives in
-- js/plinko.js CONFIG.bins (migration 250); change both together.
-- Replaces ONLY the body of cps.plinko_prize. No table or data changes.
--
-- New table, bins left to right:
--   30 random packs
--   6 random packs + 6 jumbled packs
--   3 jumbled packs
--   1 token back
--   6 random packs (centre)
--   1 token back
--   3 jumbled packs
--   6 random packs + 6 jumbled packs
--   30 random packs
--
-- EV at binomial weights C(8,k)/256: 840/256 = 3.28 packs per drop,
-- 1.09 packs per token at the 3-token drop cost. Token-back EV unchanged
-- (112/256 = 0.44 tokens per drop).

CREATE OR REPLACE FUNCTION cps.plinko_prize(p_bin integer)
 RETURNS integer[]
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'cps', 'pg_temp'
AS $function$
begin
  case p_bin
    when 0, 8 then return array[0, 30, 0];
    when 1, 7 then return array[0, 6, 6];
    when 2, 6 then return array[0, 0, 3];
    when 3, 5 then return array[1, 0, 0];
    when 4    then return array[0, 6, 0];
    else raise exception 'Bad bin %', p_bin;
  end case;
end $function$;
