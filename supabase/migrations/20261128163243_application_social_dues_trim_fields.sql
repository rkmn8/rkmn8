-- Social members add to first-year dues; drop the department mailing address and bike make/model/year.
-- Edits only those fields so any other changes made in Application setup are kept.
update public.application_settings
set config = jsonb_set(
      config || jsonb_build_object('social_member_dues', coalesce((config->>'social_member_dues')::numeric, 110)),
      '{sections}',
      (select jsonb_agg(
                jsonb_set(s, '{fields}',
                  coalesce((select jsonb_agg(f order by fi)
                            from jsonb_array_elements(s->'fields') with ordinality as x(f, fi)
                            where f->>'key' not in ('dept_address','dept_city','dept_state','dept_zip','moto_make','moto_model','moto_year')),
                           '[]'::jsonb))
                order by si)
       from jsonb_array_elements(config->'sections') with ordinality as y(s, si))),
    updated_at = now()
where id = 1;
