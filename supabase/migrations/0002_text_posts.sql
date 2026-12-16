alter table public.posts
  alter column image_url drop not null,
  alter column image_public_id drop not null;
