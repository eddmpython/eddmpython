/**
 * 운영장. eddmpython.com/admin.
 *
 * 모든 강의를 여기서 배선한다. 강의방을 만들고, 이름과 주소를 옮기고, 비밀번호를 걸고,
 * 어느 카테고리를 수강생에게 열지 고르고, 다 끝난 방을 지운다.
 *
 * **운영장이 위고 강의방은 그 아래 하나다.** 한때 이 코드가 강의장 파일 안에 있었고 주소도
 * 그 아래였다. 그러면 강의방이 하나뿐인 것을 전제한 배선이 되고, 다음 고객의 강의를 앞
 * 고객의 주소 아래에 넣게 된다.
 *
 * 한때 이 화면이 운영자 노트북에서만 돌았다. 토큰을 브라우저에 안 내리려는 설계였는데,
 * 대가로 운영자가 노트북 앞에 앉아 콘솔을 띄워야 강의장을 열 수 있었다. 이제 화면은 서버에
 * 있고 비밀번호로 들어온다. 토큰은 여전히 브라우저로 내려가지 않는다. 내려가는 것은 이
 * 경로에서만 쓰이는 서명된 세션 쿠키다.
 */
import { call } from "./rooms";
import { course } from "./course";
import { checkToken, clearCookie, cookie, hmac, issueToken, readCookie, safeEqual } from "./auth";
import { header, page } from "./shell";
import { DESIGN } from "./src/design";
import type { Env } from "./env";
import { taxlyDownload } from "./taxlyDownload";
import { ADMIN_NAV_STYLE, adminNav, handleStudents } from "./students";
import { esc } from "./classroom-render";

/** 운영자 쿠키. 수강생 쿠키와 이름도 경로도 겹치지 않는다. */
const ADMIN_COOKIE = "eddm_admin";
const ADMIN_PATH = "/admin";
/** 세션 토큰이 자기가 어디에 쓰이는지 밝히는 값. 방 세션은 방 이름을 쓴다. */
const SUBJECT = "admin";

/** 메일의 질문 링크만 로그인 뒤 복원한다. 임의 경로나 작업 API로 이동시키지 않는다. */
export function questionReturnTo(value: unknown): string {
  const fallback = "/admin/students";
  if (typeof value !== "string" || value.length > 2000 || /[\\\u0000-\u0020\u007f]/.test(value)
    || !/^\/admin\/students\/questions(?:\?|$)/.test(value)) return fallback;
  try {
    const target = new URL(value, "https://admin.invalid");
    if (target.origin !== "https://admin.invalid" || target.pathname !== "/admin/students/questions" || target.hash
      || [...target.searchParams.keys()].some(key => key !== "thread") || target.searchParams.getAll("thread").length > 1) return fallback;
    const thread = target.searchParams.get("thread");
    if (thread !== null && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(thread)) return fallback;
    return target.pathname + (thread ? `?thread=${thread}` : "");
  } catch { return fallback; }
}

/**
 * 운영장이 저장소에 넘길 수 있는 동작. 여기 없는 것은 로그인해도 안 넘긴다.
 *
 * 예전에는 받은 몸통을 그대로 넘겼다. 그래서 `signKey` 도 넘어갔다. 그 열쇠가 나가면
 * **모든 방의 세션 쿠키를 조용히 위조**할 수 있고, 열쇠는 한 번 만들면 바뀌지 않으므로
 * 비밀번호를 아무리 바꿔도 소용이 없다. 방을 만들고 지우는 것은 화면에 보이지만 이것은
 * 안 보인다. 새는 날을 전제로 좁혀 둔다.
 */
const ADMIN_ACTIONS = new Set([
  "list",
  "create",
  "remove",
  "rename",
  "password",
  "open",
  "toggle",
  "unlock",
  "adminRotate",
]);

/**
 * 운영장 화면 CSS.
 *
 * 색을 여기서 적지 않는다. `src/design.ts` 의 DESIGN이 정본이고 shell.ts가 변수를 깔아
 * 두었다. `scripts/check-brand.mjs` 가 이 파일에 hex 가 나타나면 배포를 막는다.
 */
