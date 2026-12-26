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
| `index.html` | 플랫폼 허브 — 학생/선생님 앱 진입, 오늘 수업·반별 숙제·복습·공지 요약 |
| `student.html` | 학생 앱 — 이름 + 개인 4자리 PIN 입장(명단에 있으면 첫 접속 때 PIN 설정, 미등록은 반 선택 후 PIN 설정·가입), 숙제·일정 체크, 어제 복습(정답·풀이 토글), 집중 타이머(25·50·10·직접), 질문·지각/결석·메시지 톡, 선생님께 전화/문자 |
| `teacher.html` | 선생님 앱 — PIN 1212 / 원터치 입장, 학생·반 관리(반 추가·반 삭제, 학생별 `PIN 설정됨`/`미설정` 배지·`PIN 초기화`), 숙제·일정 등록·삭제 및 학생별 완료 현황, 수업 복습 등록 및 복습 완료 현황, 학생별 학습시간 집계, 공지 등록 및 학생 메시지 답글·확인 |
| `common.js` | Supabase REST fetch, 자동 polling(5초), 4자리 PIN 해시 `hashPin(name, pin)`(Web Crypto SHA-256), 오류 진단 `window.__SR_ERRORS`, `esc()` |
| `style.css` | 모던 화이트(#FFFFFF·#F6F7F9·#191F28) + 블루 포인트, 모바일 퍼스트, 44px 이상 터치 영역 |
| `assets/logo.png` | 작심4일 수학공부방 로고(사용자 제공 이미지의 로고 영역만 크롭, 160×99) — 헤더 브랜드·파비콘 |
| `schema.sql` | Supabase SQL Editor 에서 1회 실행하는 스키마·RLS·Realtime·초기 시드 |

## Supabase 테이블 (`sr_` 접두사)
- `sr_classes` — 반 (id, name, schedule, days: text[] 수업 요일, sort) · 반 추가는 `id = c_ + 타임스탬프`, 이름 중복 검사, `days`에 고른 요일 배열 저장(플랫폼 '오늘 수업' 자동 표시) · 학생이 있는 반은 삭제 차단, 빈 반은 확인 버튼을 한 번 더 눌러 삭제(숙제·일정·복습은 cascade로 함께 삭제, 해당 반 공지도 정리)
- `sr_students` — 학생 (name, class_id, pin_hash) · `unique(name, class_id)` · 두 반 소속이면 두 줄 · `pin_hash`는 `SHA-256(이름|PIN)` hex, null이면 첫 접속 때 학생이 4자리 PIN을 만들어 같은 이름의 모든 반 행에 일괄 저장(선생님 앱의 `PIN 초기화`는 이 값을 null로 되돌림)
- `sr_homeworks` — 숙제·일정 (class_id, kind: homework|event, title, detail, due)
- `sr_hw_checks` — 숙제 완료 체크 (hw_id, student_name) · `unique(hw_id, student_name)`
- `sr_reviews` — 어제 수업 복습 (class_id, unit, summary, quiz: jsonb `[{q,a,s}]`)
- `sr_rev_checks` — 복습 완료 체크 (review_id, student_name) · `unique(review_id, student_name)`
- `sr_study_logs` — 학습시간 기록 (student_name, class_id, minutes, label, ended_at)
- `sr_messages` — 질문·지각·결석·메시지·공지 (class_id, student_name, role: student|teacher, kind: question|late|absent|message|notice, body, reply, replied)

RLS 는 데모용으로 anon 전체 허용 정책(`sr_anon_all_*`)이며, 운영 시에는 역할별로 좁혀야 합니다.
Realtime publication 에 8개 테이블이 등록되어 있고, 앱은 5초 polling 으로 동기화합니다.

## 초기 시드
- 반 3개: `예비고1 화토`(화·토 19:00), `예비고3 화토(수능)`(화·토 수능), `예비고3 일(미적2)`(일요일 미적2)
- 학생 11행: 예비고1 화토 — 김지아·정서희·서형준 / 예비고3 화토(수능) — 이세혁·이윤후·박형곤 / 예비고3 일(미적2) — 이세혁·이윤후·박형곤·손지명·김도원
- 숙제 3건 + 일정 3건, 어제 수업 복습 3건(반별 1건, 확인문제 2개씩)

## 다시 배포하기
```bash
cd web/study-room && git add -A && git commit -m "..." && git push origin main
```
GitHub Pages: `main` 브랜치 루트 → https://sehoon303-se.github.io/study-room/
