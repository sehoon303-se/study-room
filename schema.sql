-- study-room · 수학공부방 3종 웹앱 스키마 v1.6 (sr_ 접두사만 추가, 재실행 안전)
-- 학생·학부모 전화번호 컬럼 없음(이름·소속 반만 저장)
-- v1.1: sr_students.pin_hash — 학생 4자리 PIN 의 SHA-256(name|pin) 해시 (평문 PIN 저장 안 함, null이면 첫 접속 시 학생이 설정)
-- v1.2: sr_classes.days text[] — 수업 요일 배열(예: {화,토}). 플랫폼 '오늘 수업' 자동 표시에 사용(비어 있으면 schedule 문구로 대신 판단)
-- v1.3: sr_reviews.files jsonb — 복습 자료 파일 목록 [{name, path, size, type}] (버킷 sr-review-files)
--       Storage 버킷 sr-review-files (public, 50MB) + 정책 sr_review_files_anon_all (anon·authenticated 전체 허용)
--       기존 summary·quiz 컬럼은 옛 행 호환을 위해 남겨 둡니다(새 등록은 summary='' quiz='[]').
-- v1.4: sr_classes.time text — 수업 시작 시각 'HH:MM' (수업 30분 전 푸시 알림용, 비면 schedule 문구에서 추출)
--       sr_push_subs — 학생 폰 웹 푸시 구독 (student_name, class_id, endpoint, subscription jsonb) · unique(student_name, endpoint)
--       sr_push_log  — 발송 기록·중복 방지 (event_key unique) — 발송 스크립트 scripts/study-room-push/push_sender.py 가 사용
-- v1.5: sr_classes.day_times jsonb — 요일별 수업 시작 시각 {"화":"19:00","토":"14:00"}. 그 요일 수업 30분 전 푸시 기준
--       (day_times 에 있는 요일은 그 시각, 없으면 그 요일은 알림 없음. day_times 가 통째로 빈 옛 반만 time·schedule 문구로 대체)
-- v1.6: sr_classes.day_subjects jsonb — 요일별 수업 과정 이름 {"월":"중3 과정","수":"중3 과정","금":"고등 선행"}
--       (한 반에서 요일마다 수업 과정이 다를 때 · 비어 있는 반·요일은 과정 이름 없이 표시 · 수업 30분 전 푸시 문구에도 반영. 기존 반은 모두 {})
create extension if not exists pgcrypto;

create table if not exists public.sr_classes (
  id text primary key, name text not null, schedule text not null default '',
  days text[] not null default '{}',
  "time" text not null default '',
  memo text not null default '', sort integer not null default 0,
  active boolean not null default true, created_at timestamptz not null default now()
);
-- 이미 만들어진 table 에도 days·time 컬럼을 더한다 (재실행 안전)
alter table public.sr_classes add column if not exists days text[] not null default '{}';
alter table public.sr_classes add column if not exists "time" text not null default '';
-- schedule 문구에 시각이 적혀 있으면 time 에 채워 본다 (예: '화·토 19:00' → '19:00')
update public.sr_classes set "time" = substring(schedule from '([0-9]{1,2}:[0-9]{2})')
 where coalesce("time", '') = '' and schedule ~ '[0-9]{1,2}:[0-9]{2}';
-- v1.5: 요일별 수업 시작 시각. days + time 이 있는 옛 반은 요일마다 같은 시각으로 채운다 (예: 화·토 19:00 → {"화":"19:00","토":"19:00"})
alter table public.sr_classes add column if not exists day_times jsonb not null default '{}'::jsonb;
update public.sr_classes c
   set day_times = coalesce((select jsonb_object_agg(d, c."time") from unnest(c.days) as d), '{}'::jsonb)
 where (c.day_times is null or c.day_times = '{}'::jsonb)
   and coalesce(c."time", '') ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'
   and coalesce(array_length(c.days, 1), 0) > 0;
-- v1.6: 요일별 수업 과정 이름 (예: {"월":"중3 과정","수":"중3 과정","금":"고등 선행"}). 기존 반은 {} 로 두면 그대로 동작한다
--       (schedule 문구는 선생님 앱에서 저장할 때 buildSchedule 로 다시 만들어지며, 과정이 있으면 '월·수 18:30 (중3 과정) · 금 18:30 (고등 선행)' 형태)
alter table public.sr_classes add column if not exists day_subjects jsonb not null default '{}'::jsonb;

create table if not exists public.sr_students (
  id uuid primary key default gen_random_uuid(), name text not null,
  class_id text not null references public.sr_classes(id) on delete cascade,
  pin_hash text,
  created_at timestamptz not null default now(), unique (name, class_id)
);
-- 이미 만들어진 테이블에도 pin_hash 컬럼을 더한다 (재실행 안전)
alter table public.sr_students add column if not exists pin_hash text;