const ADMIN_STYLE = `
.adm { --adm-control-h:2.25rem; }
/* 수강자 관리·질문함·과정 소개와 같은 폭과 메뉴를 써서 메뉴를 옮겨 다녀도 화면이 흔들리지 않는다 */
.wrap.wide:has(.adm) { width:min(100% - 3rem,84rem); max-width:none; padding-inline:0; }
.adm .admin-nav { margin:1rem 0 .5rem; gap:1.2rem; font-size:1rem; }
.adm .cats a, .adm .note a { color:var(--eddm-accent); }
/* 조종 화면 머리. 현재 화면 이름과 나가기를 같은 줄에 둔다 */
.adm-top { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin:0; }
.adm-top form { margin:0; }
.adm-top button { padding:.4rem .8rem; font-size:.85rem; border-color:var(--eddm-line-base);
  background:var(--eddm-raise); color:var(--eddm-text-muted); }
.adm-top button:hover { background:var(--eddm-hover); color:var(--eddm-ivory); }
.adm-title { margin:0; font-size:clamp(1.65rem,4vw,2.15rem); line-height:1.2; letter-spacing:-.035em; }
.adm-desc { margin:.45rem 0 0; color:var(--eddm-text-muted); font-size:.92rem; }
.adm input, .adm select { height:var(--adm-control-h); padding:.45rem .7rem; border-radius:.5rem; border:1px solid var(--eddm-line-strong);
  background:var(--eddm-raise); color:inherit; font-size:.92rem; font-family:inherit; min-width:0; }
.adm button { height:var(--adm-control-h); min-height:var(--adm-control-h); padding:.4rem .72rem; font-size:.84rem; white-space:nowrap; }
.adm input::placeholder { color:var(--eddm-text-faint); }
.row { display:flex; gap:.5rem; flex-wrap:wrap; align-items:center; margin-top:.85rem; }
.adm .go { border-color:var(--eddm-accent-line); background:var(--eddm-accent-bg); color:var(--eddm-accent); }
.adm .danger { border-color:var(--eddm-danger-line); background:transparent; color:var(--eddm-danger); }
.adm .danger:hover { background:var(--eddm-danger-line); }
.note { color:var(--eddm-text-dim); font-size:.85rem; margin:.4rem 0 0; }
.err { color:var(--eddm-danger); font-size:.9rem; min-height:1.4em; margin:1rem 0 0; }
.warn { display:flex; align-items:center; gap:.6rem; padding:.75rem 1rem; margin:1.25rem 0 0;
  border:1px solid var(--eddm-danger-line); border-radius:.7rem; background:var(--eddm-raise);
  font-size:.9rem; color:var(--eddm-text); }
.warn[hidden] { display:none; }
.warn svg { flex:0 0 auto; color:var(--eddm-danger); }
.warn b { color:var(--eddm-danger); font-weight:600; }
.new { border:1px solid var(--eddm-line-base); border-radius:.8rem; padding:1rem 1.15rem;
  background:var(--eddm-raise); }
.section-head { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; flex-wrap:wrap; }
.section-head h2 { margin:0; font-size:1.05rem; font-weight:600; letter-spacing:-.015em; }
.section-head p { margin:0; color:var(--eddm-text-muted); font-size:.85rem; }
.new form { display:grid; grid-template-columns:minmax(10rem,1fr) minmax(12rem,1.25fr) minmax(10rem,1fr) auto;
  gap:.75rem; align-items:end; margin-top:1rem; }
.field { display:grid; gap:.35rem; min-width:0; color:var(--eddm-text-muted); font-size:.78rem; }
.field input { width:100%; color:var(--eddm-ivory); }
.url-input { display:grid; grid-template-columns:auto minmax(7rem,1fr); align-items:center; border:1px solid var(--eddm-line-strong);
  height:var(--adm-control-h); border-radius:.5rem; background:var(--eddm-raise); overflow:hidden; }
.url-input span { padding:0 0 0 .75rem; color:var(--eddm-text-faint); font-family:${DESIGN.font.mono};
  font-size:.78rem; white-space:nowrap; }
.url-input input { height:100%; border:0; border-radius:0; background:transparent; }
.rooms-section { margin-top:2rem; }
.rooms-section > h2 { margin:0; font-size:1.05rem; font-weight:600; letter-spacing:-.015em; }
.card { border:1px solid var(--eddm-line-base); border-radius:.8rem; padding:1rem 1.15rem;
  margin:1rem 0 0; background:var(--eddm-raise); }
.head { display:flex; align-items:flex-start; justify-content:space-between; gap:.75rem; }
.head-main { flex:1 1 20rem; min-width:0; }
.head h3 { margin:0; font-size:1.12rem; font-weight:600; letter-spacing:-.015em; }
.head-actions { display:flex; align-items:center; justify-content:flex-end; gap:.4rem; flex-wrap:wrap; }
.adm .head-action { height:2rem; min-height:2rem; padding:.3rem .62rem; font-size:.78rem; }
.delete-action { display:inline-flex; align-items:center; gap:.3rem; }
.delete-action svg { width:.9rem; height:.9rem; }
.lock-note { flex:0 0 auto; font-size:.72rem; color:var(--eddm-danger); }
.addr-row { display:flex; align-items:center; gap:.25rem; min-width:0; margin-top:.2rem; }
.addr { min-width:0; font-family:${DESIGN.font.mono}; font-size:.78rem; color:var(--eddm-text-muted);
  text-decoration:none; overflow-wrap:anywhere; }
.addr:hover { color:var(--eddm-accent); }
.adm .copy-icon { display:inline-grid; place-items:center; flex:0 0 auto; width:1.8rem; height:1.8rem;
  min-height:1.8rem; padding:.3rem; border-color:transparent; background:transparent; color:var(--eddm-text-muted); }
.copy-icon:hover, .copy-icon[data-copied="1"] { border-color:var(--eddm-line-base); background:var(--eddm-hover); color:var(--eddm-accent); }
.copy-icon svg { width:1rem; height:1rem; }
.room-settings { display:grid; grid-template-columns:minmax(11rem,.9fr) minmax(14rem,1.3fr) auto;
  gap:.55rem; align-items:end; margin-top:.85rem; padding-top:.85rem; border-top:1px solid var(--eddm-line); }
.password-row { display:grid; grid-template-columns:minmax(10rem,1fr) auto; gap:.55rem; align-items:end; margin-top:.6rem; }
.cats { margin-top:.9rem; border-top:1px solid var(--eddm-line); padding-top:.8rem; }
.cats-head { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin-bottom:.35rem; }
.cats-head h4 { margin:0; font-size:.9rem; font-weight:600; }
.cats-head p { margin:0; color:var(--eddm-text-dim); font-size:.8rem; }
.cat { display:flex; align-items:center; gap:.75rem; padding:.55rem .1rem; cursor:pointer;
  border-bottom:1px solid var(--eddm-line); }
.cat:last-child { border-bottom:0; }
.cat:hover { color:var(--eddm-accent); }
.cat > span:first-child { flex:1 1 12rem; font-size:.92rem; }
.cat .num { color:var(--eddm-text-faint); font-size:.8rem; font-variant-numeric:tabular-nums; }
.cat input[type="checkbox"] { width:1.2rem; height:1.2rem; margin:0; accent-color:var(--eddm-ivory); cursor:pointer; }
.sessions { margin-top:2.5rem; padding-top:1.25rem; border-top:1px solid var(--eddm-line); }
@media (max-width:860px) {
  .new form { grid-template-columns:1fr 1fr; }
  .room-settings { grid-template-columns:1fr 1fr; }
  .room-settings .apply { grid-column:1 / -1; }
}
@media (max-width:560px) {
  .adm-top { align-items:stretch; }
  .adm-top form { width:100%; }
  .adm-top form button { width:100%; }
  .new form, .room-settings, .password-row { grid-template-columns:1fr; }
  .room-settings .apply { grid-column:auto; }
  .new .go, .room-settings .apply, .password-row button { width:100%; }
  .head { flex-wrap:wrap; }
  .head-main { flex-basis:100%; }
  .head-actions { justify-content:flex-start; }
}
`;

