-- 모두의올레: 가입자 아이디와 휠체어 구간 찾기 기록 (Supabase SQL Editor에서 한 번 실행)
-- 비밀번호는 Supabase Auth(auth.users)가 bcrypt 해시로 저장한다. 이 파일에는 비밀 값이 없다.
-- 접근 규칙(RLS): 로그인한 사람은 자기 줄만 읽고 넣고 지운다. 로그인 안 한 사람(anon)은 아무것도 못 한다.

-- 1. 아이디 목록 -------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  login_id   text not null unique check (login_id ~ '^[a-z0-9_]{4,20}$'),
  created_at timestamptz not null default now()
);

-- 가입하면 DB가 대신 profiles 한 줄을 만든다. 앱 전용 주소(아이디@moduui-olle.invalid)가 아니면 가입을 막는다.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or split_part(new.email, '@', 2) <> 'moduui-olle.invalid' then
    raise exception 'signup_not_allowed';
  end if;
  insert into public.profiles (id, login_id) values (new.id, split_part(new.email, '@', 1));
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. 휠체어 구간 찾기 기록 ------------------------------------------------------
create table if not exists public.search_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  mode       text not null check (mode in ('rule', 'ai')),
  region     text check (region in ('north', 'east', 'south', 'west', 'any')),
  course     text check (course ~ '^[0-9]{1,2}(-[0-9AB])?$'),
  verified   text check (verified in ('only', 'all')),
  toilet     text check (toilet in ('need', 'any')),
  len        text check (len in ('short', 'any')),
  results    text[] not null default '{}' check (cardinality(results) <= 3 and array_to_string(results, ',') ~ '^(wc-[0-9]{2}(,wc-[0-9]{2})*)?$'),
  alt        text[] not null default '{}' check (cardinality(alt) <= 3 and array_to_string(alt, ',') ~ '^(wc-[0-9]{2}(,wc-[0-9]{2})*)?$'),
  no_match   boolean not null default false
);
create index if not exists search_records_user_time on public.search_records (user_id, created_at desc);

-- 3. 접근 규칙 ---------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.search_records enable row level security;

-- 표 권한: anon(로그인 안 함)은 없음. authenticated는 꼭 필요한 것만.
revoke all on public.profiles, public.search_records from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, delete on public.search_records to authenticated;
-- 넣을 때 user_id, id, created_at은 화면이 정할 수 없다 (DB 기본값으로만 채워짐)
grant insert (mode, region, course, verified, toilet, len, results, alt, no_match) on public.search_records to authenticated;

drop policy if exists "내 아이디만 읽기" on public.profiles;
create policy "내 아이디만 읽기" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "내 기록만 읽기" on public.search_records;
create policy "내 기록만 읽기" on public.search_records for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "내 번호로만 넣기" on public.search_records;
create policy "내 번호로만 넣기" on public.search_records for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "내 기록만 지우기" on public.search_records;
create policy "내 기록만 지우기" on public.search_records for delete to authenticated
  using ((select auth.uid()) = user_id);
-- 고치기(update) 규칙은 만들지 않는다: 기록은 아무도 고칠 수 없다.
