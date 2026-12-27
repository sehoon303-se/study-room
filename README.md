# 작심4일 수학공부방 — 3종 웹앱 (플랫폼 · 학생 · 선생님)

GitHub Pages + Supabase(PostgREST polling 5초)로 동작하는 수학공부방용 웹앱 3종입니다.
리보카(`sehoon303-se/stroller-care`)와 같은 구조이고, Supabase 프로젝트 `aliwmffcigzsqixtskpe` 에
`sr_` 접두사 테이블만 추가로 사용합니다. (기존 stroller-care 테이블은 건드리지 않습니다.)

- 라이브: https://sehoon303-se.github.io/study-room/
  - 플랫폼(허브): `index.html`
  - 학생 앱: `student.html`
  - 선생님 앱: `teacher.html`

## 개인정보 원칙
- 화면 타이틀·상단 헤더는 `작심4일 수학공부방`(플랫폼·학생·선생님)이며, 로고는 `assets/logo.png`(2026-12-26 사용자 요청으로 넣음).
- 공부방 주소는 화면 어디에도 넣지 않습니다.
- 학생·학부모 전화번호 컬럼이 없습니다. 이름과 소속 반만 저장합니다.
- 학생 비밀번호는 개인 4자리 PIN이며, 서버에는 `SHA-256(이름|PIN)` 해시(`sr_students.pin_hash`)만 저장합니다. 평문 PIN은 저장되지 않습니다.
- 선생님 연락처(`010-8858-0399`)만 학생 화면의 `선생님께 연락하기`(tel/sms)에 연결합니다.