const ADMIN_SCRIPT = `
(() => {
  let rooms = [];
  let categories = [];
  // 서버가 교안을 못 읽어도 방 조종은 계속된다. 그 사실을 운영자에게 말해 주는 값이다.
  let courseOk = true;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const origin = location.origin;
  const copyIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
  const deleteIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>';

  async function send(body) {
    $("err").textContent = "";
    let res;
    try {
      res = await fetch("/admin/api", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      $("err").textContent = "서버에 닿지 않습니다";
      return null;
    }
    // 세션이 끝나면 조종이 아니라 로그인 화면으로 가야 한다. 조용히 실패하면 운영자는
    // 눌렀는데 아무 일도 안 일어난다고 생각하고 강의 직전에 그것을 붙들고 있게 된다.
    if (res.status === 401) { location.reload(); return null; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { $("err").textContent = data.error ?? "실패했습니다"; return null; }
    rooms = data.rooms ?? [];
    categories = data.categories ?? [];
    courseOk = data.courseOk !== false;
    draw();
    return data;
  }

  function draw() {
    $("cwarn").hidden = courseOk;
    if (!rooms.length) {
      $("rooms").innerHTML = '<p class="note">아직 강의방이 없습니다. 위에서 URL과 비밀번호를 정해 만드세요</p>';
      return;
    }
    $("rooms").innerHTML = rooms.map((r) => {
      const url = origin + "/room/" + r.slug;
      const cats = r.curriculum ? '<a href="/admin/students/' + r.id + '?tab=curriculum">커리큘럼 편집 →</a>' : categories.map((c) => {
        const on = r.unlocked.includes(c.slug);
        return '<label class="cat"><span>' + esc(c.title) +
          ' <span class="num">' + c.posts + "편</span></span>" +
          '<input type="checkbox" data-act="toggle" data-slug="' + r.slug + '" data-cat="' + c.slug + '"' +
          (on ? " checked" : "") + ' aria-label="' + esc(c.title) + ' 커리큘럼 포함"></label>';
      }).join("");
      const left = r.lockedUntil > Date.now() ? Math.ceil((r.lockedUntil - Date.now()) / 60000) : 0;
      return '<article class="card" data-room="' + r.slug + '">' +
        '<div class="head"><div class="head-main"><h3>' + esc(r.title) + "</h3>" +
        '<div class="addr-row"><a class="addr" href="' + url + '" target="_blank" rel="noreferrer">' + esc(url) + "</a>" +
        '<button type="button" class="copy-icon" data-act="copy" data-url="' + url + '" aria-label="강의방 URL 복사" title="URL 복사">' + copyIcon + "</button></div></div>" +
        '<div class="head-actions">' +
        (left ? '<span class="lock-note">로그인 잠김 · ' + left + "분 남음</span>" : "") +
        (!r.open ? '<button class="go head-action" data-act="open" data-slug="' + r.slug + '">입장 허용</button>' : "") +
        (left ? '<button class="head-action" data-act="unlock" data-slug="' + r.slug + '">잠김 풀기</button>' : "") +
        '<button class="danger head-action delete-action" data-act="remove" data-slug="' + r.slug + '">' + deleteIcon + "<span>삭제</span></button></div></div>" +
        '<div class="room-settings">' +
        '<label class="field"><span>강의방 URL</span><span class="url-input"><span>/room/</span>' +
        '<input data-next-slug="' + r.slug + '" value="' + esc(r.slug) + '" aria-label="강의방 URL 이름"></span></label>' +
        '<label class="field"><span>강의방 이름</span><input data-next-title="' + r.slug + '" value="' + esc(r.title) +
        '" aria-label="강의방 이름"></label>' +
        '<button class="apply" data-act="rename" data-slug="' + r.slug + '">URL과 이름 저장</button></div>' +
        '<div class="password-row"><label class="field"><span>수강 비밀번호 변경</span>' +
        '<input type="password" data-pw="' + r.slug + '" placeholder="새 비밀번호" aria-label="새 수강 비밀번호" minlength="4"></label>' +
        '<button data-act="password" data-slug="' + r.slug + '">비밀번호 저장</button></div>' +
        '<section class="cats"><div class="cats-head"><h4>포함할 커리큘럼</h4>' +
        (r.curriculum ? "" : '<p>체크한 커리큘럼만 강의방에 포함됩니다</p>') + "</div>" +
        (cats || '<p class="note">교안 카테고리가 없습니다</p>') + "</section>" +
        "</article>";
    }).join("");

    $("rooms").querySelectorAll("[data-act]").forEach((b) => {
      b.onclick = async () => {
        const act = b.dataset.act;
        const slug = b.dataset.slug;
        if (act === "copy") {
          try {
            await navigator.clipboard.writeText(b.dataset.url);
            b.dataset.copied = "1";
            b.setAttribute("aria-label", "강의방 URL 복사됨");
            b.title = "복사됨";
            setTimeout(() => { b.dataset.copied = "0"; b.setAttribute("aria-label", "강의방 URL 복사"); b.title = "URL 복사"; }, 1200);
          }
          catch { $("err").textContent = "주소를 복사하지 못했습니다. 주소를 직접 눌러 확인하세요"; }
          return;
        }
        if (act === "open") {
          const done = await send({ action: "open", slug, open: true });
          if (done) $("err").textContent = "수강생 입장을 허용했습니다";
          return;
        }
        if (act === "toggle") {
          b.disabled = true;
          const done = await send({ action: "toggle", slug, category: b.dataset.cat });
          if (!done) draw();
          return;
        }
        if (act === "unlock") {
          const done = await send({ action: "unlock", slug });
          if (done) $("err").textContent = "잠김을 풀었습니다. 다시 비밀번호를 넣어 보라고 하세요";
          return;
        }
        if (act === "password") {
          const input = $("rooms").querySelector('[data-pw="' + slug + '"]');
          if (!input.value) { $("err").textContent = "새 비밀번호를 적어 주세요"; return; }
          if (!confirm(slug + " 방의 비밀번호를 바꿉니다. 이미 들어와 있는 수강생이 전부 나갑니다")) return;
          const done = await send({ action: "password", slug, password: input.value });
          if (done) $("err").textContent = "수강 비밀번호를 저장했습니다. 이미 들어온 수강생은 다시 로그인해야 합니다";
          return;
        }
        if (act === "rename") {
          const nextSlug = $("rooms").querySelector('[data-next-slug="' + slug + '"]').value.trim();
          const title = $("rooms").querySelector('[data-next-title="' + slug + '"]').value.trim();
          if (!nextSlug || !title) { $("err").textContent = "새 주소와 강의방 이름을 모두 적어 주세요"; return; }
          if (nextSlug !== slug && !confirm(slug + " 주소를 " + nextSlug + " 주소로 옮깁니다. 예전 주소는 사라집니다")) return;
          const done = await send({ action: "rename", slug, nextSlug, title });
          if (done) $("err").textContent = "강의방 URL과 이름을 저장했습니다";
          return;
        }
        if (act === "remove") {
          if (!confirm(slug + " 강의방을 지웁니다. 주소가 사라지고 되돌릴 수 없습니다")) return;
          return send({ action: "remove", slug });
        }
      };
    });
  }

  $("n-form").onsubmit = async (event) => {
    event.preventDefault();
    const slug = $("n-slug").value.trim();
    const title = $("n-title").value.trim();
    const password = $("n-pw").value;
    if (!slug || !title || !password) { $("err").textContent = "강의방 이름과 URL 및 비밀번호를 모두 적어 주세요"; return; }
    const done = await send({ action: "create", slug, title, password });
    if (done) {
      $("n-slug").value = "";
      $("n-title").value = "";
      $("n-pw").value = "";
      $("err").textContent = "강의방을 만들었습니다. 커리큘럼을 체크한 뒤 수강생 입장을 허용하세요";
    }
  };

  $("rotate").onclick = async () => {
    if (!confirm("모든 운영 세션을 끊습니다. 이 창도 로그인 화면으로 돌아갑니다")) return;
    await send({ action: "adminRotate" });
    location.reload();
  };

  send({ action: "list" });
  // 다른 창이나 다른 기기에서 바꾼 것도 따라온다. 강의 중에 화면이 실물과 어긋나지 않게 한다.
  setInterval(() => { if (!document.hidden && !document.querySelector(".adm input:focus")) send({ action: "list" }); }, 5000);
})();
`;

