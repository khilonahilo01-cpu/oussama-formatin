-- ==========================================================
--  منصة الطلاب — الجداول والصلاحيات
--  الصق هذا الملف كاملاً في: Supabase → SQL Editor → Run
--  يمكن إعادة تشغيله أكثر من مرة بلا ضرر.
-- ==========================================================

-- 1) رمز دخول الطالب (يُولَّد من اللوحة)
alter table public.registrations
  add column if not exists access_code text;

create index if not exists registrations_code_idx
  on public.registrations (access_code);


-- 2) الدورات
create table if not exists public.courses (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  title       text not null,
  course_date text not null default '',
  course_time text not null default '',
  place       text not null default '',
  description text not null default '',
  is_active   boolean not null default true,
  sort        int not null default 0
);


-- 3) مواد الدورة (روابط تسجيلات، ملفات، نصوص، أرقام ورشات…)
create table if not exists public.materials (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  title      text not null,
  kind       text not null default 'link',   -- link | text
  url        text not null default '',
  body       text not null default '',
  sort       int not null default 0
);

create index if not exists materials_course_idx on public.materials (course_id);


-- 4) تسجيل الطالب في دورة
create table if not exists public.enrollments (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  registration_id uuid not null references public.registrations(id) on delete cascade,
  course_id       uuid not null references public.courses(id) on delete cascade,
  unique (registration_id, course_id)
);

create index if not exists enrollments_reg_idx on public.enrollments (registration_id);


-- ==========================================================
-- 5) الحماية: هذه الجداول للمسيّر وحده.
--    الطالب لا يلمسها إطلاقاً — يمرّ عبر الدالة في الأسفل.
-- ==========================================================
alter table public.courses     enable row level security;
alter table public.materials   enable row level security;
alter table public.enrollments enable row level security;

drop policy if exists "المسيّر يدير الدورات"   on public.courses;
drop policy if exists "المسيّر يدير المواد"    on public.materials;
drop policy if exists "المسيّر يدير التسجيلات" on public.enrollments;

create policy "المسيّر يدير الدورات"
  on public.courses for all
  to authenticated using (true) with check (true);

create policy "المسيّر يدير المواد"
  on public.materials for all
  to authenticated using (true) with check (true);

create policy "المسيّر يدير التسجيلات"
  on public.enrollments for all
  to authenticated using (true) with check (true);


-- ==========================================================
-- 6) دالة دخول الطالب
--    تتحقّق من الهاتف + الرمز وترجع دوراته ومواده.
--    security definer: تتجاوز RLS، لكنها لا ترجع إلا بيانات
--    صاحب الرمز الصحيح — ولا شيء عند الخطأ.
-- ==========================================================
create or replace function public.student_portal(p_phone text, p_code text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id     uuid;
  v_name   text;
  v_phone  text;
  v_wilaya text;
  v_status text;
  v_digits text;
  v_courses json;
begin
  -- نقارن آخر 9 أرقام حتى يقبل 0791… و 213791… و 791…
  v_digits := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);

  if length(v_digits) < 9 or coalesce(btrim(p_code), '') = '' then
    return json_build_object('ok', false);
  end if;

  select r.id, r.name, r.phone, r.wilaya, r.status
    into v_id, v_name, v_phone, v_wilaya, v_status
  from public.registrations r
  where right(regexp_replace(coalesce(r.phone, ''), '[^0-9]', '', 'g'), 9) = v_digits
    and coalesce(r.access_code, '') <> ''
    and upper(r.access_code) = upper(btrim(p_code))
  limit 1;

  if v_id is null then
    return json_build_object('ok', false);
  end if;

  select coalesce(json_agg(x order by x.sort, x.created_at), '[]'::json)
    into v_courses
  from (
    select
      co.sort,
      co.created_at,
      co.title,
      co.course_date as date,
      co.course_time as time,
      co.place,
      co.description,
      coalesce((
        select json_agg(json_build_object(
                 'title', m.title,
                 'kind',  m.kind,
                 'url',   m.url,
                 'body',  m.body
               ) order by m.sort, m.created_at)
        from public.materials m
        where m.course_id = co.id
      ), '[]'::json) as materials
    from public.enrollments e
    join public.courses co on co.id = e.course_id
    where e.registration_id = v_id
      and co.is_active
  ) x;

  return json_build_object(
    'ok', true,
    'student', json_build_object(
      'name',   v_name,
      'phone',  v_phone,
      'wilaya', v_wilaya,
      'status', v_status
    ),
    'courses', v_courses
  );
end;
$$;

revoke all on function public.student_portal(text, text) from public;
grant execute on function public.student_portal(text, text) to anon, authenticated;
