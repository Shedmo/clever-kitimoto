-- Publish the current kisinia bundle details in Supabase app_storage.
-- Re-runnable: this only upserts the dedicated package catalog key.
drop policy if exists app_storage_public_menu_read on public.app_storage;
create policy app_storage_public_menu_read on public.app_storage for select to anon, authenticated
  using (storage_key in ('cleverKitimotoMenuV1', 'cleverKitimotoCustomMenusV1', 'cleverKitimotoKisiniaPackagesV1', 'cleverKitimotoBranchesV1'));

insert into public.app_storage (storage_key, data, updated_at)
values (
  'cleverKitimotoKisiniaPackagesV1',
  $$[
    {"title":"Kisinia Packages","subtitle":"Kula Kitimoto kwenye kisinia","items":[
      {"name":"Kisinia Single","detail":"Mtu 1","priceKey":"single","icon":"👤","tag":"Solo","diners":1,"desc":"Kula peke yako — ½ KG Kitimoto (nguruwe) pamoja na ugali, ndizi na vionjo.","includes":["½ KG Mix — Choma, Rosti, Kavu","Ndizi 2","Ugali 1","Kachumbari"]},
      {"name":"Kisinia Couple","detail":"Watu 2","priceKey":"couple","icon":"👫","tag":"Couple","diners":2,"desc":"Kifurushi cha watu wawili chenye Kitimoto, ugali, ndizi na vionjo.","includes":["1 KG Mix — Choma, Rosti, Kavu","Ndizi 4","Ugali 2","Kachumbari"]},
      {"name":"Kisinia Family","detail":"Watu 4","priceKey":"family","icon":"👨‍👩‍👧‍👦","tag":"Family","diners":4,"desc":"Kifurushi cha familia chenye Kitimoto, ugali, ndizi na vionjo.","includes":["2 KG Mix — Choma, Rosti, Kavu","Ndizi 8","Ugali 4","Chipsi Yai","Kachumbari"]}
    ]},
    {"title":"Mixed Kitimoto","subtitle":"Nyama mchanganyiko — kula pamoja","items":[
      {"name":"½ KG Mix","detail":"","priceKey":"mixedhalf","icon":"🍽️","tag":"Mix","diners":1,"desc":"Kitimoto mix — kiasi cha mtu 1","includes":["Choma + Rosti + Kavu","Ndizi 2","Ugali 1","Kachumbari"]},
      {"name":"1 KG Mix","detail":"","priceKey":"mixedone","icon":"⭐","tag":"Best","diners":2,"desc":"Mix bora — watu 2 au zaidi","includes":["Choma + Rosti + Kavu","Ndizi 4","Ugali 2","Kachumbari"]},
      {"name":"2 KG Mix Special","detail":"","priceKey":"mixedtwo","icon":"🎉","tag":"Feast","diners":5,"desc":"Sherehe — nyama nyingi kwa kikundi","includes":["Choma 1 KG + Rosti ½ + Kavu ½","Sides kamili"]}
    ]},
    {"title":"Kisinia Zege","subtitle":"Kitimoto + chipsi — ladha ya zege","items":[
      {"name":"Zege Single","detail":"","priceKey":"zegeSingle","icon":"🍟","tag":"Single","diners":1,"desc":"Kula peke yako — Kitimoto na chipsi","includes":["½ KG Kitimoto","Chipsi Kavu"]},
      {"name":"Zege Couple","detail":"","priceKey":"zegeCouple","icon":"🍟","tag":"Couple","diners":2,"desc":"Wawili — Kitimoto + chipsi + kachumbari","includes":["1 KG Kitimoto","Chipsi Kavu","Kachumbari"]},
      {"name":"Zege Special","detail":"","priceKey":"zegeSpecial","icon":"🍟","tag":"Special","diners":3,"desc":"Zege kubwa — nyama nyingi na sides","includes":["1½ KG Kitimoto","Chipsi + sides"]}
    ]}
  ]$$::jsonb,
  now()
)
on conflict (storage_key) do update
set data = excluded.data, updated_at = excluded.updated_at;