/* 세션 ------------------------------------------------------------------ */

async function session(env: Env): Promise<{ key: string; gen: string }> {
  const { data } = await call(env, { action: "adminSession" });
  return { key: String(data.key ?? ""), gen: String(data.gen ?? "") };
}

export async function signedIn(env: Env, request: Request): Promise<boolean> {
  const { key, gen } = await session(env);
  if (!key || !gen) return false;
  return checkToken(key, readCookie(request, ADMIN_COOKIE), SUBJECT, gen);
}

/** 운영 세션 쿠키. 구글 로그인(master.ts)도 비밀번호 로그인과 같은 세션을 받는다. */
export async function adminCookie(env: Env, url: URL): Promise<string> {
  const { key, gen } = await session(env);
  return cookie(ADMIN_COOKIE, await issueToken(key, SUBJECT, gen), ADMIN_PATH, url);
}

/* 화면 ------------------------------------------------------------------ */

/**
 * 바탕화면 바로가기와 브라우저 탭 및 로그인 화면의 이름을 `강의 관리`로 맞춘다.
 *
 * `/admin`이라는 내부 주소를 그대로 제품 이름처럼 내보내면 다른 eddmpython 화면과 연결되지
 * 않는다. 공용 머리띠와 강의 관리 제목을 함께 보여 주되 로그인 전에는 비밀번호 입력 외의
 * 운영 정보나 강의방 상태를 보내지 않는다.
 */
