# Policy tests

`npm run test:rls` runs them, and `npm run test:rls:breaks` checks that they can
fail: it breaks one rule at a time in a copy of the SQL, and expects at least one
test to notice. Both need Docker and only talk to a local database. The code is in
`test/rls/`, and `docs/TESTING.md` says more.

Last recorded run, 2026-12-28: 65 of 65 tests passed, and all 16 breaks were caught.
The "may call increment_group_progress" break was missed at first, because it only
removed a line that the new default grants make redundant. It now adds the grant,
and was run again by itself.

| What was broken | Tests that failed |
|---|---|
| is_subscriber is writable | keeps account columns out of a player's reach; passes its part of verify.sql; replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| an upsert may not name id | creates a missing profile the way the app does |
| signed-out clients keep the tables | gives a signed-out client nothing; passes its part of verify.sql; replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| stats are not cast | keeps every write the game makes; creates a missing profile the way the app does; bounds them the same way |
| no limit on wrong codes | stops guessing after ten wrong codes in an hour |
| join_group returns its result | joins and leaves by function, once and up to four members; stops guessing after ten wrong codes in an hour; gives nothing away when the caller makes a join fail; deletes the caller's account and nothing else; replaces a long code made between the steps; replaces short invite codes; creates a group with a long code and its creator inside |
| progress skips the membership check | keeps other players away from a group's quest; advances a member's quest up to its goal |
| clients may call increment_group_progress | advances a member's quest up to its goal; passes its part of verify.sql; replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| clients choose the invite code | passes its part of verify.sql; still lets an older app manage its group; replaces a long code made between the steps; stops step 1 from being applied on top; replaces short invite codes; keeps every write the game makes; creates a missing profile the way the app does; gives a signed-out client nothing; keeps account columns out of a player's reach; does not let a new profile start ahead; bounds the game's numbers; still scores a player who is already past a bound; limits text; lets older long text be scored and shortened, but not grow; makes the catalogue read only; keeps one player out of another's rows; keeps other players away from a group's quest; advances a member's quest up to its goal; joins and leaves by function, once and up to four members; stops guessing after ten wrong codes in an hour; gives nothing away when the caller makes a join fail; creates a group with a long code and its creator inside; starts one quest at a time, for one notice; deletes the caller's account and nothing else; does not open a function made later to clients; hides the internal schema; keeps the new codes when applied again; passes all of verify.sql; shows a group and its code to members only; changes membership only through the functions |
| later functions are open to everyone | does not open a function made later to clients; passes its part of verify.sql; can be applied twice; replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; of step 2 leaves step 1; of step 1 leaves the baseline; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| old group names are not cleaned | keeps every write the game makes; creates a missing profile the way the app does; bounds them the same way; cleans the names, and passes all of verify.sql; gives the names back on rollback |
| group_id stays writable | replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; changes membership only through the functions; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| every player can read groups | replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; shows a group and its code to members only; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| long codes made between the steps are kept | replaces a long code made between the steps; creates a group with a long code and its creator inside; passes all of verify.sql; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| no code is replaced | replaces a long code made between the steps; replaces short invite codes; creates a group with a long code and its creator inside; passes all of verify.sql; can be followed by both steps again; cleans the names, and passes all of verify.sql |
| step 1 runs on top of step 2 | stops step 1 from being applied on top; keeps the new codes when applied again; shows a group and its code to members only |