## 파일
| 파일 | 설명 |
|---|---|
| `index.html` | 플랫폼 허브 — 학생/선생님 앱 진입, 오늘 수업·반별 숙제·복습·공지 요약, **학생 앱 PWA 설치 안내·`📲 앱 설치하기` 버튼(`beforeinstallprompt`)** |
| `student.html` | 학생 앱 — 이름 + 개인 4자리 PIN 입장(명단에 있으면 첫 접속 때 PIN 설정, 미등록은 반 선택 후 PIN 설정·가입), 숙제·일정 체크, 어제 복습(PDF·사진 자료 보기·다운로드, 옛 글 자료의 확인문제 정답·풀이 토글), **폰 알림 켜기(설치된 앱 standalone에서만 — 일반 브라우저 탭에서는 ‘홈 화면에 앱을 설치하고, 설치된 앱을 열어야 알림을 켤 수 있어요’ 안내 + `📲 앱 설치하기` 버튼)**, 집중 타이머(25·50·10·직접), 질문·지각/결석·메시지 톡, 선생님께 전화/문자 |
| `teacher.html` | 선생님 앱 — PIN 1212 / 원터치 입장, 학생·반 관리(반 추가·반 삭제, 수업 요일·**요일별 수업 시작 시각 `day_times` · 요일별 수업 과정 `day_subjects`** 입력·전체 요일에 복사, 학생별 `PIN 설정됨`/`PIN 미설정` · **`🔔 알림 켜짐`/`🔔 알림 꺼짐` 배지**·반 요약 `PIN 등록 N명 · 알림 켜짐 N명`·`PIN 초기화`), 숙제·일정 등록·삭제 및 학생별 완료 현황(반별 숙제 현황 카드에 누가 했는지/미완료 누구인지 표시), 수복습 자료(PDF·사진) 등록 및 복습 완료 현황, 학생별 학습시간 집계, 공지 등록 및 학생 메시지 답글·확인 |
| `sw.js` | 서비스 워커(`SW_VERSION = '20261227d'`) — 웹 푸시 수신(`push`), 알림 클릭 시 학생 앱 열기·이미 열린 학생 앱은 해당 탭(`student.html?tab=…`)으로 이동(`notificationclick` + `postMessage`), 같은 출처 GET 통과용 `fetch`(캐시 없음 — 늘 네트워크 최신 화면) |
| `manifest.webmanifest` | PWA 매니페스트 — 홈 화면에 추가(설치), `id: student.html` · `start_url: student.html` · `display: standalone` · 아이콘 192/512(`assets/icon-192.png`·`icon-512.png`, 실제 192×192·512×512) |
| `common.js` | Supabase REST fetch, 자동 polling(5초), 4자리 PIN 해시 `hashPin(name, pin)`(Web Crypto SHA-256), 복습 자료 Storage `uploadFile`·`removeFile`·`publicUrl`·`filesOf`·`fileCardHtml`, VAPID 공개키 `VAPID_PUBLIC_KEY`, 오류 진단 `window.__SR_ERRORS`, `esc()`, 수업 시간·과정 도우미 `daysOf`·`dayTimesOf`·`daySubjectsOf`·`classTimeFor(c, 요일)`·`classSubjectFor(c, 요일)`·`hasClassOn`·`buildSchedule(days, dayTimes, daySubjects)`·`reminderLabel` |
| `style.css` | 모던 화이트(#FFFFFF·#F6F7F9·#191F28) + 블루 포인트, 모바일 퍼스트, 44px 이상 터치 영역 |
| `assets/logo.png` | 작심4일 수학공부방 로고(사용자 제공 이미지의 로고 영역만 크롭, 160×99) — 헤더 브랜드·파비콘 |
| `assets/icon-192.png` · `assets/icon-512.png` | PWA·알림 아이콘(로고를 흰 바탕 정사각형에 담은 것) |
| `schema.sql` | Supabase SQL Editor 에서 1회 실행하는 스키마·RLS·Realtime·초기 시드 |

## Supabase 테이블 (`sr_` 접두사)
- `sr_classes` — 반 (id, name, schedule, days: text[] 수업 요일, time: `HH:MM` 대표 시작 시각, day_times: jsonb 요일별 시작 시각 `{"화":"19:00","토":"14:00"}`, day_subjects: jsonb 요일별 수업 과정 `{"월":"중3 과정","수":"중3 과정","금":"고등 선행"}`, sort) · 반 추가는 `id = c_ + 타임스탬프`, 이름 중복 검사, `days`에 고른 요일 배열 저장(플랫폼 '오늘 수업' 자동 표시) · 선생님 앱에서 요일을 고르면 그 요일별로 시작 시각(선택)과 수업 과정 이름(선택 · 비워도 됨)을 넣을 수 있고, 저장할 때 `day_times`·`day_subjects`·`time`(첫 번째 시각)·`schedule`(시각·과정이 같은 요일끼리 묶어 `화·토 19:00`, 다르면 `화 19:00 · 토 14:00`, 과정이 있으면 `월·수 18:30 (중3 과정) · 금 18:30 (고등 선행)`, 시각·과정이 없으면 `화·토 수업`)을 함께 자동 생성 · 오늘 수업 시각과 수업 30분 전 푸시는 `day_times[오늘요일]` 우선, `day_times`가 통째로 빈 옛 반만 `time`·`schedule` 문구로 대체(`day_times`에 있는 요일이라도 그 요일이 비어 있으면 그 날은 알림 없음) · 오늘 요일의 수업 과정(`day_subjects[요일]`)은 학생 앱 헤더(`오늘(월) 18:30 · 중3 과정`)·플랫폼 ‘오늘 수업’ 배지·수업 30분 전 푸시 문구(`오늘은 고등 선행`)에 보여 주고, 비어 있는 요일·옛 반은 과정 없이 기존 그대로 · 학생이 있는 반은 삭제 차단, 빈 반은 확인 버튼을 한 번 더 눌러 삭제(숙제·일정·복습은 cascade로 함께 삭제, 해당 반 공지도 정리)
- `sr_students` — 학생 (name, class_id, pin_hash) · `unique(name, class_id)` · 두 반 소속이면 두 줄 · `pin_hash`는 `SHA-256(이름|PIN)` hex, null이면 첫 접속 때 학생이 4자리 PIN을 만들어 같은 이름의 모든 반 행에 일괄 저장(선생님 앱의 `PIN 초기화`는 이 값을 null로 되돌림)
- `sr_homeworks` — 숙제·일정 (class_id, kind: homework|event, title, detail, due)
- `sr_hw_checks` — 숙제 완료 체크 (hw_id, student_name) · `unique(hw_id, student_name)`
- `sr_reviews` — 어제 수업 복습 자료 (class_id, unit: 자료 제목, files: jsonb `[{name,path,size,type}]` → Storage 버킷 `sr-review-files`) · 옛 행 호환으로 `summary`·`quiz` 컬럼은 남겨 둠(새 등록은 빈 값)
- `sr_rev_checks` — 복습 완료 체크 (review_id, student_name) · `unique(review_id, student_name)`
- `sr_study_logs` — 학습시간 기록 (student_name, class_id, minutes, label, ended_at)
- `sr_messages` — 질문·지각·결석·메시지·공지 (class_id, student_name, role: student|teacher, kind: question|late|absent|message|notice, body, reply, replied)
- `sr_push_subs` — 학생 폰 웹 푸시 구독 (student_name, class_id, endpoint, subscription jsonb{p256dh,auth,endpoint, sr_installed:true}) · `unique(student_name, endpoint)` · **설치된 앱(standalone)에서만 등록**(student.html의 `togglePush()`·`savePushSub()`가 `isStandalone()` 검사)
- `sr_push_log` — 푸시 발송 기록·중복 방지 (event_key unique, kind: review|homework|notice|class30, ref_id, class_id, student_name, title, result)

### 복습 자료 파일 Storage
- 버킷 `sr-review-files` (public · 파일당 50MB · mime 제한 없음). 정책 `sr_review_files_anon_all`(anon·authenticated 전체 허용 — `sr_` 테이블과 같은 데모 수준).
- 앱은 `POST /storage/v1/object/sr-review-files/<path>` 로 올리고, 공개 URL(`/storage/v1/object/public/sr-review-files/<path>`, 다운로드는 `?download=파일명`)로 보고, 행을 삭제할 때 `DELETE /storage/v1/object/sr-review-files/<path>` 로 파일도 지운다. 앱은 PDF·이미지만 받는다.

### 웹 푸시 (학생 폰 알림) — 앱 설치 + 이름·PIN 등록 학생에게만
- **앞단(앱)**: `student.html`의 `renderPush()`·`togglePush()`·`savePushSub()` 모두 `isStandalone()`(display-mode: standalone 또는 navigator.standalone)을 검사한다. **설치된 앱에서만** ‘어제 복습’ 탭의 **폰 알림 켜기** 버튼이 보이고 구독(`sr_push_subs`)을 저장한다. 일반 브라우저 탭에서는 버튼 대신 “홈 화면에 앱을 설치하고, 설치된 앱을 열어야 알림을 켤 수 있어요” 안내와 `📲 앱 설치하기` 버튼(Android/Chrome의 `beforeinstallprompt`가 잡혔을 때만)을 보여 주고, 입장 화면에도 같은 설치 안내를 둔다. iOS 는 사파리 공유 → ‘홈 화면에 추가’로 설치한 뒤 그 앱에서만 알림을 켤 수 있다(iOS 16.4+).
- **뒷단(발송)**: `scripts/study-room-push/push_sender.py`(이 저장소 밖 · VAPID 비밀키 `vapid.json` 도 거기에만 있음)는 `sr_students.pin_hash`가 비어 있지 않은 학생에게만 보낸다(같은 이름의 반 행 중 하나라도 있으면 등록). PIN 미등록 학생·선생님 앱에서 PIN을 초기화한 학생은 구독이 남아 있어도 보내지 않고 출력 JSON의 `no_pin`에 기록한다(구독이 없으면 `no_sub`). `--test` 시험 발송에도 같은 필터를 적용한다.
- 5분마다 돌리면 새 복습 자료·숙제·공지 알림과 수업 30분 전 알림(그 날 요일의 `day_times` 시각 기준 · `day_subjects[요일]` 과정이 있으면 `오늘은 고등 선행` 문구 추가)을 처리한다. 알림을 누르면 `student.html?tab=…`로 이동(이미 열려 있으면 그 탭으로 이동)한다.
- 선생님 앱 학생 목록에는 학생별 `PIN 설정됨/미설정`과 `🔔 알림 켜짐/꺼짐`(구독은 있으나 PIN 미등록이면 `구독 있음 · PIN 미등록`)이 보이고, 반 제목에 `PIN 등록 N명 · 알림 켜짐 N명`을 요약한다.

RLS 는 데모용으로 anon 전체 허용 정책(`sr_anon_all_*`)이며, 운영 시에는 역할별로 좁혀야 합니다.
Realtime publication 에 8개 테이블이 등록되어 있고, 앱은 5초 polling 으로 동기화합니다.(`sr_push_subs`·`sr_push_log` 는 해당 없음)

## 초기 시드
- 반 3개: `예비고1 화토`(화·토 19:00), `예비고3 화토(수능)`(화·토 수능), `예비고3 일(미적2)`(일요일 미적2)
- 학생 11행: 예비고1 화토 — 김지아·정서희·서형준 / 예비고3 화토(수능) — 이세혁·이윤후·박형곤 / 예비고3 일(미적2) — 이세혁·이윤후·박형곤·손지명·김도원
- 숙제 3건 + 일정 3건, 어제 수업 복습 3건(반별 1건, 확인문제 2개씩 · 옛 글 형식)

## 다시 배포하기
```bash
cd web/study-room && git add -A && git commit -m "..." && git push origin main
```
GitHub Pages: `main` 브랜치 루트 → https://sehoon303-se.github.io/study-room/
