-- 온들마을 생태 아카이브 초기 스키마
create extension if not exists pgcrypto;

create table if not exists public.classes (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 join_code_hash text not null,
 map_center_lat double precision,
 map_center_lng double precision,
 created_at timestamptz not null default now()
);
create table if not exists public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 class_id uuid not null references public.classes(id) on delete cascade,
 display_name text not null,
 role text not null default 'student' check(role in ('student','teacher')),
 created_at timestamptz not null default now()
);
create table if not exists public.observations (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete cascade,
 title text not null,
 record_type text not null check(record_type in ('생물 관찰','주민 인터뷰','학생 해설','자연의 소리','생태 이야기')),
 subject_name text not null,
 category text,
 observed_at date not null default current_date,
 latitude double precision,
 longitude double precision,
 description text not null,
 author_alias text not null,
 created_by uuid not null references auth.users(id),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 rejection_reason text,
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.media (
 id uuid primary key default gen_random_uuid(),
 observation_id uuid not null references public.observations(id) on delete cascade,
 media_type text not null check(media_type in ('image','video','audio')),
 source_type text not null default 'upload' check(source_type in ('upload','external_link')),
 storage_path text,
 external_url text,
 title text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check ((source_type='upload' and storage_path is not null and external_url is null) or (source_type='external_link' and external_url is not null and storage_path is null))
);
create index if not exists observations_class_status_idx on public.observations(class_id,status,created_at desc);
create index if not exists media_observation_idx on public.media(observation_id);

create or replace function public.current_class_id()
returns uuid language sql stable security definer set search_path=public
as $$ select class_id from public.profiles where user_id=auth.uid() limit 1 $$;
create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where user_id=auth.uid() and role='teacher') $$;

alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.observations enable row level security;
alter table public.media enable row level security;

create policy "members read own class" on public.classes for select to authenticated using(id=public.current_class_id());
create policy "read own profile or same class teacher" on public.profiles for select to authenticated using(user_id=auth.uid() or (class_id=public.current_class_id() and public.is_teacher()));
-- No client-side profile insert or role update. Provision profiles only through join-class Edge Function.
create policy "members see approved and own records" on public.observations for select to authenticated
using(class_id=public.current_class_id() and (status='approved' or created_by=auth.uid() or public.is_teacher()));
create policy "students create own pending records" on public.observations for insert to authenticated
with check(class_id=public.current_class_id() and created_by=auth.uid() and status='pending' and reviewed_by is null and reviewed_at is null);
create policy "students edit own unreviewed records" on public.observations for update to authenticated
using(class_id=public.current_class_id() and created_by=auth.uid() and status in ('pending','rejected'))
with check(class_id=public.current_class_id() and created_by=auth.uid() and status='pending' and reviewed_by is null and reviewed_at is null);
create policy "teachers review records" on public.observations for update to authenticated
using(class_id=public.current_class_id() and public.is_teacher())
with check(class_id=public.current_class_id() and public.is_teacher());
create policy "students delete own unreviewed records" on public.observations for delete to authenticated
using(class_id=public.current_class_id() and created_by=auth.uid() and status in ('pending','rejected'));
create policy "read media when parent record visible" on public.media for select to authenticated
using(exists(select 1 from public.observations o where o.id=observation_id and o.class_id=public.current_class_id() and (o.status='approved' or o.created_by=auth.uid() or public.is_teacher())));
create policy "add media to own pending record" on public.media for insert to authenticated
with check(created_by=auth.uid() and exists(select 1 from public.observations o where o.id=observation_id and o.created_by=auth.uid() and o.status='pending' and o.class_id=public.current_class_id()));
create policy "owner or teacher delete media" on public.media for delete to authenticated
using(created_by=auth.uid() or exists(select 1 from public.observations o where o.id=observation_id and o.class_id=public.current_class_id() and public.is_teacher()));

-- Supabase Dashboard > Storage: private bucket ecology-media 생성.
-- Object name: {class_id}/{user_id}/{observation_id}/{filename}
-- 아래 정책은 파일 경로의 class/user와 기록 권한을 검증합니다.
create policy "class users read media objects" on storage.objects for select to authenticated
using(bucket_id='ecology-media' and (storage.foldername(name))[1]=public.current_class_id()::text
 and ((storage.foldername(name))[2]=auth.uid()::text or public.is_teacher()
   or exists(select 1 from public.media m join public.observations o on o.id=m.observation_id
      where m.storage_path=name and o.status='approved' and o.class_id=public.current_class_id())));
create policy "students upload own media objects" on storage.objects for insert to authenticated
with check(bucket_id='ecology-media' and (storage.foldername(name))[1]=public.current_class_id()::text and (storage.foldername(name))[2]=auth.uid()::text);
create policy "owners or teachers delete media objects" on storage.objects for delete to authenticated
using(bucket_id='ecology-media' and (storage.foldername(name))[1]=public.current_class_id()::text and ((storage.foldername(name))[2]=auth.uid()::text or public.is_teacher()));

-- 최초 학급은 대시보드 SQL Editor에서 한 번 생성합니다. join_code_hash는 Edge Function에서 검증할 코드의 SHA-256 hex입니다.