create table if not exists public.sr_homeworks (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.sr_classes(id) on delete cascade,
  kind text not null default 'homework' check (kind in ('homework','event')),
  title text not null, detail text not null default '', due text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.sr_hw_checks (
  id uuid primary key default gen_random_uuid(),
  hw_id uuid not null references public.sr_homeworks(id) on delete cascade,
  student_name text not null, created_at timestamptz not null default now(),
  unique (hw_id, student_name)
);

create table if not exists public.sr_reviews (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.sr_classes(id) on delete cascade,
  unit text not null default '', summary text not null default '',
  quiz jsonb not null default '[]'::jsonb, created_at timestamptz not null default now()
);
-- v1.3: 복습 자료 파일 목록 (이미 만들어졌던 테이블에도 더한다)
alter table public.sr_reviews add column if not exists files jsonb not null default '[]'::jsonb;

create table if not exists public.sr_rev_checks (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.sr_reviews(id) on delete cascade,
  student_name text not null, created_at timestamptz not null default now(),
  unique (review_id, student_name)
);

create table if not exists public.sr_study_logs (
  id uuid primary key default gen_random_uuid(),
  student_name text not null, class_id text not null default '',
  minutes integer not null default 0, label text not null default '',
  ended_at timestamptz not null default now(), created_at timestamptz not null default now()
);

create table if not exists public.sr_messages (
  id uuid primary key default gen_random_uuid(),
  class_id text not null default '', student_name text not null default '',
  role text not null default 'student' check (role in ('student','teacher')),
  kind text not null default 'message' check (kind in ('question','late','absent','message','notice')),
  body text not null default '', reply text not null default '',
  replied boolean not null default false, created_at timestamptz not null default now()
);

create index if not exists idx_sr_students_class on public.sr_students(class_id);
create index if not exists idx_sr_hw_class on public.sr_homeworks(class_id);
create index if not exists idx_sr_hw_checks_hw on public.sr_hw_checks(hw_id);
create index if not exists idx_sr_reviews_class on public.sr_reviews(class_id);
create index if not exists idx_sr_logs_student on public.sr_study_logs(student_name);

-- v1.4: 웹 푸시 구독·발송 기록
create table if not exists public.sr_push_subs (
  id uuid primary key default gen_random_uuid(),
  student_name text not null, class_id text not null default '',
  endpoint text not null, subscription jsonb not null,
  created_at timestamptz not null default now(), unique (student_name, endpoint)
);
create table if not exists public.sr_push_log (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique, kind text not null default '', ref_id text not null default '',
  class_id text not null default '', student_name text not null default '',
  title text not null default '', result text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_sr_push_log_created on public.sr_push_log(created_at desc);

insert into public.sr_classes (id,name,schedule,sort,days,"time",day_times,day_subjects) values
 ('c1','예비고1 화토','화·토 19:00',1,array['화','토'],'19:00','{"화":"19:00","토":"19:00"}'::jsonb,'{}'::jsonb),
 ('c2','예비고3 화토(수능)','화·토 수능',2,array['화','토'],'','{}'::jsonb,'{}'::jsonb),
 ('c3','예비고3 일(미적2)','일요일 미적2',3,array['일'],'','{}'::jsonb,'{}'::jsonb)
on conflict (id) do nothing;
update public.sr_classes set days = array['화','토'] where id in ('c1','c2') and coalesce(array_length(days,1),0)=0;
update public.sr_classes set days = array['일'] where id = 'c3' and coalesce(array_length(days,1),0)=0;
update public.sr_classes set "time" = '19:00' where id = 'c1' and coalesce("time", '') = '';
update public.sr_classes set day_times = '{"화":"19:00","토":"19:00"}'::jsonb where id = 'c1' and coalesce(day_times, '{}'::jsonb) = '{}'::jsonb;

insert into public.sr_students (name,class_id) values
 ('김지아','c1'),('정서희','c1'),('서형준','c1'),
 ('이세혁','c2'),('이윤후','c2'),('박형곤','c2'),
 ('이세혁','c3'),('이윤후','c3'),('박형곤','c3'),('손지명','c3'),('김도원','c3')
on conflict (name,class_id) do nothing;

insert into public.sr_homeworks (id,class_id,kind,title,detail,due) values
 ('11111111-1111-4111-8111-111111111101','c1','homework','라이트쎈 34쪽 217번 ~ 37쪽 241번','풀이 과정까지 노트에 정리해 오기','12/26(토) 수업 확인'),
 ('11111111-1111-4111-8111-111111111102','c2','homework','수능 기출 1회분 풀고 오답 정리','틀린 문항은 틀린 이유를 한 줄씩 적어 오기','12/29(화) 수업 확인'),
 ('11111111-1111-4111-8111-111111111103','c3','homework','미적분Ⅱ 정적분 유형 문제 풀어오기','해당 단원 연습문제 끝까지 풀기','12/27(일) 수업 확인'),
 ('11111111-1111-4111-8111-111111111201','c1','event','12/26(토) 19:00 수업','라이트쎈 숙제 검사','오늘'),
 ('11111111-1111-4111-8111-111111111202','c2','event','12/29(화) 수업','수능 기출 오답 검사','다음 수업'),
 ('11111111-1111-4111-8111-111111111203','c3','event','12/27(일) 수업','미적분Ⅱ 정적분 확인','다음 수업')
on conflict (id) do nothing;

insert into public.sr_reviews (id,class_id,unit,summary,quiz) values
 ('22222222-2222-4222-8222-222222222201','c1','곱셈 공식의 변형',
E'(a+b)² = a² + 2ab + b²\n(a−b)² = a² − 2ab + b²\n\na² + b² = (a+b)² − 2ab = (a−b)² + 2ab\n(a+b)² + (a−b)² = 2(a² + b²)\n\nx + 1/x = t 이면 x² + 1/x² = t² − 2',
'[{"q":"a + b = 5, ab = 3일 때 a² + b²의 값은?","a":"19","s":"a² + b² = (a+b)² − 2ab = 25 − 6 = 19"},{"q":"x + 1/x = 3일 때 x² + 1/x²의 값은?","a":"7","s":"(x + 1/x)² = x² + 2 + 1/x² = 9 이므로 x² + 1/x² = 9 − 2 = 7"}]'::jsonb),
 ('22222222-2222-4222-8222-222222222202','c2','로그의 성질',
E'log_a M + log_a N = log_a (MN) (M>0, N>0, a>0, a≠1)\nlog_a M − log_a N = log_a (M/N)\nlog_a M^k = k · log_a M\n\n밑의 변환: log_a b = log_c b / log_c a\nlog_a b = 1 / log_b a',
'[{"q":"log₂12 − log₂3의 값은?","a":"2","s":"log₂(12 ÷ 3) = log₂4 = 2"},{"q":"log₃2 = a일 때 log₃18을 a로 나타내면?","a":"a + 2","s":"log₃18 = log₃(9 · 2) = log₃9 + log₃2 = 2 + a"}]'::jsonb),
 ('22222222-2222-4222-8222-222222222203','c3','정적분의 정의와 성질',
E'닫힌구간 [a, b]에서 연속인 f(x)의 정적분은 곡선과 x축 사이 넓이의 부호 있는 합\n\n∫ₐᵃ f(x) dx = 0, ∫ₐᵇ f(x) dx = −∫ᵦᵃ f(x) dx\n∫ₐᵇ {f(x)+g(x)} dx = ∫ₐᵇ f(x) dx + ∫ₐᵇ g(x) dx\n∫ₐᵇ f(x) dx = ∫ₐᶜ f(x) dx + ∫꜀ᵇ f(x) dx',
'[{"q":"∫₁³ (2x + 1) dx의 값은?","a":"10","s":"[x² + x]₁³ = (9+3) − (1+1) = 12 − 2 = 10"},{"q":"∫₀² (3x² − 2x) dx의 값은?","a":"4","s":"[x³ − x²]₀² = (8−4) − 0 = 4"}]'::jsonb)
on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['sr_classes','sr_students','sr_homeworks','sr_hw_checks','sr_reviews','sr_rev_checks','sr_study_logs','sr_messages','sr_push_subs','sr_push_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'sr_anon_all_'||t, t);
    execute format('create policy %I on public.%I for all to anon, authenticated using (true) with check (true)', 'sr_anon_all_'||t, t);
    execute format('grant all on public.%I to anon, authenticated', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; when undefined_object then null;
    end;
  end loop;
end $$;

-- ===== v1.3 Storage: 복습 자료 버킷 sr-review-files =====
-- public 버킷 → 공개 URL(/storage/v1/object/public/sr-review-files/...)로 누구나 조회 가능
-- 파일 크기 한도 50MB(52428800), mime 제한 없음(앱에서 PDF·이미지만 거부)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sr-review-files', 'sr-review-files', true, 52428800, null)
on conflict (id) do update set public = true, file_size_limit = 52428800, allowed_mime_types = null;

-- sr_ 테이블과 같은 데모 수준(anon 전체 허용)으로 이 버킷의 객체만 허용
drop policy if exists "sr_review_files_anon_all" on storage.objects;
create policy "sr_review_files_anon_all" on storage.objects
  for all to anon, authenticated
  using (bucket_id = 'sr-review-files')
  with check (bucket_id = 'sr-review-files');

notify pgrst, 'reload schema';

select
  (select count(*) from public.sr_classes) as classes,
  (select count(*) from public.sr_students) as students,
  (select count(*) from public.sr_homeworks) as homeworks,
  (select count(*) from public.sr_reviews) as reviews,
  (select count(*) from pg_policies where tablename like 'sr\_%') as sr_policies,
  (select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename like 'sr\_%') as sr_realtime;
