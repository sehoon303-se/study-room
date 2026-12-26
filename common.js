/* =====================================================================
   study-room · 수학공부방 3종 웹앱 공용 모듈 (플랫폼·학생·선생님)
   - Supabase REST(PostgREST)를 fetch로 직접 호출 (CDN 없이 동작)
   - 5초 자동 polling 으로 다른 기기에서 바뀐 내용을 반영
   - 공개(publishable/anon) 키만 사용 · service_role 키 없음
   - 진단용: 페이지 오류를 window.__SR_ERRORS 에 모읍니다.
   ===================================================================== */
window.__SR_ERRORS = window.__SR_ERRORS || [];
window.addEventListener('error', function (e) {
  try { window.__SR_ERRORS.push(String(e.message || e.type) + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0)); } catch (x) { }
});
window.addEventListener('unhandledrejection', function (e) {
  try { window.__SR_ERRORS.push('promise: ' + ((e.reason && (e.reason.message || e.reason)) || 'unknown')); } catch (x) { }
});

window.SR = (function () {
  const SB_URL = 'https://aliwmffcigzsqixtskpe.supabase.co';
  const KEY_PUB = 'sb_publishable_bZRQsZW-37LByNVpvUTHUQ_FEMNEWAI';
  const KEY_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFsaXdtZmZjaWd6c3FpeHRza3BlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5NzU2ODgsImV4cCI6MjExMjU1MTY4OH0.kR6Vcf1hUdZCVUAk2tnc6BtDIxl5XeVLZhob4TN39FU';
  const TABLES = ['sr_classes', 'sr_students', 'sr_homeworks', 'sr_hw_checks', 'sr_reviews', 'sr_rev_checks', 'sr_study_logs', 'sr_messages'];
  const TEACHER_PHONE = '+821088580399';
  const TEACHER_PHONE_SHOW = '010-8858-0399';
  const TEACHER_PIN = '1212';
  /* 웹 푸시 VAPID 공개키 (비밀키는 앱에 넣지 않고 작업 공간 scripts/study-room-push/vapid.json 에만 둔다) */
  const VAPID_PUBLIC_KEY = 'BGx8_CRcadRnjV26wPAdCD72YAmntKj8g29mLCfhhOFW0EyD3WVekayyvGM03s9AZ8Ujyza6q_5okXAxJMhdfwU';
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const st = { key: null, lastOk: 0, lastErr: '' };

  /* ---------- 유틸 ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const nowISO = () => new Date().toISOString();
  const pad2 = n => String(n).padStart(2, '0');
  const eq = v => encodeURIComponent(String(v));
  /* base64url 문자열 → Uint8Array (pushManager.subscribe 의 applicationServerKey 용) */
  function b64ToU8(s) {
    const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));
    const out = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }

  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso); if (isNaN(d.getTime())) return '';
    const now = new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return (d.getHours() < 12 ? '오전 ' : '오후 ') + pad2(d.getHours() % 12 || 12) + ':' + pad2(d.getMinutes());
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }
  function fmtMin(m) {
    m = Math.max(0, Math.round(Number(m) || 0));
    if (m < 60) return m + '분';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + '시간 ' + r + '분' : h + '시간';
  }
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dayKey(iso) { const d = new Date(iso); return isNaN(d.getTime()) ? '' : todayKey(d); }

  /* ---------- 키 선택 (publishable 우선, 실패 시 legacy anon) ---------- */
  async function pickKey() {
    if (st.key) return st.key;
    for (const k of [KEY_PUB, KEY_ANON]) {
      try {
        const r = await fetch(SB_URL + '/rest/v1/sr_classes?select=id&limit=1', { headers: { apikey: k } });
        if (r.ok) { st.key = k; return k; }
      } catch (e) { /* 다음 키 시도 */ }
    }
    st.key = KEY_PUB; return st.key;
  }

  /* ---------- REST ---------- */
  async function rest(path, opts) {
    opts = opts || {};
    await pickKey();
    const headers = Object.assign({ apikey: st.key }, opts.headers || {});
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    let r, txt;
    try {
      r = await fetch(SB_URL + '/rest/v1/' + path, {
        method: opts.method || 'GET', headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
      txt = await r.text();
    } catch (e) {
      st.lastErr = 'net ' + (e && e.message || e);
      window.__SR_ERRORS.push(st.lastErr);
      throw new Error(st.lastErr);
    }
    if (!r.ok) {
      st.lastErr = r.status + ' ' + txt.slice(0, 200);
      window.__SR_ERRORS.push(st.lastErr + ' [' + (opts.method || 'GET') + ' ' + path.slice(0, 60) + ']');
      throw new Error(st.lastErr);
    }
    st.lastOk = Date.now();
    return txt ? JSON.parse(txt) : null;
  }
  const list = (table, order) => rest(table + '?select=*&order=' + encodeURIComponent(order || 'created_at.asc') + '&limit=1000');
  const insert = (table, row) => rest(table + '?select=*', { method: 'POST', body: row, headers: { Prefer: 'return=representation' } }).then(r => r && r[0]);
  /* 같은 (name, class_id) 등 unique 가 겹치면 조용히 무시하고 null 을 돌려줍니다.
     onConflict 예: 'name,class_id' (unique 제약 컬럼을 콤마로) */
  const insertIgnore = (table, row, onConflict) => rest(table + '?select=*' + (onConflict ? '&on_conflict=' + eq(onConflict) : ''), { method: 'POST', body: row, headers: { Prefer: 'resolution=ignore-duplicates,return=representation' } }).then(r => r && r[0] || null);
  const update = (table, id, patch) => rest(table + '?id=eq.' + eq(id) + '&select=*', { method: 'PATCH', body: patch, headers: { Prefer: 'return=representation' } }).then(r => r && r[0]);
  /* query 예: 'name=eq.김지아' — 조건에 맞는 모든 행을 한 번에 고칩니다. 수정된 행 배열을 돌려줍니다. */
  const updateBy = (table, query, patch) => rest(table + '?' + query + '&select=*', { method: 'PATCH', body: patch, headers: { Prefer: 'return=representation' } }).then(r => r || []);
  const remove = (table, id) => rest(table + '?id=eq.' + eq(id), { method: 'DELETE' });
  const removeBy = (table, query) => rest(table + '?' + query, { method: 'DELETE' });

  /* ---------- 복습 자료 파일 Storage (버킷 sr-review-files · public) ----------
     PDF 와 이미지(jpg·png·webp·heic 등)만 허용, 파일당 최대 50MB.
     업로드: POST /storage/v1/object/sr-review-files/<path> (본문=파일 원본)
     공개 URL: /storage/v1/object/public/sr-review-files/<path>[?download=파일명]
     삭제: DELETE /storage/v1/object/sr-review-files/<path> */
  const REVIEW_BUCKET = 'sr-review-files';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const FILE_EXT = /\.(pdf|png|jpe?g|webp|gif|heic|heif|bmp)$/i;
  const FILE_MIME = /^(application\/pdf|image\/[a-z0-9.+-]+)$/i;

  function fileKind(f) {
    const type = String((f && f.type) || '').toLowerCase();
    const name = String((f && f.name) || '');
    if (type === 'application/pdf' || (/\.pdf$/i.test(name) && type.indexOf('image/') !== 0)) return 'pdf';
    if (type.indexOf('image/') === 0 || FILE_EXT.test(name)) return 'image';
    return '';
  }
  function fileOk(f) {
    const type = String((f && f.type) || '').toLowerCase();
    return FILE_MIME.test(type) || FILE_EXT.test(String((f && f.name) || ''));
  }
  function fmtSize(b) {
    b = Number(b) || 0;
    if (b < 1024) return b + 'B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + 'KB';
    return (b / 1024 / 1024).toFixed(1) + 'MB';
  }
  function safeFileName(name) {
    const n = String(name || 'file').normalize('NFC').replace(/[\\/:*?"<>|#%\s]+/g, '_').replace(/_+/g, '_').slice(-80);
    return n || 'file';
  }
  function encPath(p) { return String(p).split('/').map(eq).join('/'); }
  function publicUrl(path, downloadName) {
    const u = SB_URL + '/storage/v1/object/public/' + REVIEW_BUCKET + '/' + encPath(path);
    return downloadName ? u + '?download=' + eq(downloadName) : u;
  }
  async function uploadFile(file) {
    if (!file) throw new Error('파일이 비어 있어요.');
    if (!fileOk(file)) throw new Error('PDF나 이미지 파일만 올릴 수 있어요: ' + (file.name || ''));
    if (file.size > MAX_FILE_BYTES) throw new Error('파일이 너무 커요(최대 50MB): ' + file.name);
    await pickKey();
    const path = todayKey() + '/' + uid('f') + '_' + safeFileName(file.name);
    const type = file.type || (fileKind(file) === 'pdf' ? 'application/pdf' : 'application/octet-stream');
    let r, txt;
    try {
      r = await fetch(SB_URL + '/storage/v1/object/' + REVIEW_BUCKET + '/' + encPath(path), {
        method: 'POST',
        headers: { apikey: st.key, Authorization: 'Bearer ' + st.key, 'Content-Type': type, 'cache-control': '3600' },
        body: file
      });
      txt = await r.text();
    } catch (e) {
      st.lastErr = 'net ' + (e && e.message || e);
      window.__SR_ERRORS.push(st.lastErr);
      throw new Error('네트워크 오류로 파일을 올리지 못했어요: ' + file.name);
    }
    if (!r.ok) {
      st.lastErr = r.status + ' ' + txt.slice(0, 200);
      window.__SR_ERRORS.push(st.lastErr + ' [UPLOAD ' + path.slice(0, 60) + ']');
      let detail = '';
      try { detail = JSON.parse(txt).message || ''; } catch (e) { }
      throw new Error('파일을 올리지 못했어요(' + r.status + (detail ? ' ' + detail : '') + '): ' + file.name);
    }
    st.lastOk = Date.now();
    return { name: file.name, path: path, size: file.size, type: type };
  }
  async function removeFile(path) {
    if (!path) return false;
    try {
      await pickKey();
      const r = await fetch(SB_URL + '/storage/v1/object/' + REVIEW_BUCKET + '/' + encPath(path), {
        method: 'DELETE', headers: { apikey: st.key, Authorization: 'Bearer ' + st.key }
      });
      return r.ok;
    } catch (e) { return false; }
  }
  /* sr_reviews.files 는 [{name, path, size, type}] 또는 JSON 문자열 — 항상 배열로 돌려줍니다. */
  function filesOf(r) {
    let f = r && r.files;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { f = []; } }
    return Array.isArray(f) ? f.filter(x => x && x.path) : [];
  }
  /* 복습 자료 파일 한 개 보기: 이미지는 썸네일(누르면 원본 새 창), PDF 는 아이콘+이름, 아래에 ‘보기’·‘다운로드’. */
  function fileCardHtml(f) {
    if (!f || !f.path) return '';
    const url = publicUrl(f.path), dl = publicUrl(f.path, f.name || 'file');
    const kind = fileKind(f);
    const meta = (kind === 'pdf' ? 'PDF' : '사진') + (f.size ? ' · ' + fmtSize(f.size) : '');
    const head = kind === 'image'
      ? '<a class="rv-shot" href="' + esc(url) + '" target="_blank" rel="noopener"><img class="rv-thumb" src="' + esc(url) + '" alt="' + esc(f.name || '') + '" loading="lazy"></a>' +
        '<div class="rv-meta small"><b class="rv-name">' + esc(f.name || '') + '</b> <span class="muted">' + esc(meta) + '</span></div>'
      : '<a class="rv-pdf" href="' + esc(url) + '" target="_blank" rel="noopener"><span class="rv-ic">📄</span><span class="grow"><b class="rv-name">' + esc(f.name || '') + '</b><span class="muted small rv-meta-in">' + esc(meta) + '</span></span></a>';
    return '<div class="rv-file">' + head +
      '<div class="row rv-acts"><a class="btn sm line grow" href="' + esc(url) + '" target="_blank" rel="noopener">보기</a><a class="btn sm soft grow" href="' + esc(dl) + '">다운로드</a></div></div>';
  }

  /* ---------- 학생 4자리 PIN 해시 ----------
     평문 PIN 은 DB·네트워크에 남기지 않고 SHA-256(name + '|' + pin) 해시만 저장합니다.
     Web Crypto(https/localhost)에서만 동작하며, 결과는 소문자 hex 64자리입니다. */
  function hexOf(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function hashPin(name, pin) {
    const text = String(name == null ? '' : name).trim() + '|' + String(pin == null ? '' : pin).trim();
    if (!(window.crypto && window.crypto.subtle && window.crypto.subtle.digest)) {
      throw new Error('이 브라우저에서는 PIN 보안 기능을 쓸 수 없어요. 최신 브라우저로 열어 주세요.');
    }
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return hexOf(buf);
  }

  /* ---------- 전체 데이터 일괄 조회 ---------- */
  async function loadAll() {
    /* 정렬은 id 를 두 번째 기준으로 넣어 매번 같은 순서가 오게 합니다(변경 감지용). */
    const res = await Promise.all([
      list('sr_classes', 'sort.asc,id.asc'),
      list('sr_students', 'created_at.asc,id.asc'),
      list('sr_homeworks', 'created_at.desc,id.desc'),
      list('sr_hw_checks', 'created_at.asc,id.asc'),
      list('sr_reviews', 'created_at.desc,id.desc'),
      list('sr_rev_checks', 'created_at.asc,id.asc'),
      list('sr_study_logs', 'ended_at.desc,id.desc'),
      list('sr_messages', 'created_at.desc,id.desc')
    ]);
    return { classes: res[0] || [], students: res[1] || [], homeworks: res[2] || [], hwChecks: res[3] || [], reviews: res[4] || [], revChecks: res[5] || [], logs: res[6] || [], messages: res[7] || [] };
  }

  /* ---------- 자동 polling (기본 5초) ---------- */
  let timerId = null;
  function watch(fn, ms) {
    let busy = false;
    async function run(why) {
      if (busy) return;
      busy = true;
      try { await fn(why); } catch (e) { /* 오류는 __SR_ERRORS 에 쌓임 */ } finally { busy = false; }
    }
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => { if (!document.hidden) run('poll'); }, ms || 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run('visible'); });
    return run;
  }

  /* ---------- 화면 연결 상태 표시 ---------- */
  function conn(el, text) {
    if (!el) return;
    const ok = st.lastErr && (Date.now() - st.lastOk > 12000);
    el.textContent = text || (ok ? '연결이 잠시 끊겨 있어요 — 다시 불러오는 중' : '실시간 연결됨 · 5초마다 새로고침');
    el.className = 'conn' + (ok ? ' bad' : '');
  }

  /* ---------- 브라우저 저장소 ---------- */
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };

  return {
    SB_URL, TABLES, TEACHER_PHONE, TEACHER_PHONE_SHOW, TEACHER_PIN, WEEK, st, VAPID_PUBLIC_KEY, b64ToU8,
    init: pickKey, list, insert, insertIgnore, update, updateBy, remove, removeBy, loadAll, watch, conn, store,
    hashPin, hexOf,
    REVIEW_BUCKET, MAX_FILE_BYTES, fileKind, fileOk, fmtSize, uploadFile, removeFile, publicUrl, filesOf, fileCardHtml,
    esc, uid, nowISO, pad2, eq, fmtTime, fmtMin, todayKey, dayKey, lastError: () => st.lastErr
  };
})();
