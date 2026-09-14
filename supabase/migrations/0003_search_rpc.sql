-- Unified search across entities, org-scoped. Fast (<1s) via trigram + FTS.
create extension if not exists pg_trgm;

create or replace function unified_search(q text)
returns table (
  type   text,
  id     uuid,
  title  text,
  subtitle text,
  link   text,
  score  numeric
)
language sql stable security invoker set search_path = public as $$
  with terms as (select lower(q) as needle)
  select * from (
    select 'property' as type, p.id, p.name as title,
           p.address || ', ' || p.city as subtitle,
           '/properties/' || p.id as link,
           (greatest(
             similarity(lower(p.name), lower(q)),
             similarity(lower(p.city), lower(q)),
             similarity(lower(p.address), lower(q))
           ) * 10) as score
      from properties p, terms
     where p.organization_id = current_org_id()
       and (p.name % lower(q) or p.city % lower(q) or p.address % lower(q)
            or p.name ilike '%' || q || '%')
    union all
    select 'project', pr.id, pr.title, pr.status,
           '/projects?focus=' || pr.id,
           (similarity(lower(pr.title), lower(q)) * 10)
      from projects pr, terms
     where pr.organization_id = current_org_id()
       and (pr.title %% q or pr.title ilike '%' || q || '%')
    union all
    select 'document', d.id, d.name, coalesce(d.issuer, d.kind),
           '/documents?focus=' || d.id,
           (greatest(similarity(lower(d.name), lower(q)), similarity(lower(coalesce(d.issuer,'')), lower(q))) * 10)
      from documents d, terms
     where d.organization_id = current_org_id()
       and (d.name %% q or d.name ilike '%' || q || '%'
            or coalesce(d.issuer,'') ilike '%' || q || '%'
            or coalesce(d.reference,'') ilike '%' || q || '%')
    union all
    select 'invoice', f.id, f.label, f.amount_cents::text,
           '/properties/' || f.property_id || '?tab=finance',
           (similarity(lower(f.label), lower(q)) * 10)
      from finance_entries f, terms
     where f.organization_id = current_org_id()
       and (f.label %% q or f.label ilike '%' || q || '%')
    union all
    select 'timeline', t.id, t.title, t.type, '/timeline',
           (similarity(lower(t.title), lower(q)) * 10)
      from timeline_events t, terms
     where t.organization_id = current_org_id()
       and (t.title %% q or t.title ilike '%' || q || '%')
  ) results
  where score > 0.4
  order by score desc
  limit 30;
$$;

-- pgvector similarity search for RAG (org-scoped)
create or replace function match_embeddings(
  query_embedding vector(1536),
  org uuid,
  match_count int default 8
)
returns table (
  entity_type text,
  entity_id   uuid,
  content     text,
  similarity  float
)
language sql stable security invoker set search_path = public as $$
  select e.entity_type, e.entity_id, e.content,
         1 - (e.embedding <=> query_embedding) as similarity
    from embeddings e
   where e.organization_id = org
   order by e.embedding <=> query_embedding
   limit match_count;
$$;
