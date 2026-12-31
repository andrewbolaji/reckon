-- A mart must never look newer than the rows it was built from.
select 1
where (select max(_loaded_at) from {{ ref('mart_call_funnel') }}) > (select max(_loaded_at) from {{ ref('stg_aria_calls') }})
   or (select max(_loaded_at) from {{ ref('mart_revenue') }}) > (select max(_loaded_at) from {{ ref('stg_stripe_payments') }})
   or (select max(_loaded_at) from {{ ref('mart_jobs') }}) > (select max(_loaded_at) from {{ ref('stg_jobs') }})