function loginPage(message = "", status = 200, returnTo = "/admin/students", google = false): Response {
  const back = questionReturnTo(returnTo);
  return page({
    title: "강의 관리",
    style: ADMIN_STYLE,
    status,
    inner: `${header()}<section class="gate adm">
       <h1>강의 관리</h1>
       <form method="post" action="/admin/login">
         <input type="hidden" name="returnTo" value="${esc(back)}">
         <input type="password" name="password" placeholder="비밀번호" aria-label="비밀번호" autofocus autocomplete="current-password">
         <button type="submit">들어가기</button>
       </form>${message ? `<p class="err">${message}</p>` : ""}${google ? `<p class="note"><a href="/room/master/google?returnTo=${encodeURIComponent(back)}">eddmpython 구글 계정으로 들어가기</a></p>` : ""}
     </section>`,
  });
}

/** 구글 로그인(master.ts)을 쓸 수 있을 때만 로그인 화면에 그 길을 보인다. */
export function googleReady(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function consolePage(): Response {
  return page({
    title: "강의 관리",
    style: ADMIN_STYLE + ADMIN_NAV_STYLE,
    script: ADMIN_SCRIPT,
    wide: true,
    inner: `${header()}<div class="adm">
  <div class="adm-top">
    <div><h1 class="adm-title">강의 관리</h1><p class="adm-desc">강의방을 만들고 포함할 커리큘럼과 수강생 입장을 관리합니다</p></div>
    <form method="post" action="/admin/logout"><button type="submit">나가기</button></form>
  </div>

  ${adminNav("settings")}

  <div class="warn" id="cwarn" hidden>
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8"/><path d="M2 3h20v5H2z"/><path d="M10 12h4"/></svg>
    <span><b>교안 묶음을 읽지 못했습니다.</b> 방 조종은 그대로 됩니다. eddmpython-course 에서 npm run publish:course 를 다시 해 주세요</span>
  </div>

  <p class="err" id="err" role="status" aria-live="polite"></p>

  <div class="new">
    <div class="section-head"><h2>새 강의방</h2><p>URL과 비밀번호를 먼저 정합니다</p></div>
    <form id="n-form">
      <label class="field"><span>강의방 URL</span><span class="url-input"><span>/room/</span><input id="n-slug" placeholder="0820" aria-label="강의방 URL 이름" pattern="[a-z0-9][a-z0-9_\\-]{1,30}" required></span></label>
      <label class="field"><span>강의방 이름</span><input id="n-title" placeholder="8월 업무 자동화 강의" aria-label="강의방 이름" maxlength="60" required></label>
      <label class="field"><span>수강 비밀번호</span><input type="password" id="n-pw" placeholder="네 자 이상" aria-label="수강 비밀번호" minlength="4" autocomplete="new-password" required></label>
      <button type="submit" class="go" id="n-go">강의방 만들기</button>
    </form>
  </div>

  <section class="rooms-section"><h2>강의방 목록</h2><div id="rooms"></div></section>

  <div class="sessions">
    <h3>운영 세션</h3>
    <p class="note">노트북을 잃어버렸거나 비밀번호가 샜다고 생각되면 지금 열려 있는 운영 세션을 전부 끊습니다</p>
    <div class="row"><button class="danger" id="rotate">모든 운영 세션 끊기</button></div>
  </div>
</div>`,
  });
}

/* 조종 ------------------------------------------------------------------ */

async function login(request: Request, env: Env, url: URL): Promise<Response> {
  const form = await request.formData();
  const given = String(form.get("password") ?? "");
  const returnTo = questionReturnTo(form.get("returnTo"));

  /**
   * 비밀번호 비교는 여기서 하고 잠금은 저장소가 맨다.
   *
   * 배포 비밀값이 없으면 아무도 못 들어온다. 빈 문자열끼리 맞아떨어져 누구나 들어오는
   * 상태가 되는 것이 최악이라 먼저 막는다.
   */
  const expected = env.ADMIN_PASSWORD ?? "";
  const ok = expected.length > 0 && safeEqual(given, expected);

  const { key } = await session(env);
  // 통하는 비밀번호의 지문. 배포 비밀값이 바뀌면 저장소가 이것으로 알아채고 세대를 돌린다.
  const fingerprint = ok ? (await hmac(key, `admin:${given}`)).slice(0, 32) : "";
  const { data } = await call(env, { action: "adminLogin", ok, fingerprint });

  if (!data.ok) {
    return loginPage(
      data.retryAfter
        ? `너무 여러 번 틀렸습니다. ${Math.ceil(Number(data.retryAfter) / 60)}분 뒤에 다시 해 주세요.`
        : "비밀번호가 맞지 않습니다.",
      401,
      returnTo,
      googleReady(env),
    );
  }

  return new Response(null, {
    status: 303,
    headers: {
      location: returnTo,
      "set-cookie": cookie(
        ADMIN_COOKIE,
        await issueToken(key, SUBJECT, String(data.gen)),
        ADMIN_PATH,
        url,
      ),
    },
  });
}

async function api(request: Request, env: Env): Promise<Response> {
  if (!(await signedIn(env, request))) {
    return Response.json({ error: "로그인이 필요합니다" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !ADMIN_ACTIONS.has(String(body.action ?? ""))) {
    return Response.json({ error: "운영장이 부르지 않는 동작입니다" }, { status: 400 });
  }

  const { status, data } = await call(env, body);
  if (status >= 400) return Response.json(data, { status });

  // 무엇을 했든 전체 상태를 돌려준다. 운영장이 늘 실물을 그린다.
  const { data: listed } = await call(env, { action: "list" });
  const found = await course(env);
  return Response.json({
    ok: true,
    result: data,
    rooms: listed.rooms,
    // 교안을 못 읽어도 방 조종은 계속된다. 운영자에게 상태만 알려 준다.
    courseOk: found.ok,
    categories: found.categories.map((c) => ({
      slug: c.slug,
      title: c.title,
      posts: c.posts.length,
    })),
  });
}

export async function handleAdmin(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/$/, "") || ADMIN_PATH;

  if (path === "/admin/students" || path.startsWith("/admin/students/")) {
    if (!(await signedIn(env, request))) {
      return request.method === "GET" ? loginPage("", 200, url.pathname + url.search, googleReady(env)) : Response.json({ error: "로그인이 필요합니다" }, { status: 401 });
    }
    return handleStudents(request, env, url);
  }

  if (path === "/admin/taxly/download") {
    if (!(await signedIn(env, request))) {
      return new Response("not found", { status: 404, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
    }
    return taxlyDownload(request, env.TAXLY_TEST_RUNTIME);
  }

  if (path === "/admin/login") {
    if (request.method !== "POST") return new Response(null, { status: 303, headers: { location: ADMIN_PATH } });
    return login(request, env, url);
  }

  if (path === "/admin/logout") {
    if (request.method !== "POST") return new Response("not found", { status: 404 });
    return new Response(null, {
      status: 303,
      headers: { location: ADMIN_PATH, "set-cookie": clearCookie(ADMIN_COOKIE, ADMIN_PATH, url) },
    });
  }

  if (path === "/admin/api") {
    if (request.method !== "POST") return new Response("not found", { status: 404 });
    return api(request, env);
  }

  if (path !== ADMIN_PATH) return new Response("not found", { status: 404 });

  return (await signedIn(env, request)) ? consolePage() : loginPage("", 200, "/admin/students", googleReady(env));
}
