/**
 * 강의방. 수강생이 보는 화면 전부다.
 *
 * 운영은 여기 없다. 방을 만들고 지우고 비밀번호를 걸고 카테고리를 여는 일은 운영장
 * `admin.ts` 가 한다. 강의방은 그 결과를 받아 그리기만 한다. 한때 이 파일이 운영 API 까지
 * 들고 있었는데, 그러면 운영장이 강의방의 부속이 된다. 강의방은 운영장이 만드는 여럿 중
 * 하나다.
 *
 * 설계 근거는 ../eddmpython-course/memory/architecture/courseRoom.md 다. 원칙 셋이다.
 *
 * 1. 방은 실행 중에 생기고 운영자가 입장을 열면 /room/<이름> 주소로 들어간다. 배포가 필요 없다
 * 2. 비밀번호는 방을 만들 때 그 자리에서 건다. 배포 비밀값이 아니라 방의 상태다
 * 3. 닫힌 카테고리의 본문은 아예 안 내려간다. 가리는 것이 아니라 안 주는 것이다
 *
 * 3번이 이 파일이 존재하는 이유다. 클라이언트에서 거르면 개발자 도구로 앞 내용을 먼저 본다.
 */
import {
  COURSE_SCENE_RUNTIME,
  esc,
  mediaContentType,
  mediaSrc,
  postGlossary,
  renderLecture,
  renderPost,
  ROOM_MEDIA_KEY,
} from "./classroom-render";
import { SYMBOL, WORDMARK, symbolMarkup, wordmarkMarkup } from "./src/brand";
import { editCodeIndent } from "./src/codeIndent";
import { codeKeyAction, CODE_CELL_STYLE } from "./src/codeCell";
import { DESIGN } from "./src/design";
import { checkToken, cookie, issueToken, hmac, readCookie } from "./auth";
import { call, validSlug, type PublicRoom } from "./rooms";
import { course, courseVersion, roomCourse, type CourseCategory } from "./course";
import { header, page, themeToggle } from "./shell";
import type { Env } from "./env";
import { homeworkPage, recordActivity, sameOrigin, readJson } from "./students";
import { connectGithub, githubForm, githubPractice, githubScript, githubStyle } from "./studentGithub";
import { notebookHeadings, notebookMarkup, notebookScript, notebookStyle } from "./classroomNotes";
import { notebookSections } from "./notebookSections";
import { handleNotebook } from "./notebookRoutes";
import { MASTER_ROOT, MASTER_SLUG, masterGate } from "./master";
import { STUDY_HOME_SCRIPT, STUDY_LESSON_SCRIPT, STUDY_STYLE, formatMinutes, lessonDock, lessonHeadMeta, lessonMeta, lessonStats } from "./classroomStudy";




/* 화면 ------------------------------------------------------------------ */

// 디자인 값은 여기서 만들지 않는다. src/design.ts 의 DESIGN이 정본이고 그것이 변수를 깐다.
// scripts/check-brand.mjs 가 이 파일에 hex 가 다시 나타나면 막는다.
/**
 * 강의방 화면 CSS.
 *
 * 공용 부분은 shell.ts 의 SHELL_STYLE 이 이미 깔았다. 여기에는 글 화면, 카테고리 목록,
 * 실행 칸, 강의 모드처럼 강의방에서만 쓰는 것만 둔다.
 */
const CLASSROOM_STYLE = `
${CODE_CELL_STYLE}
${githubStyle}
/* 글 화면. 왼쪽 과정 이동, 가운데 본문, 오른쪽 목차 */
.wrap.wide { width:min(calc(100% - 3rem),82rem); max-width:none; padding-inline:0; }
.wrap.wide:has(.lay) { width:calc(100% - 3rem); }
.lay { display:grid;
  grid-template-columns:minmax(17rem,1fr) minmax(0,48rem) minmax(17rem,1fr);
  gap:clamp(1.5rem,2vw,3rem); align-items:start; }
.body { min-width:0; width:100%; max-width:48rem; justify-self:center; }
.side { width:100%; max-width:18rem; justify-self:start; }
.toc { width:100%; max-width:18rem; justify-self:end; }
.side, .toc { position:sticky; top:2rem; max-height:calc(100vh - 4rem); overflow-y:auto;
  font-size:.85rem; scrollbar-width:thin; }
.side-h, .toc-h { margin:1.25rem 0 .6rem; font-size:.72rem; letter-spacing:.12em;
  text-transform:uppercase; color:var(--eddm-text-dim); }
.nav-post { display:flex; gap:.6rem; padding:.5rem .6rem; border-radius:.45rem;
  color:var(--eddm-text-muted); text-decoration:none; line-height:1.5; }
.nav-post b { flex:0 0 auto; color:var(--eddm-text-faint); font-weight:500; font-variant-numeric:tabular-nums; }
.nav-post span, .toc a span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.side-h { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; letter-spacing:0; }
.nav-post[href]:hover { background:var(--eddm-raise); color:var(--eddm-ivory); }
.lesson-locked { opacity:.42; cursor:not-allowed; }
.lesson-done { margin-left:auto; font-style:normal; color:var(--eddm-accent); }
.lesson-completion { margin-top:3rem; padding:1.2rem; border:1px solid var(--eddm-accent-line); border-radius:.7rem; }
.lesson-completion p { margin:0 0 .8rem; color:var(--eddm-text-muted); line-height:1.7; }
.lesson-completion button { padding:.7rem 1rem; border:1px solid var(--eddm-accent-line); border-radius:.5rem; background:var(--eddm-accent-bg); color:var(--eddm-accent); font:inherit; cursor:pointer; }
.nav-post.on { background:var(--eddm-accent-bg); color:var(--eddm-accent); }
.nav-post.on b { color:var(--eddm-accent-dim); }
.toc-h { display:flex; align-items:baseline; justify-content:space-between; gap:.5rem;
  list-style:none; cursor:default; }
.toc-h::-webkit-details-marker { display:none; }
.toc-at { letter-spacing:0; font-variant-numeric:tabular-nums; }
.toc a { display:flex; gap:.55rem; padding:.4rem .7rem; border-left:2px solid var(--eddm-line);
  color:var(--eddm-text-muted); text-decoration:none; line-height:1.5; }
.toc a b { flex:0 0 auto; font-weight:500; opacity:.55; font-variant-numeric:tabular-nums; }
.toc a:hover { color:var(--eddm-ivory); border-left-color:var(--eddm-line-strong); }
.toc a.on { color:var(--eddm-accent); border-left-color:var(--eddm-accent); }
/* 읽은 만큼 차는 띠. 글이 길어서 어디쯤인지 감이 없으면 지친다. */
.prog { position:fixed; top:0; left:0; right:0; height:2px; z-index:20; pointer-events:none; }
.prog i { display:block; height:100%; width:0; background:var(--eddm-accent); opacity:.55;
  transition:width .1s linear; }
/* 섹션을 닫는 질문. 본문에 묻히지 않게 한 단 밝게 둔다. */
article .q { font-style:normal; color:var(--eddm-ivory); }
.body h1 { margin:0 0 .7rem; font-size:2.25rem; letter-spacing:-.02em; line-height:1.25; }
/* 요약은 제목 줄 밖에 둔다. 제목 줄은 강의 모드 단추와 폭을 나누므로 요약까지 그 안에 두면
   본문이나 시각물보다 이른 자리에서 줄이 바뀐다 (2026-09-03 운영자 지적). */
.body .sub { margin:0 0 2.5rem; font-size:1.125rem; color:var(--eddm-text-muted); line-height:1.7; }
.body-top { display:flex; align-items:flex-start; justify-content:space-between; gap:1.5rem; }
.body-title { flex:1; min-width:0; }
.lecture-open { flex:0 0 auto; display:inline-flex; align-items:center; gap:.5rem; margin-top:.15rem;
  padding:.55rem .8rem; border:1px solid var(--eddm-accent-line); border-radius:.6rem;
  background:var(--eddm-accent-bg); color:var(--eddm-accent); font-size:.82rem; font-weight:500; }
.lecture-open svg { width:16px; height:16px; }
.lecture-open:hover { border-color:var(--eddm-accent); }
.lecture-open[hidden] { display:none; }
.lecture-entry { display:flex; gap:.5rem; flex-wrap:wrap; }
.lecture-entry [data-lecture-watch] { border-color:var(--eddm-accent); }
@media (max-width:640px) {
  .body-top { display:block; }
  .lecture-open { margin:0 0 1.5rem; }
}

/* 이전 다음 */
.pager { display:flex; gap:1rem; margin-top:4rem; padding-top:2rem; border-top:1px solid var(--eddm-line); }
.pager a, .pager > .lesson-locked { flex:1; padding:1rem 1.1rem; border:1px solid var(--eddm-line-base); border-radius:.7rem;
  text-decoration:none; color:inherit; display:block; }
.pager a:hover { border-color:var(--eddm-accent-line); }
.pager .nx { text-align:right; }
.pager span { display:block; font-size:.72rem; letter-spacing:.1em; text-transform:uppercase;
  color:var(--eddm-accent); margin-bottom:.35rem; }
.pager b { font-weight:400; font-size:.9rem; color:var(--eddm-text); line-height:1.5; }
.pager i { flex:1; }

@media (max-width:1200px) {
  .lay { grid-template-columns:minmax(0,1fr); gap:2rem; }
  .side, .toc { position:static; max-height:none; }
  .body { order:0; }
  .side { order:1; }
  .toc { order:-1; border:1px solid var(--eddm-line); border-radius:.7rem; padding:.5rem 1rem; }
  .toc[open] { padding-bottom:1rem; }
  .toc, .side { width:100%; max-width:48rem; box-sizing:border-box; justify-self:center; }
  .toc-h { cursor:pointer; padding:.5rem 0; }
  .toc-h::after { content:"펼치기"; font-size:.7rem; color:var(--eddm-accent); letter-spacing:0; }
  .toc[open] .toc-h::after { content:"접기"; }
  .side { display:flex; flex-wrap:wrap; gap:.4rem; align-items:center; }
  .side .side-h { width:100%; margin:.5rem 0 0; }
}

.cat { border:1px solid var(--eddm-line-base); border-radius:.85rem; padding:1.4rem 1.5rem 1.1rem; margin:0 0 1rem; }
.cat-h { display:flex; align-items:baseline; gap:.75rem; }
.cat-n { font-size:.78rem; font-weight:500; color:var(--eddm-accent-dim); font-variant-numeric:tabular-nums; }
.cat h2 { margin:0; font-size:1.1rem; font-weight:500; letter-spacing:-.01em; flex-grow:1; }
.state { flex:0 0 auto; font-size:.7rem; letter-spacing:.06em; padding:.15rem .6rem; border-radius:99px; }
.state.on { background:var(--eddm-accent-bg); color:var(--eddm-accent); }
/* 이 카테고리를 덮으면 무엇이 되는지. 왜 듣는지가 목록에서 보여야 한다. */
.goal { margin:.5rem 0 1rem 2.1rem; font-size:.87rem; color:var(--eddm-text-muted); line-height:1.7; }
.tag { font-size:.72rem; letter-spacing:.08em; text-transform:uppercase; color:var(--eddm-accent); }
.post { display:flex; gap:.9rem; align-items:baseline; margin-left:2.1rem; padding:.65rem 0;
  border-top:1px solid var(--eddm-line); color:inherit; text-decoration:none; line-height:1.6; }
.post b { flex:0 0 auto; font-weight:500; font-size:.78rem; color:var(--eddm-text-faint);
  font-variant-numeric:tabular-nums; }
a.post:hover { color:var(--eddm-accent); }
a.post:hover b { color:var(--eddm-accent-dim); }
.wait { color:var(--eddm-text-dim); }
article img, article video { max-width:100%; height:auto; border-radius:.6rem; display:block; margin:1.75rem 0; }
.lesson-video { margin:1.5rem 0; }
.lesson-video video { display:block; width:100%; aspect-ratio:16/9; object-fit:contain; border-radius:.6rem; background:var(--eddm-canvas); }
article { font-size:1.125rem; }
article img { cursor:zoom-in; }
.lesson-progress{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;margin:1rem 0 1.5rem;font-size:.9rem;color:var(--eddm-text-muted)}
.lesson-progress>span{white-space:nowrap}
.lesson-progress progress{width:clamp(3rem,12vw,8rem);min-width:3rem;accent-color:var(--eddm-accent)}
.lesson-progress .resume-link{margin:0 0 0 auto;white-space:nowrap}
.resume-link{display:inline-block;margin:.5rem 0 1rem;color:var(--eddm-accent)}
.resume-link[hidden]{display:none}
.page-loading{position:fixed;z-index:1000;right:1.5rem;top:1.5rem;width:1.4rem;height:1.4rem;border:2px solid var(--eddm-line);border-top-color:var(--eddm-accent);border-radius:50%;animation:course-spin .7s linear infinite}
.page-loading[hidden]{display:none}
.scene-canvas [data-media-state="loading"] .scene-media-status:before{content:"";width:1.4rem;height:1.4rem;border:2px solid var(--eddm-line);border-top-color:var(--eddm-accent);border-radius:50%;animation:course-spin .7s linear infinite}
@keyframes course-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.page-loading,.scene-canvas [data-media-state="loading"] .scene-media-status:before{animation-duration:2s}}
figure.media { margin:1.75rem 0; }
figure.media img, figure.media video { margin:0; }
figure.media figcaption { margin-top:.55rem; font-size:.9375rem; line-height:1.6; color:var(--eddm-text-muted); }
/* 섹션과 섹션 사이를 벌리고 윗선으로 가른다. 스크롤할 때 경계가 눈에 보여야 한다.
   h3 는 h2 를 풀어 쓴 부제라 h2 에 붙여 두고 본문 색보다 흐리게 둔다. */
article h2 { margin:4rem 0 .5rem; padding-top:1.75rem; border-top:1px solid var(--eddm-line);
  font-size:var(--eddm-section-title-size-mobile); font-weight:var(--eddm-section-title-weight);
  letter-spacing:var(--eddm-section-title-tracking); line-height:var(--eddm-section-title-line-height);
  display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:1.25rem; align-items:center; }
@media (min-width:768px) {
  /* 강의장은 여럿이 띄워 놓고 보는 화면이라 블로그보다 한 단계 크다 (design.ts 의 desktopCourse) */
  article h2 { font-size:var(--eddm-section-title-size-desktop-course); }
}
article h2:first-child { margin-top:0; padding-top:0; border-top:0; }
/* 섹션 번호. 목차의 번호와 같아서 지금 몇 번째인지 세지 않고 안다. */
article h2 .sn { flex:0 0 auto; font-size:.82rem; font-weight:500; letter-spacing:.04em;
  color:var(--eddm-accent-dim); font-variant-numeric:tabular-nums; }
.section-title { min-width:0; }
article h3 { margin:0 0 .55rem; padding:0; border:0;
  font-size:1.0625rem; font-weight:400; line-height:1.65; color:var(--eddm-text-muted); }
article h3 + figure.media, article h3 + .visual-carousel, article h3 + .yt,
article h3 + img, article h3 + video, article h3 + .pending { margin-top:.7rem; }
article p { margin:1.25rem 0; line-height:1.85; color:var(--eddm-text); }
/* 사례 라벨과 바로 아래 시각물을 한 묶음으로 보이게 한다. 위 본문과는 벌리고 이미지는 붙인다. */
article p.lb { display:flex; align-items:center; gap:.6rem; margin:2.4rem 0 .55rem; padding:.55rem .75rem;
  border-left:2px solid var(--eddm-accent); border-radius:0 .45rem .45rem 0;
  background:var(--eddm-raise); color:var(--eddm-ivory); }
article p.lb::before { content:""; flex:0 0 auto; width:5px; height:5px; border-radius:50%; background:var(--eddm-accent); }
article p.lb strong { font-weight:500; font-size:1rem; }
article p.lb + figure.media, article p.lb + .visual-carousel, article p.lb + .yt,
article p.lb + img, article p.lb + video, article p.lb + .pending { margin-top:0; }
article ul, article ol { margin:1.25rem 0; padding-left:1.25rem; line-height:1.85; color:var(--eddm-text); }
/* 번호 목록은 실습 절차다. 설명 뒤에 오는 보조설명이라 문단과 섞이지 않게 한 상자로 묶는다
   (2026-09-03 운영자 지시). 불릿은 본문 안의 나열이라 상자를 씌우지 않는다.
   data-visual 이 없으므로 강의 무대에는 오르지 않고 읽기 모드에만 남는다 (계약 11). */
article ol { padding:1rem 1.2rem 1rem 2.6rem; box-sizing:border-box;
  border:1px solid var(--eddm-line-base); border-radius:.75rem; background:var(--eddm-raise); }
article ol li { margin:.55rem 0; }
article ol li:first-child { margin-top:0; }
article ol li:last-child { margin-bottom:0; }
article li { margin:.5rem 0; }
article li::marker { color:var(--eddm-accent-dim); }
article pre { overflow-x:auto; margin:1.5rem 0; padding:1rem; border:1px solid var(--eddm-line-base);
  border-radius:.6rem; background:var(--eddm-code-surface); }
.command-box { margin:1.5rem 0; overflow:hidden; border:1px solid var(--eddm-line-base); border-radius:.65rem; }
.command-head { display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.65rem 1rem;
  border-bottom:1px solid var(--eddm-line-base); background:var(--eddm-raise); color:var(--eddm-text-muted); font-size:.8rem; }
.command-head button { padding:.3rem .7rem; border:1px solid var(--eddm-line-strong); border-radius:.35rem;
  background:var(--eddm-paper); color:var(--eddm-ivory); font:inherit; cursor:pointer; }
.command-head button:hover { border-color:var(--eddm-accent); }
article .command-box pre { margin:0; border:0; border-radius:0; font-size:.88rem; line-height:1.8; tab-size:2; }
article .command-prompt pre { white-space:pre-wrap; overflow-wrap:anywhere; }
.table-wrap { margin:1.5rem 0; overflow-x:auto; border:1px solid var(--eddm-line-base); border-radius:.65rem; }
article table { width:100%; min-width:42rem; border-collapse:collapse; }
article th, article td { padding:.75rem .85rem; border-bottom:1px solid var(--eddm-line-base);
  text-align:left; vertical-align:top; line-height:1.6; }
article th { color:var(--eddm-ivory); background:var(--eddm-hover); font-size:.86rem; font-weight:500; }
article td { color:var(--eddm-text); font-size:.88rem; }
article tbody tr:last-child td { border-bottom:0; }
/* 코드셀의 모양과 단축키 안내는 CODE_CELL_STYLE에서 함께 읽는다. */
.cell-miss { color:var(--eddm-danger); font-size:.88rem; }
.cell-miss i { display:block; margin-top:.3rem; font-style:normal; color:var(--eddm-text-faint); }
.visual-carousel { width:100%; min-width:0; margin:.35rem 0 1.2rem; }
.visual-carousel-frame { position:relative; width:100%; aspect-ratio:16/9; overflow:hidden;
  border:1px solid var(--eddm-line-strong); border-radius:.6rem; background:var(--eddm-paper); }
.visual-carousel-track { display:grid; width:100%; height:100%; min-width:0; min-height:0; }
.visual-carousel [data-carousel-item] { display:none; grid-column:1; grid-row:1; width:100%; height:100%;
  max-width:100%; max-height:100%; min-width:0; min-height:0; box-sizing:border-box; margin:0; overflow:auto; }
.visual-carousel [data-carousel-item][data-carousel-active="true"] { display:block; }
.visual-carousel figure.media, .visual-carousel figure.yt, .visual-carousel figure.course-embed {
  position:relative; width:100%; height:100%; margin:0; overflow:hidden; border:0; border-radius:0;
  background:var(--eddm-paper); }
.visual-carousel figure.media img, .visual-carousel figure.media video { width:100%; height:100%; margin:0;
  border:0; border-radius:0; object-fit:contain; object-position:center; background:var(--eddm-ink); }
.visual-carousel[data-fit="cover"] figure.media img,
.visual-carousel[data-fit="cover"] figure.media video,
.visual-carousel[data-fit="cover-top"] figure.media img,
.visual-carousel[data-fit="cover-top"] figure.media video { object-fit:cover; }
.visual-carousel[data-fit="cover-top"] figure.media img,
.visual-carousel[data-fit="cover-top"] figure.media video { object-position:center top; clip-path:inset(0 0 8% 0); }
.visual-carousel figure.media figcaption, .visual-carousel figure.yt figcaption,
.visual-carousel figure.course-embed figcaption { position:absolute; z-index:3; right:.65rem; bottom:.65rem; left:.65rem;
  width:auto; margin:0; padding:.45rem .6rem; border-radius:.4rem;
  background:color-mix(in srgb,var(--eddm-carbon) 82%,transparent); color:var(--eddm-ivory);
  /* 시각물 위에 얹히는 캡션. 12.5px 은 강의방에서 안 읽혀서 본문 캡션과 같은 15px 로 둔다 */
  font-size:.9375rem; line-height:1.5; }
.visual-carousel-label { margin:1.6rem 0 .55rem; }
.visual-carousel-label p.lb { margin:0; }
/* 시각물 아래 캡션. 본문 문단과 섞이면 그림을 읽는 말인지 다음 설명인지 갈리지 않는다.
   작은 상자에 담고 앞에 마름모를 찍어 이 그림을 읽는 한 줄임을 눈으로 못 박는다
   (2026-09-03 운영자 지시). 캐러셀이 넘어가면 이 자리도 함께 바뀐다. */
.visual-carousel-caption { margin:.7rem 0 0; color:var(--eddm-text); }
.visual-carousel-caption p { display:flex; gap:.55rem; align-items:baseline;
  margin:0; padding:.5rem .8rem; border:1px solid var(--eddm-line); border-radius:.45rem;
  background:var(--eddm-raise); font-size:.9375rem; line-height:1.6; }
.visual-carousel-caption p::before { content:"◆"; flex:0 0 auto;
  color:var(--eddm-accent); font-size:.62rem; line-height:1.95; }
.visual-carousel-caption[hidden], .visual-carousel-caption p[hidden] { display:none; }
.visual-carousel-explanation { margin:.85rem 0 0; }
.visual-carousel-explanation [data-carousel-description] > :first-child { margin-top:0; }
.visual-carousel-explanation [data-carousel-description] > :last-child { margin-bottom:0; }
.visual-carousel .yt .frame { width:100%; height:100%; max-width:none; padding:0; aspect-ratio:16/9; }
.visual-carousel .yt.tall .frame { width:100%; height:100%; aspect-ratio:16/9; }
.visual-carousel .course-embed iframe { display:block; width:100%; height:100%; max-width:100%; max-height:100%;
  aspect-ratio:16/9; border:0; }
.visual-carousel pre, .visual-carousel .pending { width:100%; height:100%; max-width:100%;
  max-height:100%; box-sizing:border-box; margin:0; border-radius:0; }
.visual-carousel-controls { display:flex; flex:0 0 auto; align-items:center;
  gap:.3rem; padding:.25rem; border:1px solid var(--eddm-line-strong); border-radius:.5rem;
  background:var(--eddm-raise); }
.visual-carousel-controls button { display:grid; place-items:center; width:2rem; height:2rem; padding:0;
  border:1px solid var(--eddm-line-base); border-radius:.35rem; background:transparent;
  color:var(--eddm-text); font-size:.95rem; cursor:pointer; }
.visual-carousel-controls button:hover:not(:disabled) { border-color:var(--eddm-accent-line); background:var(--eddm-accent-bg); }
.visual-carousel-controls button:disabled { opacity:.35; cursor:default; }
.visual-carousel-controls span { min-width:3.2rem; color:var(--eddm-text); font-size:.7rem;
  font-variant-numeric:tabular-nums; text-align:center; }
.zoom { position:fixed; inset:0; background:var(--eddm-overlay); display:none; align-items:center;
  justify-content:center; z-index:50; padding:1rem; cursor:zoom-out; }
.zoom.on { display:flex; }
.zoom img { max-width:100%; max-height:100%; border-radius:.4rem; }
.back { color:var(--eddm-text-muted); text-decoration:none; font-size:.9rem; }
.side > .back { display:block; margin-bottom:.6rem; }
article a { color:var(--eddm-accent); text-decoration:none; border-bottom:1px solid var(--eddm-accent-line); }
article a:hover { border-bottom-color:var(--eddm-accent); }

/* 용어 툴팁. 렌더러가 심은 term:// 마커가 이 모양으로 나온다. 호버, 키보드 포커스, 탭으로 연다. */
.term { position:relative; cursor:help; border-bottom:1px dashed var(--eddm-accent-dim); }
.term:focus { outline:none; border-bottom-style:solid; border-bottom-color:var(--eddm-accent); }
.term-pop { position:absolute; left:50%; bottom:calc(100% + .6rem); transform:translateX(-50%);
  width:max-content; max-width:min(19rem,calc(100vw - 2.5rem)); padding:.55rem .8rem;
  border:1px solid var(--eddm-line-strong); border-radius:.55rem; background:var(--eddm-code-surface);
  color:var(--eddm-text); font-size:.8rem; font-weight:400; font-style:normal; line-height:1.65;
  white-space:normal; text-align:left; letter-spacing:0;
  box-shadow:0 .75rem 2rem color-mix(in srgb,var(--eddm-ink) 45%,transparent); z-index:30; display:none; }
.term:hover .term-pop, .term:focus .term-pop, .term.on .term-pop { display:block; }
.yt { margin:1.75rem 0; }
.yt figcaption { margin-top:.6rem; display:flex; gap:.75rem; align-items:baseline;
  justify-content:space-between; font-size:.85rem; color:var(--eddm-text-muted); line-height:1.6; }
.yt figcaption a { font-size:.8rem; white-space:nowrap; }
.yt figcaption .at { font-style:normal; margin-left:.5rem; padding:.1rem .45rem; border-radius:.35rem;
  background:var(--eddm-accent-bg); color:var(--eddm-accent); font-size:.78rem; white-space:nowrap; }
.yt .frame { position:relative; width:100%; padding-top:56.25%; border-radius:.6rem;
  overflow:hidden; background:var(--eddm-media); }
.yt.tall .frame { padding-top:0; aspect-ratio:9/16; max-width:22rem; margin-inline:auto; }
.yt iframe, .yt .ytplay { position:absolute; inset:0; width:100%; height:100%; border:0; }
.yt .ytplay { background-color:var(--eddm-media); background-size:cover; background-position:center;
  cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; }
.yt .ytplay span { width:4rem; height:4rem; border-radius:50%; background:color-mix(in srgb,var(--eddm-media) 75%,transparent);
  border:1px solid var(--eddm-line-strong); display:flex; align-items:center; justify-content:center;
  transition:transform .15s; }
.yt .ytplay span::after { content:""; margin-left:.28rem; border-style:solid;
  border-width:.62rem 0 .62rem 1rem; border-color:transparent transparent transparent var(--eddm-ivory); }
.yt .ytplay:hover span { transform:scale(1.06); }
.yt.tall iframe { position:static; aspect-ratio:9/16; }
.yt figcaption { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.35rem 1rem;
  align-items:baseline; margin-top:.5rem; font-size:.88rem; color:var(--eddm-text-muted); }
.yt figcaption a { color:var(--eddm-text); white-space:nowrap; }
.pending { border:1px dashed var(--eddm-line-strong); border-radius:.6rem; margin:1.2rem 0; padding:2.4rem 1.5rem;
  text-align:center; background:var(--eddm-raise); }
.pending b { display:block; font-size:.72rem; letter-spacing:.14em; color:var(--eddm-text-dim);
  text-transform:uppercase; margin-bottom:.6rem; font-weight:500; }
.pending span { display:block; font-size:.9rem; color:var(--eddm-text-muted); line-height:1.7; }
.pending i { display:block; margin-top:.5rem; font-size:.75rem; color:var(--eddm-text-faint); font-style:normal; }

/* 강의 모드는 이미지 무대가 본체다. 상하 크롬 없이 왼쪽 인덱스와 장표만 화면을 쓴다. */
.lecture-deck[hidden] { display:none; }
.lecture-deck { position:fixed; inset:0; z-index:100; display:grid;
  grid-template-columns:clamp(11rem,14vw,15rem) minmax(0,1fr); grid-template-rows:minmax(0,1fr);
  --eddm-lecture-progress:0%; --lecture-motion:220ms;
  width:100vw; height:100vh; height:100dvh; max-width:none; max-height:none; margin:0; padding:0;
  overflow:hidden; background:var(--eddm-carbon); color:var(--eddm-ivory); }
.lecture-deck::before { content:""; position:absolute; z-index:0; inset:0; pointer-events:none;
  background:radial-gradient(circle at 15% 0%,var(--eddm-accent-bg),transparent 36rem); }
.lecture-deck:fullscreen { width:100vw; height:100vh; height:100dvh; margin:0; }
body.lecture-on { overflow:hidden; }
.lecture-rail { position:relative; z-index:4; grid-column:1; grid-row:1; min-width:0; min-height:0;
  display:grid; grid-template-rows:auto minmax(0,1fr) auto;
  padding:max(1rem,env(safe-area-inset-top)) .75rem max(.8rem,env(safe-area-inset-bottom))
    max(.75rem,env(safe-area-inset-left));
  border-right:1px solid var(--eddm-line-base);
  background:color-mix(in srgb,var(--eddm-carbon) 96%,transparent); }
.lecture-brand { min-width:0; display:flex; align-items:center; gap:.65rem; padding:.25rem .35rem .9rem;
  color:var(--eddm-text-muted); }
.lecture-symbol-wrap { flex:0 0 auto; display:grid; place-items:center; width:1.8rem; height:1.8rem; }
.lecture-symbol { width:1.55rem; height:auto; color:var(--eddm-ivory); }
.lecture-brand-copy { min-width:0; display:grid; gap:.1rem; }
.lecture-wordmark { display:block; width:4.6rem; height:auto; color:var(--eddm-ivory); }
.lecture-brand-copy i { overflow:hidden; color:var(--eddm-text-faint); font-size:.68rem; font-style:normal;
  white-space:nowrap; text-overflow:ellipsis; }
.lecture-map-list { min-height:0; overflow:auto; display:grid; align-content:start; gap:.48rem;
  padding:.7rem .15rem; border-top:1px solid var(--eddm-line-base); border-bottom:1px solid var(--eddm-line-base);
  scrollbar-width:thin; }
.lecture-rail .lecture-map-item { position:relative; min-width:0; height:auto; display:grid;
  grid-template-columns:1.45rem minmax(0,1fr); align-items:start; gap:.45rem;
  padding:.42rem .35rem; border:0; border-radius:.5rem; background:transparent;
  color:var(--eddm-text-muted); text-align:left; cursor:pointer;
  transition:color .15s ease,background .15s ease; }
.lecture-map-item:hover { color:var(--eddm-ivory); background:var(--eddm-hover); }
.lecture-map-item[aria-current="step"] { color:var(--eddm-ivory); background:var(--eddm-accent-bg); }
.lecture-map-no { grid-column:1; grid-row:1; padding-top:.15rem; color:var(--eddm-text-faint);
  font-size:.66rem; font-weight:700; letter-spacing:.06em; font-variant-numeric:tabular-nums; text-align:right; }
.lecture-map-item:hover .lecture-map-no { color:var(--eddm-text-muted); }
.lecture-map-item[aria-current="step"] .lecture-map-no { color:var(--eddm-accent); }
.lecture-map-thumb { grid-column:2; grid-row:1; position:relative; width:100%;
  aspect-ratio:var(--lecture-stage-ratio,16/9);
  box-sizing:border-box; overflow:hidden; display:block;
  border:1px solid var(--eddm-line-base); border-radius:.38rem;
  background:var(--eddm-carbon); transition:border-color .15s ease,box-shadow .15s ease; }
.lecture-map-item:hover .lecture-map-thumb { border-color:var(--eddm-accent-line); }
.lecture-map-item[aria-current="step"] .lecture-map-thumb { border-color:var(--eddm-accent);
  box-shadow:0 0 0 1px var(--eddm-accent); }
.lecture-map-thumb-stage { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
/* 축소판은 별도로 다시 그리지 않는다. 실제 강의 장표 전체를 같은 좌표계로 축소한다. */
.lecture-map-thumb-scene { position:absolute !important; top:0; left:0; display:grid !important;
  transform-origin:top left; pointer-events:none; animation:none !important; }
.lecture-map-thumb-scene *, .lecture-map-thumb-scene .scene-head {
  pointer-events:none !important; animation:none !important; transition:none !important; }
.lecture-map-item:focus-visible { outline:2px solid var(--eddm-accent); outline-offset:2px; }
.lecture-rail-foot { min-width:0; padding:.75rem .1rem 0; }
.lecture-progress { position:relative; display:block; overflow:hidden; margin:0 0 .65rem; padding-bottom:.55rem;
  color:var(--eddm-accent); font-size:.68rem; font-weight:650; letter-spacing:.08em; text-align:center;
  font-variant-numeric:tabular-nums; }
.lecture-progress::before, .lecture-progress::after { content:""; position:absolute; left:0; bottom:0; height:2px; }
.lecture-progress::before { width:100%; background:var(--eddm-line-base); }
.lecture-progress::after { width:var(--eddm-lecture-progress); background:var(--eddm-accent); transition:width .28s ease-out; }
.lecture-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.35rem; }
.lecture-rail-foot button, .lecture-rail .theme-toggle { display:flex; align-items:center; justify-content:center; gap:.35rem;
  width:100%; min-width:0; height:2.25rem; margin:0; padding:.25rem .4rem;
  border:1px solid var(--eddm-line-base); border-radius:.4rem; background:transparent;
  color:var(--eddm-text-muted); font-size:.66rem; cursor:pointer;
  transition:color .15s ease,border-color .15s ease,background .15s ease; }
.lecture-rail-foot button:hover, .lecture-rail .theme-toggle:hover { color:var(--eddm-ivory);
  border-color:var(--eddm-accent-line); background:var(--eddm-accent-bg); }
.lecture-rail-foot button[aria-pressed="true"] { color:var(--eddm-accent); border-color:var(--eddm-accent-line);
  background:var(--eddm-accent-bg); }
.lecture-rail-foot button svg, .lecture-rail .theme-toggle svg { flex:0 0 auto; width:.95rem; height:.95rem; }
.lecture-alert { position:absolute; z-index:7; top:1rem; left:calc(50% + 6rem); width:max-content;
  max-width:min(34rem,calc(100vw - 15rem)); margin:0; padding:.7rem .95rem;
  border:1px solid var(--eddm-accent-line); border-radius:.5rem;
  background:color-mix(in srgb,var(--eddm-ink) 96%,var(--eddm-accent)); color:var(--eddm-ivory);
  font-size:.8rem; line-height:1.5; text-align:center; transform:translateX(-50%); }
.lecture-alert[hidden] { display:none; }
.lecture-stage { position:relative; z-index:1; grid-column:2; grid-row:1; min-width:0; min-height:0;
  overflow:hidden; display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr);
  touch-action:pan-y; }
.lecture-stage > .lecture-scene { grid-column:1; grid-row:1; min-height:0; }
.lecture-bar { position:absolute; top:0; right:0; z-index:6; display:flex; gap:.65rem; align-items:center; padding:.75rem 1rem; }
.lecture-bar button, .lecture-bar select, .lecture-resources button { font:inherit; font-size:.85rem; padding:.6rem .8rem; border:1px solid var(--eddm-line-base); border-radius:.5rem; color:var(--eddm-ivory); background:var(--eddm-carbon); cursor:pointer; }
.lecture-bar select { display:none; max-width:48vw; }
.lecture-resources[hidden] { display:none; }
.lecture-resources { position:absolute; z-index:8; top:4rem; right:1rem; bottom:1rem; width:min(42rem,calc(100vw - 2rem)); box-sizing:border-box; overflow:auto; padding:1.25rem; border:1px solid var(--eddm-line-base); border-radius:.75rem; background:var(--eddm-carbon); box-shadow:0 10px 50px #0008; }
.lecture-resources > button { float:right; }
.lecture-resources h2 { margin:.25rem 0 1rem; font-size:1.25rem; }
.lecture-resources p { color:var(--eddm-text-muted); line-height:1.65; }
.lecture-resources a { color:var(--eddm-accent); text-decoration:underline; }
.lecture-resources .command-box { margin:1rem 0; }
.lecture-resources .command-box pre { padding:1rem; font-size:1rem; line-height:1.7; white-space:pre-wrap; overflow-wrap:anywhere; }
.lecture-map-title { display:none; }
.lecture-watch .lecture-map-thumb { display:none; }
.lecture-watch .lecture-map-title { display:block; grid-column:2; font-size:.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.lecture-watch .lecture-map-item { padding:.85rem .35rem; }
.lecture-watch .lecture-stage { padding-top:4rem; }
.lecture-watch .lecture-scene { padding:.75rem; grid-template-rows:minmax(0,1fr); grid-template-areas:"canvas"; }
.lecture-watch .lecture-scene > .scene-head, .lecture-watch [data-carousel-for], .lecture-watch .carousel-controls { display:none; }
.lecture-watch .scene-canvas { align-self:stretch; }
@media (max-width:800px) {
  .lecture-deck.lecture-watch { grid-template-columns:minmax(0,1fr); }
  .lecture-watch .lecture-rail { display:none; }
  .lecture-watch .lecture-stage { grid-column:1; }
  .lecture-watch .lecture-bar { left:0; padding:.5rem; gap:.4rem; justify-content:space-between; }
  .lecture-watch .lecture-bar select { display:block; min-width:0; }
  .lecture-watch .lecture-bar button { padding:.55rem; white-space:nowrap; font-size:.75rem; }
}
/* 장표는 제목, 부제, 가로줄, 보조설명, 규격화된 16:9 시각물 무대를 위에서 아래로 쌓는다. */
.lecture-scene, .lecture-map-thumb-scene { display:none; position:relative; width:100%; height:100%; min-width:0; min-height:0;
  --scene-content-width:min(100%,108rem); --scene-visual-scale:1; --scene-block-space:clamp(1.25rem,3vh,2.5rem);
  box-sizing:border-box; padding:var(--scene-block-space) clamp(1.2rem,2.5vw,3rem); contain:layout style;
  grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr);
  grid-template-areas:"head" "canvas"; gap:clamp(.55rem,.9vh,.8rem); }
.lecture-scene.on { display:grid; }
.lecture-scene.on .scene-head { animation:scene-head var(--lecture-motion) ease both; }
.scene-head { grid-area:head; position:relative; z-index:2; width:100%;
  max-width:min(var(--scene-content-width),var(--scene-frame-width,var(--scene-content-width)));
  min-width:0; min-height:0; align-self:start; justify-self:center; }
.scene-meta { display:flex; align-items:center; gap:.7rem; margin-bottom:clamp(.45rem,1vh,.8rem); }
.scene-index { display:flex; align-items:center; gap:.6rem; color:var(--eddm-accent); font-size:.72rem;
  font-weight:700; letter-spacing:.12em; font-variant-numeric:tabular-nums; }
.scene-index::after { content:""; width:2.6rem; height:1px; background:var(--eddm-accent-line); }
.scene-cue { min-height:.85rem; color:var(--eddm-accent); font-size:.66rem; font-weight:650;
  letter-spacing:.08em; white-space:nowrap; opacity:.82; }
.scene-copy { min-width:0; padding-bottom:clamp(.35rem,.65vh,.55rem);
  border-bottom:1px solid var(--eddm-line-base); opacity:1; transition:opacity var(--lecture-motion) ease; }
.scene-title-row { display:flex; align-items:flex-start; gap:1rem; }
.scene-head h2 { margin:0; font-size:clamp(1.75rem,2.8vw,3rem); line-height:1.2;
  min-width:0; flex:1; letter-spacing:-.05em; text-wrap:balance; }
.scene-subtitle { max-width:92rem; margin:clamp(.4rem,1vh,.7rem) 0 0; color:var(--eddm-text-muted);
  font-size:clamp(1.125rem,1.3vw,1.5rem); line-height:1.5; text-wrap:balance; }
.scene-head > .scene-support { min-height:1.5em; margin:clamp(1rem,1.55vh,1.4rem) 0 0; color:var(--eddm-text); }
.scene-head > .scene-support > p { margin:0; font-size:clamp(1rem,1.15vw,1.25rem); line-height:1.45; }
.scene-support a { color:var(--eddm-accent); text-underline-offset:.15em; }
.scene-head > .scene-support[hidden], .scene-head > .scene-support > p[hidden] { display:none; }
.scene-canvas { grid-area:canvas; align-self:stretch; min-width:0; min-height:0; overflow:hidden;
  display:grid; place-items:center; contain:layout style; }
.scene-canvas > p:not(.lb), .scene-canvas > ul, .scene-canvas > ol, .scene-canvas > .table-wrap { display:none; }
.scene-canvas .lb, .scene-canvas h4 { display:none; }
.scene-canvas .visual-carousel { display:block; width:var(--scene-frame-width,100%); height:auto;
  max-width:min(100%,var(--scene-content-width)); max-height:100%; aspect-ratio:16/9; margin:0; }
.scene-canvas .visual-carousel-frame { height:100%; }
.scene-canvas [data-visual] { display:none; width:100%; height:100%;
  max-width:100%; max-height:100%;
  min-width:0; min-height:0; margin:0; opacity:1;
  transition:opacity var(--lecture-motion) ease,filter var(--lecture-motion) ease; }
.scene-canvas .visual-carousel [data-carousel-item][data-carousel-active="true"] { display:block;
  animation:scene-enter var(--lecture-motion) cubic-bezier(.2,.7,.2,1) both; }
.scene-canvas .visual-carousel figure.media[data-carousel-active="true"],
.scene-canvas .visual-carousel figure.yt[data-carousel-active="true"],
.scene-canvas .visual-carousel figure.course-embed[data-carousel-active="true"] { display:flex; flex-direction:column;
  align-items:center; justify-content:center; }
.scene-canvas [data-visual][data-scene-effect="replace"] { animation-name:scene-replace; }
.scene-canvas [data-visual][data-scene-effect="compare"],
.scene-canvas [data-visual][data-scene-effect="compose"] { animation-name:scene-carousel; }
.scene-canvas [data-visual][data-scene-active="true"] { will-change:transform,opacity; }
.scene-canvas [data-visual][data-scene-focus="true"],
.scene-canvas [data-visual][data-scene-live="true"] { filter:brightness(1.12) contrast(1.04); }
.lecture-scene[data-scene-effect="focus"] .scene-copy { opacity:.5; }
.scene-canvas figure.media { overflow:hidden; border:1px solid var(--eddm-line-strong);
  border-radius:.55rem; background:var(--eddm-paper); }
.scene-canvas .visual-carousel figure.media { border:0; border-radius:0; }
.scene-canvas figure.media img, .scene-canvas figure.media video { display:block; width:100%; height:100%;
  max-width:100%; max-height:100%; min-width:0; min-height:0; object-fit:contain; object-position:center;
  border:0; border-radius:0; background:var(--eddm-ink); }
.scene-canvas figure.media figcaption, .scene-canvas .yt figcaption,
.scene-canvas .course-embed figcaption { display:none; }
.scene-canvas .yt .frame { width:100%; max-height:100%; aspect-ratio:16/9; }
.scene-canvas .yt.tall .frame { width:auto; height:100%; aspect-ratio:9/16; }
.scene-canvas .visual-carousel .yt.tall .frame { width:100%; height:100%; aspect-ratio:16/9; }
.scene-canvas .course-embed iframe { display:block; width:100%; max-width:100%; max-height:100%;
  aspect-ratio:var(--course-embed-ratio,16/9); border:0; border-radius:.65rem; background:var(--eddm-raise); }
.scene-canvas pre { width:100%; height:100%; max-width:100%;
  max-height:100%; box-sizing:border-box; overflow:auto; margin:0; }
.scene-canvas pre { padding:clamp(1.15rem,2.2vw,2.4rem); border:1px solid var(--eddm-line-strong);
  border-radius:.55rem; background:color-mix(in srgb,var(--eddm-ink) 94%,var(--eddm-accent));
  color:var(--eddm-ivory); font-family:${DESIGN.font.mono}; font-size:clamp(.9rem,1.3vw,1.4rem);
  line-height:1.6; white-space:pre; }
.scene-canvas [data-media-host] { position:relative; }
.scene-media-status { display:none; place-items:center; width:100%; height:100%; min-height:12rem; padding:2rem;
  box-sizing:border-box; border:1px solid var(--eddm-line-strong); border-radius:.55rem;
  background:var(--eddm-carbon); color:var(--eddm-text); text-align:center; }
.scene-media-status span { display:block; max-width:32rem; font-size:clamp(.95rem,1.2vw,1.15rem); line-height:1.6; }
.scene-media-status button { margin-top:1rem; padding:.55rem .9rem; border:1px solid var(--eddm-accent-line);
  border-radius:.45rem; background:transparent; color:var(--eddm-ivory); font:inherit; cursor:pointer; }
.scene-canvas [data-media-state="loading"] > .scene-media-status,
.scene-canvas [data-media-state="error"] > .scene-media-status { display:grid; }
.scene-canvas [data-media-state="loading"] > .scene-media-status button { display:none; }
.scene-canvas [data-media-host][data-media-state="loading"] > img,
.scene-canvas [data-media-host][data-media-state="loading"] > video,
.scene-canvas [data-media-host][data-media-state="loading"] > iframe,
.scene-canvas [data-media-host][data-media-state="error"] > img,
.scene-canvas [data-media-host][data-media-state="error"] > video,
.scene-canvas [data-media-host][data-media-state="error"] > iframe { display:none; }
@keyframes scene-enter { from { opacity:0; transform:translateY(10px) scale(.988); } to { opacity:1; transform:none; } }
@keyframes scene-replace { from { opacity:0; transform:translateX(18px); } to { opacity:1; transform:none; } }
@keyframes scene-carousel { from { opacity:0; } to { opacity:1; } }
@keyframes scene-head { from { opacity:0; transform:translateY(-6px); } to { opacity:1; transform:none; } }
@media (max-width:1200px) {
  .lecture-deck { grid-template-columns:clamp(8.5rem,18vw,10rem) minmax(0,1fr); }
  .lecture-rail { padding-right:.5rem; padding-left:max(.5rem,env(safe-area-inset-left)); }
  .lecture-brand { justify-content:center; padding-right:0; padding-left:0; }
  .lecture-brand-copy, .lecture-actions button span { display:none; }
  .lecture-rail .lecture-map-item { grid-template-columns:1.15rem minmax(0,1fr); padding:.35rem .15rem; }
  .lecture-rail-foot button, .lecture-rail .theme-toggle { height:2rem; padding:0; }
  .lecture-progress { font-size:.58rem; letter-spacing:.02em; }
  .lecture-alert { left:calc(50% + 4.5rem); max-width:calc(100vw - 11rem); }
}
@media (max-width:900px) {
  .lecture-deck { grid-template-columns:6.5rem minmax(0,1fr); }
  .lecture-deck:not(.lecture-watch) .lecture-stage { padding-top:3.75rem; }
  .lecture-rail { padding-top:max(.65rem,env(safe-area-inset-top)); padding-right:.35rem;
    padding-bottom:max(.5rem,env(safe-area-inset-bottom)); padding-left:max(.35rem,env(safe-area-inset-left)); }
  .lecture-brand { padding-bottom:.55rem; }
  .lecture-map-list { padding:.45rem 0; }
  .lecture-rail .lecture-map-item { grid-template-columns:.9rem minmax(0,1fr); gap:.25rem; padding:.3rem .05rem; }
  .lecture-rail-foot { padding-top:.5rem; }
  .lecture-progress { margin-bottom:.4rem; padding-bottom:.4rem; }
  .lecture-rail-foot button, .lecture-rail .theme-toggle { height:1.8rem; }
  .lecture-scene, .lecture-map-thumb-scene { --scene-content-width:100%; --scene-visual-scale:.95;
    padding:clamp(.8rem,3.5vw,1.25rem); gap:.65rem; }
  .scene-meta { margin-bottom:.25rem; }
  .scene-index::after { width:1.4rem; }
  .scene-head h2 { font-size:clamp(1.5rem,7vw,2.35rem); }
  .scene-subtitle { margin-top:.3rem; font-size:1rem; line-height:1.35; }
  .scene-head > .scene-support > p { font-size:.9rem; }
  .scene-canvas { place-items:start center; }
  .scene-canvas figure.media[data-scene-visible="true"],
  .scene-canvas figure.yt[data-scene-visible="true"],
  .scene-canvas figure.course-embed[data-scene-visible="true"] { justify-content:flex-start; }
  .scene-canvas pre { padding:.85rem; font-size:.75rem; white-space:pre-wrap; overflow-wrap:anywhere; }
  .scene-canvas th, .scene-canvas td { padding:.5rem .55rem; font-size:.72rem; }
}
@media (max-width:600px) {
  .lecture-deck { grid-template-columns:4rem minmax(0,1fr); }
  .scene-title-row { flex-wrap:wrap; gap:.5rem; }
  .scene-title-row h2 { flex-basis:100%; }
  .lecture-rail { padding-right:.0625rem; padding-left:max(.0625rem,env(safe-area-inset-left)); }
  .lecture-map-list { padding-right:0; padding-left:0; }
  .lecture-scene, .lecture-map-thumb-scene { --scene-visual-scale:.97; padding:.75rem; }
  .lecture-rail .lecture-map-item { display:block; position:relative; padding-right:0; padding-left:0; }
  .lecture-rail .lecture-map-no { position:absolute; z-index:1; top:.3rem; left:.15rem; font-size:.5rem; }
  .lecture-rail-foot { min-width:0; }
  .lecture-actions { grid-template-columns:1fr; }
}
@media (max-height:650px) and (min-width:901px) {
  .lecture-brand { padding-bottom:.45rem; }
  .lecture-map-list { padding:.35rem .1rem; }
  .lecture-rail .lecture-map-item { padding:.3rem .2rem; }
  .lecture-rail-foot { padding-top:.45rem; }
  .lecture-progress { margin-bottom:.4rem; padding-bottom:.35rem; }
  .lecture-rail-foot button, .lecture-rail .theme-toggle { height:1.8rem; }
  .lecture-scene, .lecture-map-thumb-scene { --scene-visual-scale:1; padding:.75rem 1.25rem; gap:.5rem; }
  .scene-meta { margin-bottom:.25rem; }
  .scene-head h2 { font-size:clamp(1.75rem,3.1vw,2.8rem); }
  .scene-subtitle { margin-top:.2rem; font-size:.95rem; }
  .scene-head > .scene-support > p { font-size:.88rem; }
}
@media (prefers-reduced-motion:reduce) {
  .scene-canvas [data-visual][data-scene-visible="true"], .scene-head { animation:none; }
  .scene-copy { transition:none; }
}
`;

/**
 * 목차가 지금 보는 절을 따라간다.
 *
 * 강사가 화면을 띄워 놓고 설명하는 동안 수강생이 "지금 어디" 를 놓치면 따라오지 못한다.
 * IntersectionObserver 로 화면에 든 절을 잡아 목차에 표시만 한다.
 */
const COMMAND_SCRIPT = `
document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-command-copy]');
    if (!button) return;
    const code = button.closest('.command-box').querySelector('pre');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = '복사됨';
      setTimeout(() => { button.textContent = '복사'; }, 1800);
    } catch {
      const range = document.createRange(); range.selectNodeContents(code);
      const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
      button.textContent = '선택됨 · 직접 복사';
    }
});`;

const TOC_SCRIPT = `
(() => {
  const toc = document.querySelector(".toc");
  if (!toc) return;
  // 좁은 화면에서는 접어 둔다. 열 줄이 펼쳐지면 본문에 닿기까지 두 화면을 스크롤한다.
  const narrow = () => matchMedia("(max-width:1200px)").matches;
  if (narrow()) toc.removeAttribute("open");
  // 목차에서 뛰면 그 자리에서 다시 접는다. 펼친 채로 두면 본문을 가린다.
  toc.addEventListener("click", (e) => {
    const link = e.target.closest?.("a[data-to]");
    if (narrow() && link) {
      e.preventDefault();
      toc.removeAttribute("open");
      history.pushState(null, "", link.hash);
      requestAnimationFrame(() => document.getElementById(link.dataset.to)?.scrollIntoView({block:"start"}));
    }
  });
  if (!("IntersectionObserver" in window)) return;
  const links = new Map();
  toc.querySelectorAll("a[data-to]").forEach((a) => links.set(a.dataset.to, a));
  const seen = new Set();
  const mark = () => {
    let top = null;
    for (const id of links.keys()) if (seen.has(id)) { top = id; break; }
    links.forEach((a, id) => a.classList.toggle("on", id === top));
    if (top) {
      const a = links.get(top);
      const box = (toc.closest(".notebook-rail") || toc).getBoundingClientRect();
      const r = a.getBoundingClientRect();
      if (!narrow() && !toc.querySelector('[data-notebook-open][aria-expanded="true"]') && (r.top < box.top || r.bottom > box.bottom)) a.scrollIntoView({ block: "nearest" });
    }
  };
  const at = document.querySelector(".toc-at");
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) seen.add(e.target.id);
      else seen.delete(e.target.id);
    }
    mark();
    // 목차 머리의 "3 / 10". 지금 몇 번째인지 숫자로도 말해 준다.
    if (at) {
      let n = 0;
      let i = 0;
      for (const id of links.keys()) { i += 1; if (seen.has(id)) { n = i; break; } }
      if (n) at.textContent = n + " / " + links.size;
    }
  }, { rootMargin: "0px 0px -65% 0px" });
  document.querySelectorAll("article h2[id]").forEach((h) => io.observe(h));

  // 읽은 만큼 차는 띠. 글이 길어서 어디쯤인지 감이 없으면 지친다.
  const bar = document.querySelector(".prog i");
  if (bar) {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + "%";
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    onScroll();
  }
})();
`;

const ZOOM_SCRIPT = `
const z = document.getElementById("zoom");
document.addEventListener("click", (e) => {
  const t = e.target;
  const play = t.closest ? t.closest("button.ytplay") : null;
  if (play) {
    const f = document.createElement("iframe");
    const at = play.dataset.start ? "&start=" + play.dataset.start : "";
    f.src = "https://www.youtube-nocookie.com/embed/" + play.dataset.yt + "?autoplay=1&rel=0&playsinline=1" + at;
    f.title = play.dataset.label || "YouTube 영상";
    f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.allowFullscreen = true;
    play.replaceWith(f);
    return;
  }
  if (t.tagName === "IMG" && t.closest("article")) {
    z.querySelector("img").src = t.src;
    z.querySelector("img").alt = t.alt;
    z.classList.add("on");
  } else if (z.classList.contains("on")) {
    z.classList.remove("on");
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") z.classList.remove("on"); });
`;

/**
 * 용어 툴팁의 탭 토글. 호버가 없는 화면(태블릿, 휴대전화)에서는 탭이 유일한 길이다.
 * 다른 용어를 탭하거나 빈 곳을 탭하면 열려 있던 것을 닫는다. 툴팁이 두 개 겹치면 못 읽는다.
 */
const TERM_SCRIPT = `
document.addEventListener("click", (e) => {
  const t = e.target.closest ? e.target.closest(".term") : null;
  document.querySelectorAll(".term.on").forEach((el) => { if (el !== t) el.classList.remove("on"); });
  if (t) t.classList.toggle("on");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".term.on").forEach((el) => el.classList.remove("on"));
});
`;

/**
 * pyproc 이 고정한 Pyodide 배포판. `site/src/pymachine.ts` 와 **같은 판이어야 한다.**
 * 블로그 실행 칸과 강의장 실행 칸이 다른 파이썬을 돌리면 같은 코드가 다르게 동작한다.
 */
const ENGINE = "https://cdn.jsdelivr.net/pyodide/v314.0.2/full/";

/**
 * 실행 칸을 살린다.
 *
 * **페이지 전체가 파이썬 머신 하나를 나눠 쓴다.** 004 는 실행 칸이 일곱 개인데 칸마다
 * 부팅하면 강의가 멈춘다. 처음 실행을 누를 때만 받아 오고 그 뒤로는 즉시 돈다.
 *
 * 미리 부팅하지 않는 것도 일부러다. 수강생이 글만 읽고 지나가는 편이 훨씬 많은데
 * 페이지를 열자마자 수십 MB 를 받으면 강의장 전체가 느려진다.
 *
 * **머신이 하나이므로 실행도 한 번에 하나씩 한다.** `setStdout` 은 머신 전체에 걸리는
 * 설정이라 두 칸이 겹쳐 돌면 나중에 건 칸이 앞 칸의 출력까지 가져간다. 앞 칸은 빈 출력이
 * 되고 뒤 칸은 남의 줄이 섞인다. 첫 실행은 파이썬을 받느라 오래 걸려서 그동안 다음 칸을
 * 누르는 일이 실제로 일어난다. 그래서 누른 순서대로 줄을 세우고 눌린 칸의 실행 버튼을
 * 잠근다. 기다리는 칸은 순서를 기다린다고 말해 눌린 것이 보이게 한다.
 */
const CELL_SCRIPT = `
(() => {
  const cells = document.querySelectorAll("[data-cell]");
  if (!cells.length) return;
  const editCodeIndent = ${editCodeIndent.toString()};
  const codeKeyAction = ${codeKeyAction.toString()};
  let booting = null;
  const boot = () => {
    if (!booting) {
      booting = import("${ENGINE}pyodide.mjs")
        .then((m) => m.loadPyodide({ indexURL: "${ENGINE}" }))
        .catch((e) => { booting = null; throw e; });
    }
    return booting;
  };
  let queue = Promise.resolve();
  let pending = 0;
  /**
   * 누른 순서대로 하나씩 돌린다.
   *
   * 다른 칸의 버튼은 잠그지 않는다. 잠그면 도는 동안 누른 클릭이 아무 일도 없이 사라져서
   * 수강생은 버튼이 고장 난 것으로 본다. 눌린 칸은 줄에 세우고 기다린다고 말해 준다.
   */
  const enqueue = (job) => {
    pending += 1;
    const done = () => { pending -= 1; };
    queue = queue.then(job).then(done, done);
    return queue;
  };
  cells.forEach((cell) => {
    const ta = cell.querySelector("[data-code]");
    const out = cell.querySelector("[data-out]");
    const box = cell.querySelector("[data-output]");
    const st = cell.querySelector("[data-state]");
    const run = cell.querySelector("[data-run]");
    const reset = cell.querySelector("[data-reset]");
    if (!ta || !out || !st || !run) return;
    const first = ta.value;
    let tabNavigation = false;
    const fit = () => {
      if (!ta.offsetWidth) return;
      ta.rows = Math.max(2, ta.value.split("\\n").length);
      ta.style.height = "auto";
      const bar = ta.offsetHeight - ta.clientHeight;
      ta.style.height = (ta.scrollHeight + bar) + "px";
    };
    const changed = () => { if (reset) reset.hidden = ta.value === first; };
    ta.addEventListener("keydown", (event) => {
      const action = codeKeyAction(event);
      if (action === "release") {
        tabNavigation = true;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "Tab" && tabNavigation) { tabNavigation = false; return; }
      tabNavigation = false;
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === "run") { if (!run.disabled && !event.repeat) run.click(); return; }
      const edit = editCodeIndent(ta.value, ta.selectionStart, ta.selectionEnd, action === "outdent");
      ta.value = edit.code;
      ta.setSelectionRange(edit.selectionStart, edit.selectionEnd);
      ta.dispatchEvent(new Event("input", { bubbles:true }));
    });
    ta.addEventListener("blur", () => { tabNavigation = false; });
    ta.addEventListener("input", () => { fit(); changed(); });
    new ResizeObserver(fit).observe(ta.parentElement);
    fit();
    changed();
    if (reset) reset.addEventListener("click", () => { ta.value = first; fit(); changed(); ta.focus(); });
    run.addEventListener("click", () => {
      if (run.disabled) return;
      const submittedCode = ta.value;
      run.disabled = true;
      run.setAttribute("aria-busy", "true");
      cell.classList.remove("bad");
      cell.dataset.cellState = "waiting";
      out.textContent = "";
      if (box) box.hidden = false;
      st.textContent = pending ? "앞 칸이 끝나기를 기다립니다" : booting ? "실행 중" : "파이썬을 처음 받는 중입니다";
      enqueue(async () => {
        cell.dataset.cellState = "running";
        st.textContent = booting ? "실행 중" : "파이썬을 처음 받는 중입니다";
        try {
          const py = await boot();
          st.textContent = "실행 중";
          const lines = [];
          py.setStdout({ batched: (s) => lines.push(s) });
          py.setStderr({ batched: (s) => lines.push(s) });
          const value = await py.runPythonAsync(submittedCode);
          if (value !== undefined && value !== null) lines.push(String(value));
          out.textContent = lines.length ? lines.join("\\n") : "(나온 값이 없습니다)";
          st.textContent = "완료";
          cell.dataset.cellState = "done";
        } catch (e) {
          out.textContent = e && e.message ? e.message : String(e);
          st.textContent = "오류";
          cell.classList.add("bad");
          cell.dataset.cellState = "error";
        } finally {
          run.disabled = false;
          run.setAttribute("aria-busy", "false");
        }
      });
    });
  });
})();
`;

const CAROUSEL_SCRIPT = `
(() => {
  document.addEventListener("play", (event) => {
    if (!(event.target instanceof HTMLMediaElement)) return;
    document.querySelectorAll("video, audio").forEach((media) => {
      if (media !== event.target && !media.paused) media.pause();
    });
  }, true);
  const mount = (root) => {
    const items = [...root.querySelectorAll(":scope > .visual-carousel-frame > .visual-carousel-track > [data-carousel-item]")];
    if (!items.length) return;
    const controls = [...document.querySelectorAll("[data-carousel-for]")].find((node) => node.dataset.carouselFor === root.id);
    const previous = controls?.querySelector("[data-carousel-prev]");
    const next = controls?.querySelector("[data-carousel-next]");
    const status = controls?.querySelector("[data-carousel-status]");
    const supports = [...root.querySelectorAll(":scope > [data-carousel-support]")];
    const lectureSupport = root.closest(".lecture-scene")?.querySelector(":scope > .scene-head > [data-carousel-support]");
    if (lectureSupport) supports.push(lectureSupport);
    const descriptions = supports.flatMap((support) => [...support.querySelectorAll("[data-carousel-description]")]);
    let at = 0;
    const show = (nextAt, notify = true) => {
      at = Math.max(0, Math.min(items.length - 1, Number(nextAt) || 0));
      items.forEach((item, index) => {
        const active = index === at;
        if (!active) item.querySelectorAll("video, audio").forEach((media) => media.pause());
        item.hidden = !active;
        item.setAttribute("aria-hidden", active ? "false" : "true");
        item.toggleAttribute("inert", !active);
        if (active) item.dataset.carouselActive = "true";
        else delete item.dataset.carouselActive;
      });
      root.dataset.carouselAt = String(at);
      if (status) status.textContent = String(at + 1) + " / " + String(items.length);
      if (previous) previous.disabled = at === 0;
      if (next) next.disabled = at === items.length - 1;
      descriptions.forEach((description) => {
        const active = Number(description.dataset.carouselDescription) === at + 1;
        description.hidden = !active;
        description.setAttribute("aria-hidden", active ? "false" : "true");
        if (active) description.dataset.carouselDescriptionActive = "true";
        else delete description.dataset.carouselDescriptionActive;
      });
      if (notify) root.dispatchEvent(new CustomEvent("carouselchange", {
        bubbles:true,
        detail:{ index:at, count:items.length },
      }));
    };
    previous?.addEventListener("click", () => show(at - 1));
    next?.addEventListener("click", () => show(at + 1));
    root.addEventListener("carouselshow", (event) => show(event.detail?.index, event.detail?.notify !== false));
    root.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") { event.preventDefault(); event.stopPropagation(); show(at - 1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); show(at + 1); }
    });
    if (items.length > 1) {
      const frame = root.querySelector(".visual-carousel-frame");
      let pointerStart = null;
      frame?.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.target.closest("button, a, input, textarea, video, iframe, .cell")) return;
        pointerStart = { x:event.clientX, y:event.clientY };
        event.stopPropagation();
      });
      frame?.addEventListener("pointerup", (event) => {
        if (!pointerStart || !event.isPrimary) return;
        const dx = event.clientX - pointerStart.x;
        const dy = event.clientY - pointerStart.y;
        pointerStart = null;
        event.stopPropagation();
        if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
        show(dx < 0 ? at + 1 : at - 1);
      });
      frame?.addEventListener("pointercancel", (event) => {
        pointerStart = null;
        event.stopPropagation();
      });
    }
    show(0, false);
  };
  document.querySelectorAll("[data-visual-carousel]").forEach(mount);
})();
`;

/**
 * H2 장면과 선언된 beat를 한 장표와 16:9 시각물 캐러셀의 전체화면 강의 흐름으로 실행한다.
 *
 * 발표자 노트, 발표자 분리 창, 발표 시간은 계약 3 과 함께 걷어냈다 (2026-08-31 운영자 지시).
 * 브라우저는 각 H2의 첫 beat를 초기 화면으로 투영한다. 장표 내부 효과 이동은 만들지 않고
 * 왼쪽 화면 축소판과 키보드는 H2 장표 사이만 이동한다.
 */
const LECTURE_SCRIPT = `
(() => {
 const initialize = () => {
  const deck = document.querySelector("[data-lecture-deck]");
  const openButton = document.querySelector("[data-lecture-open]");
  const watchButton = document.querySelector("[data-lecture-watch]");
  if (!deck || !openButton) return;
  const scenes = [...deck.querySelectorAll(".lecture-scene")];
  if (!scenes.length) return;
  if (scenes.some((scene) => scene.dataset.sceneRuntime !== deck.dataset.lectureRuntime)) return;
  const progress = deck.querySelector("[data-lecture-progress]");
  const mapList = deck.querySelector("[data-lecture-map-list]");
  const fullscreenButton = deck.querySelector("[data-lecture-fullscreen]");
  const alert = deck.querySelector("[data-lecture-alert]");
  const status = deck.querySelector("[data-lecture-status]");
  let sceneAt = 0;
  let frameAt = 0;
  let beforeHash = "";
  let opened = false;
  let watching = false;
  const videos = scenes.map(scene => scene.querySelector('[data-carousel-item] video'));
  const canWatch = videos.every(Boolean);
  if (watchButton) watchButton.hidden = !canWatch;
  const resources = deck.querySelector('[data-lecture-resources]');
  const resourceBody = deck.querySelector('[data-lecture-resource-body]');
  const resourceButton = deck.querySelector('[data-lecture-resource-open]');
  const chapterSelect = deck.querySelector('[data-lecture-chapters]');
  const headings = [...document.querySelectorAll('article h2[id]')];
  const resourceNodes = headings.map(heading => {
    const nodes = [];
    for (let node = heading.nextElementSibling; node && node.tagName !== 'H2'; node = node.nextElementSibling) nodes.push(node);
    return nodes;
  });
  const fillResources = () => {
    resourceBody.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = scenes[sceneAt].querySelector('h2')?.textContent || '실습 자료';
    resourceBody.append(title);
    const hint = document.createElement('p');
    resourceBody.append(hint);
    const seenLinks = new Set();
    for (const node of resourceNodes[sceneAt] || []) {
      if (node.matches('.command-box')) resourceBody.append(node.cloneNode(true));
      else node.querySelectorAll('.command-box').forEach(box => resourceBody.append(box.cloneNode(true)));
      node.querySelectorAll('a[href]').forEach(link => {
        if (link.querySelector('img, video') || !link.textContent.trim() || seenLinks.has(link.href)) return;
        seenLinks.add(link.href);
        const copy = link.cloneNode(true);
        copy.target = '_blank'; copy.rel = 'noopener';
        const line = document.createElement('p'); line.append(copy); resourceBody.append(line);
      });
    }
    const hasCommands = Boolean(resourceBody.querySelector('.command-box:not(.command-prompt)'));
    const hasPrompts = Boolean(resourceBody.querySelector('.command-prompt'));
    hint.textContent = hasCommands && hasPrompts ? '명령은 내 컴퓨터에서 실행하고, 요청은 AI에 전달합니다.'
      : hasCommands ? '명령을 복사해 내 컴퓨터에서 실행합니다.'
      : hasPrompts ? '요청 내용을 복사해 AI에 전달합니다.'
      : seenLinks.size ? '이 섹션의 참고 자료를 확인하세요'
      : '이 섹션에는 별도 실습 자료가 없습니다.';
    if (videos[sceneAt]) hint.textContent += ' 영상을 계속 보려면 자료를 닫고 재생하세요';
  };
  const closeResources = () => { resources.hidden = true; resourceButton.setAttribute('aria-expanded', 'false'); resourceButton.focus(); };
  resourceButton.addEventListener('click', () => {
    if (!resources.hidden) { closeResources(); return; }
    videos[sceneAt]?.pause(); fillResources(); resources.hidden = false;
    resourceButton.setAttribute('aria-expanded', 'true'); resources.querySelector('button').focus();
  });
  deck.querySelector('[data-lecture-resource-close]').addEventListener('click', closeResources);
  scenes.forEach((scene, index) => {
    const option = document.createElement('option'); option.value = String(index);
    option.textContent = String(index + 1).padStart(2, '0') + ' · ' + scene.querySelector('h2').textContent;
    chapterSelect.append(option);
    videos[index]?.addEventListener('ended', () => {
      if (!opened || !watching || sceneAt !== index) return;
      if (index < scenes.length - 1) showScene(index + 1);
      else showAlert('강의가 끝났습니다.');
    });
  });
  chapterSelect.addEventListener('change', () => showScene(Number(chapterSelect.value)));
  let alertTimer = null;

  const showAlert = (message) => {
    if (!alert) return;
    if (alertTimer) clearTimeout(alertTimer);
    alert.textContent = message;
    alert.hidden = false;
    alertTimer = setTimeout(() => {
      alert.hidden = true;
      alert.textContent = "";
      alertTimer = null;
    }, 6000);
  };

  const framesOf = (scene) => {
    try { return JSON.parse(scene.dataset.timeline || "[]"); }
    catch { return []; }
  };
  const mapScenes = scenes.map((scene, sceneIndex) => ({
    scene,
    sceneIndex,
    frame:framesOf(scene)[0] || { visible:[1] },
  }));
  const replicaOf = (scene, frame) => {
    const replica = scene.cloneNode(true);
    replica.classList.add("lecture-map-thumb-scene");
    replica.classList.remove("lecture-scene", "on");
    replica.setAttribute("aria-hidden", "true");
    replica.setAttribute("inert", "");
    replica.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    replica.querySelectorAll("[aria-labelledby], [aria-describedby]").forEach((node) => {
      node.removeAttribute("aria-labelledby");
      node.removeAttribute("aria-describedby");
    });
    replica.querySelectorAll("a, button, input, textarea, select, video, iframe, [contenteditable]").forEach((node) => {
      node.tabIndex = -1;
      if (node.matches("video")) {
        node.muted = true;
        node.removeAttribute("autoplay");
      }
      if (node.matches("iframe")) node.loading = "lazy";
    });
    const cue = replica.querySelector("[data-scene-cue]");
    if (cue) cue.textContent = frame?.cue || "";
    const items = [...replica.querySelectorAll("[data-visual-carousel] [data-carousel-item]")];
    const visibleId = Number(frame?.visible?.[0]);
    let activeAt = items.findIndex((item) => Number(item.dataset.visual) === visibleId);
    if (activeAt < 0) activeAt = 0;
    items.forEach((item, itemIndex) => {
      const active = itemIndex === activeAt;
      item.hidden = !active;
      item.setAttribute("aria-hidden", active ? "false" : "true");
      item.toggleAttribute("inert", !active);
      if (active) item.dataset.carouselActive = "true";
      else delete item.dataset.carouselActive;
    });
    replica.querySelectorAll("[data-carousel-description]").forEach((description, descriptionIndex) => {
      const active = descriptionIndex === activeAt;
      description.hidden = !active;
      description.setAttribute("aria-hidden", active ? "false" : "true");
      if (active) description.dataset.carouselDescriptionActive = "true";
      else delete description.dataset.carouselDescriptionActive;
    });
    return replica;
  };
  const mapItems = mapScenes.map(({ scene, sceneIndex, frame }, index) => {
    const button = document.createElement("div");
    const number = document.createElement("span");
    const thumb = document.createElement("span");
    const stage = document.createElement("span");
    const replica = replicaOf(scene, frame);
    button.className = "lecture-map-item";
    button.dataset.lectureMapScene = String(sceneIndex);
    button.setAttribute("role", "button");
    button.tabIndex = 0;
    number.className = "lecture-map-no";
    number.textContent = String(index + 1).padStart(2, "0");
    thumb.className = "lecture-map-thumb";
    stage.className = "lecture-map-thumb-stage";
    stage.append(replica);
    thumb.append(stage);
    const title = scene.querySelector("h2")?.textContent.trim() || "강의 장면";
    button.setAttribute("aria-label", number.textContent + " " + title);
    button.append(number, thumb);
    const label = document.createElement('span');
    label.className = 'lecture-map-title'; label.textContent = title; button.append(label);
    const activate = () => {
      showScene(sceneIndex);
      deck.focus({ preventScroll:true });
    };
    button.addEventListener("click", activate);
    button.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    });
    mapList.append(button);
    return button;
  });
  let currentMapItem = null;
  const syncMap = () => {
    const current = mapItems[sceneAt];
    if (current !== currentMapItem) {
      currentMapItem?.removeAttribute("aria-current");
      current?.setAttribute("aria-current", "step");
      currentMapItem = current;
    }
    current?.scrollIntoView({ block:"nearest" });
  };
  const visualCatalog = new Map(scenes.map((scene) => {
    const visuals = [...scene.querySelectorAll("[data-visual]")];
    return [scene, { visuals, byId: new Map(visuals.map((visual) => [Number(visual.dataset.visual), visual])) }];
  }));
  const targetsOf = (scene, beat) => beat.targets.map((n) => visualCatalog.get(scene)?.byId.get(n)).filter(Boolean);
  const allVisuals = (scene) => visualCatalog.get(scene)?.visuals || [];
  const visualScaleOf = (scene) => Number.parseFloat(getComputedStyle(scene).getPropertyValue("--scene-visual-scale")) || 1;
  let thumbLayoutKey = "";
  const syncThumbs = () => {
    const stageBox = deck.querySelector(".lecture-stage")?.getBoundingClientRect();
    if (!stageBox?.width || !stageBox?.height) return;
    const thumbWidth = mapItems[0]?.querySelector(".lecture-map-thumb")?.clientWidth || 0;
    const layoutKey = [stageBox.width, stageBox.height, thumbWidth].join(":");
    // 축소판의 내용은 고정이다. 장표를 넘길 때마다 모든 복제본의 스타일을 지웠다
    // 다시 재면 각 장표마다 동기 레이아웃이 생긴다. 실제 크기가 바뀔 때만 배치한다.
    if (layoutKey === thumbLayoutKey) return;
    thumbLayoutKey = layoutKey;
    const stageRatio = stageBox?.width > 0 && stageBox?.height > 0 ? stageBox.width / stageBox.height : 16 / 9;
    if (stageBox?.width > 0 && stageBox?.height > 0) {
      deck.style.setProperty("--lecture-stage-ratio", String(stageRatio));
    }
    mapItems.forEach((item) => {
      const thumb = item.querySelector(".lecture-map-thumb");
      const replica = item.querySelector(".lecture-map-thumb-scene");
      if (!thumb || !replica || !stageBox?.width || !stageBox?.height) return;
      const thumbWidth = thumb?.getBoundingClientRect().width || 0;
      if (thumbWidth > 0) thumb.style.height = Math.round(thumbWidth / stageRatio) + "px";
      replica.style.width = Math.round(stageBox.width) + "px";
      replica.style.height = Math.round(stageBox.height) + "px";
      replica.style.transform = "none";
      replica.style.removeProperty("--scene-frame-width");
      const canvas = replica.querySelector(".scene-canvas");
      const visual = replica.querySelector(".visual-carousel");
      const width = Math.min(canvas?.clientWidth || 0, visual?.clientWidth || 0, (canvas?.clientHeight || 0) * 16 / 9)
        * visualScaleOf(replica);
      if (width > 0) replica.style.setProperty("--scene-frame-width", Math.round(width) + "px");
      const scale = Math.min(thumb.clientWidth / stageBox.width, thumb.clientHeight / stageBox.height);
      if (scale > 0) replica.style.transform = "scale(" + scale + ")";
    });
  };
  const sceneWidthKeys = new Map();
  const syncSceneWidth = () => {
    const scene = scenes[sceneAt];
    const canvas = scene?.querySelector(".scene-canvas");
    const visual = scene?.querySelector(".visual-carousel");
    if (!scene || !canvas || !visual) return;
    const stageBox = deck.querySelector(".lecture-stage")?.getBoundingClientRect();
    if (!stageBox?.width || !stageBox?.height) return;
    const scale = visualScaleOf(scene);
    const headHeight = scene.querySelector(".scene-head")?.offsetHeight || 0;
    const layoutKey = [stageBox.width, stageBox.height, headHeight, scale].join(":");
    // 장표를 다시 열어도 무대 크기가 같으면 이미 측정한 프레임 폭을 재사용한다.
    // 매 전환마다 폭을 지우고 다시 읽는 동기 레이아웃을 만들지 않는다.
    if (sceneWidthKeys.get(scene) === layoutKey) return;
    scene.style.removeProperty("--scene-frame-width");
    const canvasBox = canvas.getBoundingClientRect();
    const visualBox = visual.getBoundingClientRect();
    const width = Math.min(canvasBox.width, visualBox.width, canvasBox.height * 16 / 9) * scale;
    if (width > 0) {
      scene.style.setProperty("--scene-frame-width", Math.round(width) + "px");
      sceneWidthKeys.set(scene, layoutKey);
    }
  };
  const syncLayout = () => {
    syncSceneWidth();
    syncThumbs();
  };
  document.fonts.ready.then(() => {
    thumbLayoutKey = "";
    sceneWidthKeys.clear();
    syncLayout();
  });
  const flag = (node, name, on, value = "true") => {
    if (on) {
      if (node.dataset[name] !== value) node.dataset[name] = value;
    } else if (node.dataset[name] !== undefined) delete node.dataset[name];
  };
  const hideAll = (scene) => allVisuals(scene).forEach((visual) => {
    visual.querySelectorAll("video, audio").forEach((media) => media.pause());
    delete visual.dataset.sceneVisible;
    delete visual.dataset.sceneEffect;
    delete visual.dataset.sceneActive;
    delete visual.dataset.sceneFocus;
    delete visual.dataset.sceneLive;
  });
  const mediaHosts = new Map();
  const bindMedia = (media) => {
    if (mediaHosts.has(media)) return;
    const host = media.closest("figure.media, figure.course-embed") || media.parentElement;
    if (!host) return;
    host.dataset.mediaHost = "true";
    const box = document.createElement("div");
    box.className = "scene-media-status";
    box.dataset.mediaStatus = "";
    box.setAttribute("role", "status");
    const message = document.createElement("span");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "다시 불러오기";
    box.append(message, retry);
    host.insertBefore(box, host.querySelector("figcaption"));
    let timer = 0;
    const set = (state, text) => {
      clearTimeout(timer);
      host.dataset.mediaState = state;
      message.textContent = text;
    };
    const loading = () => {
      clearTimeout(timer);
      delete host.dataset.mediaState;
      timer = setTimeout(() => { set("loading", ""); box.setAttribute("aria-label", "이미지 로딩"); }, 350);
    };
    const ready = () => {
      set("ready", "");
      requestAnimationFrame(syncLayout);
    };
    const failed = () => set("error", "시각물을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요");
    const sourceUrl = media.getAttribute("src") || media.getAttribute("data-src") || "";
    retry.addEventListener("click", () => {
      if (!sourceUrl) return;
      loading();
      media.removeAttribute("src");
      if (media.load) media.load();
      requestAnimationFrame(() => {
        media.setAttribute("src", sourceUrl);
        if (media.load) media.load();
      });
    });
    const readyEvent = media.matches("video") ? "loadeddata" : "load";
    media.addEventListener(readyEvent, ready);
    media.addEventListener("error", failed);
    mediaHosts.set(media, { host, ready, failed, loading });
    if (media.matches("img") && media.hasAttribute("src") && media.complete) {
      if (media.naturalWidth > 0) ready();
      else failed();
    } else if (media.matches("video") && media.readyState >= 1) ready();
    else loading();
  };
  scenes.forEach((scene) => scene.querySelectorAll("img, video, .course-embed > iframe").forEach(bindMedia));
  const decodedSources = new WeakMap();
  let thumbs = null;
  const prime = (scene) => {
    if (!scene) return;
    scene.querySelectorAll("img").forEach((img) => {
      if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
      const source = img.currentSrc || img.src;
      if (decodedSources.get(img) === source) return;
      img.loading = "eager";
      decodedSources.set(img, source);
      img.decode?.().catch(() => decodedSources.delete(img));
    });
  };
  let paintFrame = 0;
  const markPaint = () => {
    deck.dataset.scenePhase = "painting";
    cancelAnimationFrame(paintFrame);
    paintFrame = requestAnimationFrame(() => {
      paintFrame = requestAnimationFrame(() => {
        syncLayout();
        deck.dataset.scenePhase = "ready";
        deck.dispatchEvent(new CustomEvent("lectureframe", { detail: { scene: sceneAt, frame: frameAt } }));
      });
    });
  };

  const trigger = (visual, effect) => {
    if (effect === "run") {
      const play = visual.matches("button.ytplay") ? visual : visual.querySelector("button.ytplay");
      const video = visual.matches("video") ? visual : visual.querySelector("video");
      const run = visual.querySelector("[data-run]");
      if (play) play.click();
      else if (video) video.play().catch(() => mediaHosts.get(video)?.failed());
      else if (run && !run.disabled) run.click();
    }
    if (effect === "simulate") {
      visual.dataset.sceneLive = "true";
      const control = visual.querySelector("button, input, textarea, iframe") || visual;
      if (control.focus) control.focus({ preventScroll:true });
    }
  };
  const totalSlides = scenes.length;
  const globalSlide = () => sceneAt + 1;
  const announce = (scene, frame) => {
    if (!status) return;
    const title = scene.querySelector("h2")?.textContent.trim() || "강의 장면";
    status.textContent = "화면 " + globalSlide() + " / " + totalSlides + " · " + title
      + (frame?.cue ? " · " + frame.cue : "");
  };

  const apply = (fire = false) => {
    const scene = scenes[sceneAt];
    const frames = framesOf(scene);
    const frame = frames[0] || null;
    const visible = new Set(frame?.visible || []);
    const focused = new Set(frame?.focus || []);
    const active = new Set(frame?.targets || []);
    const interacting = new Set(frame?.interaction || []);
    const cue = scene.querySelector("[data-scene-cue]");
    flag(scene, "sceneEffect", Boolean(frame), frame?.effect || "");
    if (cue) cue.textContent = frame?.cue || "";
    allVisuals(scene).forEach((visual) => {
      const id = Number(visual.dataset.visual);
      const isVisible = visible.has(id);
      const isActive = active.has(id);
      flag(visual, "sceneVisible", isVisible);
      flag(visual, "sceneActive", isActive);
      flag(visual, "sceneFocus", focused.has(id));
      flag(visual, "sceneLive", interacting.has(id));
      flag(visual, "sceneEffect", isActive, frame?.effect || "");
    });
    const carousel = scene.querySelector("[data-visual-carousel]");
    carousel?.dispatchEvent(new CustomEvent("carouselshow", { detail:{ index:frameAt, notify:false } }));
    if (fire && frame && (frame.effect === "run" || frame.effect === "simulate")) {
      targetsOf(scene, frame).forEach((visual) => trigger(visual, frame.effect));
    }
    const current = globalSlide();
    const ratio = totalSlides > 1 ? (current - 1) / (totalSlides - 1) : 1;
    progress.style.setProperty("--eddm-lecture-progress", (ratio * 100).toFixed(2) + "%");
    progress.textContent = String(current).padStart(2, "0") + " / " + String(totalSlides).padStart(2, "0");
    progress.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    syncMap();
    history.replaceState(null, "", "#lecture=" + scene.dataset.scene + "." + (frameAt + 1));
    announce(scene, frame);
    markPaint();
  };

  const showScene = (nextScene, fire = false, visualIndex = 0) => {
    sceneAt = Math.max(0, Math.min(scenes.length - 1, nextScene));
    frameAt = Math.max(0, Math.min(allVisuals(scenes[sceneAt]).length - 1, visualIndex));
    scenes.forEach((scene, index) => {
      const active = index === sceneAt;
      if (scene.classList.contains("on") === active && scene.getAttribute("aria-hidden") === String(!active)) return;
      scene.classList.toggle("on", active);
      scene.setAttribute("aria-hidden", String(!active));
      scene.toggleAttribute("inert", !active);
      if (!active) hideAll(scene);
    });
    prime(scenes[sceneAt]);
    prime(scenes[sceneAt + 1]);
    apply(fire);
    chapterSelect.value = String(sceneAt);
    if (watching) {
      resources.hidden = true; resourceButton.setAttribute('aria-expanded', 'false');
      const video = videos[sceneAt];
      if (video.ended) video.currentTime = 0;
      video.play().catch(() => showAlert('영상의 재생 버튼을 누르면 강의가 시작됩니다.'));
    }
  };

  const next = () => {
    if (sceneAt < scenes.length - 1) showScene(sceneAt + 1, true);
  };
  const prev = () => {
    if (sceneAt > 0) showScene(sceneAt - 1);
  };

  const syncFullscreen = () => {
    const active = document.fullscreenElement === deck;
    fullscreenButton.hidden = !deck.requestFullscreen;
    fullscreenButton.setAttribute("aria-pressed", active ? "true" : "false");
    fullscreenButton.setAttribute("aria-label", active ? "전체화면 종료" : "전체화면 시작");
    fullscreenButton.title = active ? "전체화면 종료" : "전체화면 시작";
  };

  const toggleFullscreen = async () => {
    if (!deck.requestFullscreen) return;
    if (document.fullscreenElement === deck) await document.exitFullscreen().catch(() => {});
    else await deck.requestFullscreen().catch(() => {
      if (status) status.textContent = "브라우저에서 전체화면을 시작하지 못했습니다";
      showAlert("브라우저에서 전체화면을 시작하지 못했습니다");
    });
    syncFullscreen();
  };

  const close = async () => {
    if (!opened) return;
    deck.querySelectorAll("video, audio").forEach((media) => media.pause());
    opened = false;
    thumbs?.disconnect();
    watching = false;
    deck.classList.remove('lecture-watch');
    deck.hidden = true;
    document.body.classList.remove("lecture-on");
    if (document.fullscreenElement === deck) await document.exitFullscreen().catch(() => {});
    history.replaceState(null, "", beforeHash || location.pathname + location.search);
    syncFullscreen();
    openButton.focus();
  };

  const nearestScene = () => {
    const headings = [...document.querySelectorAll("article h2[id]")];
    let found = 0;
    headings.forEach((heading, index) => { if (heading.getBoundingClientRect().top <= innerHeight * .45) found = index; });
    return found;
  };

  const open = async (fromHash = false, watch = false) => {
    if (opened) return;
    document.querySelectorAll(".lesson-video video, article video, article audio").forEach((media) => media.pause());
    opened = true;
    watching = watch && canWatch;
    deck.classList.toggle('lecture-watch', watching);
    resources.hidden = true;
    sceneWidthKeys.clear(); thumbLayoutKey = '';
    if (!fromHash) beforeHash = location.hash && !location.hash.startsWith("#lecture=") ? location.hash : location.pathname + location.search;
    deck.hidden = false;
    thumbs = new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) { prime(entry.target); thumbs.unobserve(entry.target); } }, { root: mapList, rootMargin: "100px" });
    mapItems.forEach(item => thumbs.observe(item));
    document.body.classList.add("lecture-on");
    let targetScene = watching ? 0 : nearestScene();
    let targetVisual = 0;
    const saved = location.hash.match(/^#lecture=(s\\d+)\\.(\\d+)$/);
    if (saved && !watching) {
      const found = scenes.findIndex((scene) => scene.dataset.scene === saved[1]);
      if (found >= 0) {
        targetScene = found;
        targetVisual = Math.max(0, Number(saved[2]) - 1);
      }
    }
    showScene(targetScene, false, targetVisual);
    deck.focus({ preventScroll:true });
    syncFullscreen();
  };

  openButton.addEventListener("click", () => { void open(false); });
  watchButton?.addEventListener('click', () => { void open(false, true); });
  deck.querySelector('[data-lecture-close]').addEventListener('click', () => { void close(); });
  fullscreenButton.addEventListener("click", () => { void toggleFullscreen(); });
  document.addEventListener("fullscreenchange", syncFullscreen);
  addEventListener("resize", syncLayout);
  const stage = deck.querySelector(".lecture-stage");
  let pointerStart = null;
  let suppressStageClick = false;
  stage.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.target.closest("button, a, input, textarea, video, iframe, .cell, [data-visual-carousel]")) return;
    pointerStart = { x:event.clientX, y:event.clientY };
  });
  stage.addEventListener("pointerup", (event) => {
    if (!pointerStart || !event.isPrimary) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dx) < Math.max(48, innerWidth * .08) || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
    suppressStageClick = true;
    setTimeout(() => { suppressStageClick = false; }, 0);
    if (dx < 0) next();
    else prev();
  });
  stage.addEventListener("pointercancel", () => { pointerStart = null; });
  deck.addEventListener("carouselchange", (event) => {
    if (!opened || !scenes[sceneAt]?.contains(event.target)) return;
    frameAt = event.detail?.index || 0;
    const scene = scenes[sceneAt];
    history.replaceState(null, "", "#lecture=" + scene.dataset.scene + "." + (frameAt + 1));
    announce(scene, framesOf(scene)[0] || null);
    markPaint();
  });
  // 무대 클릭으로는 화면을 넘기지 않는다 (2026-09-02 운영자 지시). 넘김은 축소판, 화살표,
  // Space, 좌우 스와이프만 맡는다. suppressStageClick 은 스와이프 뒤 클릭이 다른 조작을
  // 건드리지 않게 막는 데만 남긴다.
  void suppressStageClick;
  document.addEventListener("keydown", (event) => {
    if (!opened) return;
    if (event.key === "Tab") {
      const focusable = [...deck.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")]
        .filter((node) => node.getClientRects().length > 0 && !node.closest("[inert]"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    if (event.target?.matches?.("input, textarea") && event.key !== "Escape") return;
    if (event.target?.matches?.('select, button, a') && event.key !== 'Escape') return;
    if (watching && event.key === ' ' && !event.target?.matches?.('video')) {
      event.preventDefault(); const video = videos[sceneAt];
      if (video.paused) video.play().catch(() => {}); else video.pause();
      return;
    }
    if (event.key === 'Escape' && !resources.hidden) { event.preventDefault(); closeResources(); return; }
    if (event.target?.closest?.("[data-visual-carousel], [data-carousel-for]") && ["ArrowLeft", "ArrowRight", " ", "Enter"].includes(event.key)) return;
    if (["ArrowRight", "PageDown", " "].includes(event.key)) { event.preventDefault(); next(); }
    else if (["ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); prev(); }
    else if (event.key === "Home") { event.preventDefault(); showScene(0); }
    else if (event.key === "End") { event.preventDefault(); showScene(scenes.length - 1); }
    else if (event.key.toLowerCase() === "f") { event.preventDefault(); void toggleFullscreen(); }
    else if (event.key === "Escape") { event.preventDefault(); void close(); }
  });

  if (/^#lecture=s\\d+\\.\\d+$/.test(location.hash)) void open(true);
  addEventListener("pagehide", () => {
    if (alertTimer) clearTimeout(alertTimer);
  }, { once:true });
 };
 const watch = document.querySelector('[data-lecture-watch]');
 const sceneList = [...document.querySelectorAll('.lecture-stage .lecture-scene')];
 if (watch) watch.hidden = !sceneList.length || !sceneList.every(scene => scene.querySelector('[data-carousel-item] video'));
 if (location.hash.startsWith('#lecture=')) initialize();
 else document.addEventListener('click', function start(event) {
  if (!event.target.closest('[data-lecture-open], [data-lecture-watch]')) return;
  document.removeEventListener('click', start, true);
  initialize();
 }, true);
})();
`;

/* 세션 ------------------------------------------------------------------ */

/**
 * 수강생 쿠키.
 *
 * 운영자 쿠키와 이름도 경로도 겹치지 않는다. 강의방 세션으로 운영장에 들어가거나 그 반대가
 * 되면 안 된다. 경로를 방 하나로 좁혀 두어 옆 방 쿠키도 따라가지 않는다.
 */
const ROOM_COOKIE = "eddm_room";

const roomPath = (slug: string) => `/room/${slug}`;

async function signKey(env: Env): Promise<string> {
  const { data } = await call(env, { action: "signKey" });
  return data.key as string;
}

/**
 * 쿠키가 이 방의 것이고 아직 살아 있는지 본다.
 *
 * 방 이름만이 아니라 **세대**까지 본다. 비밀번호를 바꾸거나 방을 지웠다 다시 만들면 세대가
 * 바뀌고 앞의 쿠키가 전부 죽는다. 비밀번호를 바꾸는 이유는 그것이 샜기 때문인데 세대를
 * 안 보면 이미 들어와 있는 사람은 12시간을 그대로 남는다.
 */
function hasSession(key: string, request: Request, room: PublicRoom): Promise<boolean> {
  return checkToken(key, readCookie(request, ROOM_COOKIE), room.slug, room.gen);
}

/**
 * 강의방 화면 하나.
 *
 * 공용 크롬은 shell.ts 가 깔고 여기서는 강의방 CSS 와 확대 오버레이만 얹는다.
 */
const ROOM_NAV_SCRIPT = `
(() => {
 const spinner=document.querySelector('[data-page-loading]');let timer;
 document.addEventListener('input',()=>{window.__courseDirty=true;});
 const clear=()=>{clearTimeout(timer);if(spinner)spinner.hidden=true;};
 const busy=()=>{if(spinner)spinner.hidden=false;clearTimeout(timer);timer=setTimeout(clear,15000);};
 addEventListener('pageshow',clear);
 document.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');
  if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;
  const url=new URL(link.href,location.href);
  if(url.origin===location.origin&&url.pathname!==location.pathname&&!url.pathname.includes('/media/')&&!url.pathname.includes('/files/'))busy();
 });
 document.addEventListener('submit',event=>{if(!event.defaultPrevented)busy();});
 const root=location.pathname.split('/').slice(0,3).join('/');
 const key='course-position:'+root;
 let saved;try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch{}
 const resume=document.querySelector('[data-resume]');
 if(resume&&saved&&[...document.querySelectorAll('a.post')].some(a=>a.pathname===saved.path)){
  resume.href=saved.path+'#'+saved.section;resume.textContent='이어서 하기';resume.title=saved.title+'에서 이어서 하기';
 }
 const sectionLink=document.querySelector('[data-resume-section]');
 if(sectionLink&&saved?.path===location.pathname&&/^s[1-9][0-9]*$/.test(saved.section)&&document.getElementById(saved.section)){
  sectionLink.hidden=false;sectionLink.href='#'+saved.section;sectionLink.textContent='이어서 하기';sectionLink.title=saved.title+'에서 이어서 하기';
 }
 if(!('IntersectionObserver' in window))return;
 const remember=(section)=>{if(document.hidden||!section)return;try{localStorage.setItem(key,JSON.stringify({path:location.pathname,section:section.id,title:(section.querySelector('.section-title')||section).textContent.trim()}));}catch{}};
 document.querySelectorAll('[data-to]').forEach(link=>link.addEventListener('click',()=>remember(document.getElementById(link.dataset.to))));
 const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)remember(entry.target);},{rootMargin:'0px 0px -55% 0px'});
 document.querySelectorAll('article h2[id]').forEach(h=>observer.observe(h));
 document.querySelector('[data-lecture-deck]')?.addEventListener('lectureframe',event=>remember(document.getElementById('s'+(event.detail.scene+1))));
})();`;

function roomPage(
  title: string,
  inner: string,
  extraScript = "",
  wide = false,
  cells = false,
): Response {
  return page({
    title,
    style: CLASSROOM_STYLE + notebookStyle + STUDY_STYLE,
    inner,
    extraBody: `<div class="zoom" id="zoom"><img alt=""></div><div class="page-loading" data-page-loading role="status" aria-label="페이지 로딩" hidden></div>`,
    script: `${ZOOM_SCRIPT}${ROOM_NAV_SCRIPT}${extraScript}`,
    wide,
    cells,
  });
}

function loginPage(slug: string, title: string, message = ""): Response {
  return roomPage(
    title,
    `${header()}<section class="gate">
       <p class="eyebrow">EDDM Course</p>
       <h1>${esc(title)}</h1>
       <p class="sub">등록된 수강생을 위한 비공개 과정입니다. 안내받은 비밀번호로 입장해 주세요</p>
       <form method="post" action="/room/${esc(slug)}/login">
         <input type="password" name="password" placeholder="수강 비밀번호" aria-label="수강 비밀번호" autofocus autocomplete="current-password">
         <button type="submit">과정 입장</button>
       </form>${message ? `<p class="err">${esc(message)}</p>` : ""}
     </section>`,
  );
}

/* 라우팅 ---------------------------------------------------------------- */


const poll = (slug: string) => `
(() => {
 let checking=false;
 const check=async()=>{
  if(document.hidden||checking)return;
  checking=true;
  try{
   const r=await fetch("/room/${slug}/state",{cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(r.status===401||r.status===404){location.reload();return;}
   if(!r.ok)return;
   const state=await r.json();
   if(state.stamp!==window.__stamp){
    // 작성 중인 제출물과 실행 코드가 자동 새로고침으로 사라지지 않게 한다.
    if(window.__courseDirty||document.body.classList.contains('lecture-on'))return;
    location.reload();
   }
  }catch{}finally{checking=false;}
 };
 setInterval(check,15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void check();});
})();`;

/**
 * 상태 지문. 무엇이 열렸는지가 **읽히지 않는** 값이어야 한다.
 *
 * 처음에는 열린 카테고리 슬러그를 그대로 이어 붙였다. 그것은 지문이 아니라 커리큘럼
 * 폴더 이름 목록이고 진도까지 같이 새어 나간다. 이 저장소는 커리큘럼 공개를 금지한다.
 * 서명 키로 눌러서 밖에서는 바뀌었다는 것만 알게 한다.
 */
async function stampOf(key: string, room: PublicRoom, version: string, completed: string[] = []): Promise<string> {
  const raw = JSON.stringify([room.gen, room.open, room.title, room.curriculum ?? [...room.unlocked].sort(), version, completed]);
  return (await hmac(key, raw)).slice(0, 16);
}

export async function handleRoom(request: Request, env: Env, url: URL, ctx?: ExecutionContext): Promise<Response> {
  const path = url.pathname.replace(/\/$/, "") || "/room";
  const roomTestPath = path === "/room-test" || path.startsWith("/room-test/");
  const roomTest =
    roomTestPath &&
    String(env.LOCAL_PREVIEW_BYPASS) === "1";
  if (roomTestPath && !roomTest) return new Response("not found", { status: 404 });
  // /room/master 는 운영자 강의방이다. eddmpython 구글 계정으로 들어온 운영자만 전체 수업을 본다.
  const master = path === MASTER_ROOT || path.startsWith(`${MASTER_ROOT}/`);
  if (master) {
    const gate = await masterGate(request, env, url);
    if (gate) return gate;
  }
  // 저장된 방 없이 전체 카테고리를 여는 가상 방: 로컬 검수(/room-test)와 운영자 강의방.
  const virtual = roomTest || master;

  if (path === "/room") {
    return roomPage(
      "course",
      `${header()}<section class="gate"><p class="eyebrow">EDDM Course</p>
       <h1>비공개 과정</h1><p class="sub wait">안내받은 과정 주소로 들어오세요</p></section>`,
    );
  }

  // /room-test 는 로컬 검수 전용 가상 방이다. 저장된 방이나 비밀번호 없이 전체 카테고리를 연다.
  // 나머지 코드는 실제 방과 같은 경로 모양을 읽도록 첫 부분만 가상 slug 로 맞춘다.
  const parts = roomTest
    ? ["room-test", ...path.split("/").slice(2)]
    : path.split("/").slice(2);
  const slug = parts[0] ?? "";
  if (!master && !validSlug(slug)) return new Response("not found", { status: 404 });
  // 로컬 실행기가 준비한 방은 운영과 같은 주소로 연다. 인증 생략은 개발 플래그와
  // 루프백 주소가 모두 있어야 하며 운영 도메인에는 적용하지 않는다.
  const localPreview =
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
    String(env.LOCAL_PREVIEW_BYPASS) === "1";
  const localAccess = virtual || localPreview;
  const roomRoot = roomTest ? "/room-test" : roomPath(slug);

  let cachedCourse: Awaited<ReturnType<typeof course>> | null = null;
  let room: PublicRoom;
  let context: any = null;
  const previewToken = readCookie(request, "eddm_preview");
  if (virtual) {
    cachedCourse = await course(env);
    room = {
      id: roomTest ? "local-test" : MASTER_SLUG,
      slug,
      title: roomTest ? "강의장 전체 검수" : "운영자 강의방",
      open: true,
      unlocked: cachedCourse.categories.map((category) => category.slug),
      gen: roomTest ? "local" : MASTER_SLUG,
      created: 0,
      lockedUntil: 0,
    };
  } else {
    const { data: found } = await call(env, { action: "roomContext", slug, preview: Boolean(previewToken) });
    context = found;
    // 없는 방은 없는 주소다. 만들기 전에는 아무 데도 존재하지 않는다.
    if (!found.room) return new Response("없는 강의방입니다.", { status: 404 });
    room = found.room as PublicRoom;
  }

  if (!localAccess && parts[1] === "login" && parts.length === 2) {
    if (request.method !== "POST") return loginPage(slug, room.title);
    const form = await request.formData();
    const { data: tried } = await call(env, {
      action: "login",
      slug,
      password: String(form.get("password") ?? ""),
    });
    if (!tried.ok) {
      return loginPage(
        slug,
        room.title,
        tried.retryAfter
          ? `너무 여러 번 틀렸습니다. ${Math.ceil(tried.retryAfter / 60)}분 뒤에 다시 해 주세요.`
          : "비밀번호가 맞지 않습니다.",
      );
    }
    const fresh = await signKey(env);
    if (room.open) await recordActivity(env, room, "login", "강의장 로그인");
    return new Response(null, {
      status: 303,
      headers: {
        location: roomPath(slug),
        "set-cookie": cookie(
          ROOM_COOKIE,
          await issueToken(fresh, room.slug, room.gen),
          roomPath(slug),
          url,
        ),
      },
    });
  }

  const key = virtual ? "" : context.key;
  const previewAccess = Boolean(context?.adminGen && await checkToken(key, previewToken, `preview:${room.slug}:${room.gen}`, context.adminGen));

  // 폴링도 들어온 사람만 한다. 앞에 두면 비밀번호 없이 방 상태를 감시할 수 있다.
  if (!localAccess && !previewAccess && !(await hasSession(key, request, room))) {
    if (["state", "notes"].includes(parts[1]) && parts.length === 2) {
      return Response.json({ error: "로그인이 필요합니다" }, { status: 401 });
    }
    return loginPage(slug, room.title);
  }

  const studentInfo = virtual ? { enabled: false, completed: [] } : context.student;
  if (typeof studentInfo?.enabled !== "boolean") return new Response("학습 기록을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요", { status: 503 });
  const studentEnabled = studentInfo.enabled === true;
  const completed = new Set<string>(studentInfo.completed ?? []);
  // 수강생은 학습 완료 순서를 따르고, 로컬과 강사 미리보기는 배정된 전편을 감수한다.
  const sequential = studentEnabled && !localAccess && !previewAccess;
  if (!virtual && parts[1] === "state" && parts.length === 2) {
    // 지문만 준다. 본문도 카테고리 목록도 여기서 안 내려간다.
    return Response.json(
      { stamp: await stampOf(key, room, await courseVersion(env), [...completed]) },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const stamp = virtual || request.method !== "GET" || ["media", "activity", "files"].includes(parts[1])
    ? ""
    : `window.__stamp=${JSON.stringify(await stampOf(key, room, await courseVersion(env), [...completed]))};${poll(slug)}`;

  if (!room.open) {
    return roomPage(
      room.title,
      `${header()}<section class="gate"><p class="eyebrow">EDDM Course</p>
       <h1>${esc(room.title)}</h1><p class="sub wait">아직 열리지 않았습니다. 이 화면을 열어 두세요</p></section>`,
      stamp,
    );
  }

  const courseState = cachedCourse ?? await course(env);
  const open = roomCourse(courseState.categories, room);
  // 순서는 카테고리마다 따로 지킨다. 선수 학습은 같은 카테고리의 앞 필수 편뿐이고, 과정끼리 이은
  // nextCategory와 방 커리큘럼의 카테고리 순서는 이전·다음 이동에만 쓴다.
  const requiredLessons = (category: CourseCategory, postId: string): string[] => {
    if (category.posts.find(p => p.id === postId)?.optional) return [];
    return category.posts.slice(0, category.posts.findIndex(p => p.id === postId)).filter(p => !p.optional).map(p => `${category.slug}/${p.id}`);
  };
  const canOpen = (category: CourseCategory, postId: string) => !sequential || requiredLessons(category, postId).every(lesson => completed.has(lesson));

  if (parts[1] === "notes" && parts.length === 2) return handleNotebook(request, env, url, room, {
    key, personal: studentEnabled, readOnly: previewAccess || virtual, categories: open, canOpen, ctx,
  });

  if (parts.length === 2 && parts[1] === "github" && request.method === "POST") {
    if (!sameOrigin(request, url) || !sequential) return Response.json({ error: "수강자 강의장에서 진행해 주세요" }, { status: 403 });
    const link = studentInfo.github;
    const category = open.find(c => c.posts.some(p => `${c.slug}/${p.id}` === link?.lesson));
    const post = category?.posts.find(p => `${category.slug}/${p.id}` === link?.lesson);
    if (!category || !post || !canOpen(category, post.id)) return Response.json({ error: "연결할 실습 수업이 없습니다" }, { status: 404 });
    const body = await readJson(request, 1000);
    if (!body) return Response.json({ error: "GitHub 사용자 이름을 확인해 주세요" }, { status: 400 });
    return connectGithub(env, room, body);
  }

  if (parts.length === 4 && parts[3] === "complete" && request.method === "POST") {
    if (!sameOrigin(request, url) || !sequential) return new Response("forbidden", { status: 403 });
    const category = open.find(c => c.slug === parts[1]);
    const post = category?.posts.find(p => p.id === parts[2]);
    if (!category || !post) return new Response("not found", { status: 404 });
    const result = await call(env, { action: "studentComplete", roomId: room.id, lesson: `${category.slug}/${post.id}`, title: post.title, required: requiredLessons(category, post.id) });
    if (result.status !== 200) return new Response(String(result.data.error), { status: result.status });
    return new Response(null, { status: 303, headers: { location: `${roomRoot}/${category.slug}/${post.id}#lesson-completion`, "cache-control": "no-store" } });
  }

  if (parts[1] === "homework") return homeworkPage(request, env, url, room, parts, localAccess || previewAccess, !localAccess && !previewAccess);
  if (parts[1] === "activity" && parts.length === 2 && request.method === "POST") {
    if (!sameOrigin(request, url)) return new Response("forbidden", { status: 403 });
    const body = await readJson(request, 2000);
    const category = open.find(c => c.slug === body?.category);
    const post = category?.posts.find(p => p.id === body?.post);
    if (!post || !canOpen(category!, post.id) || !["section", "lecture"].includes(String(body?.kind))) return new Response("not found", { status: 404 });
    const section = Number(body?.section);
    const headings = post.body.match(/^## (.+)$/gm)?.map(h => h.slice(3)) ?? [];
    if (body?.kind === "section" && (!Number.isInteger(section) || section < 1 || section > headings.length)) return new Response("not found", { status: 404 });
    if (!localAccess && !previewAccess) await recordActivity(env, room, String(body?.kind), body?.kind === "section" ? `${post.title} · ${headings[section - 1]}` : post.title, `${category!.slug}/${post.id}${body?.kind === "section" ? `#s${section}` : ""}`);
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  }
  if (request.method !== "GET") return new Response("not found", { status: 404 });

  /**
   * 비공개 시각물과 실습 파일은 이 방에서 열린 글이 참조할 때만 준다.
   * 내용 해시를 다른 방에서 알아내도 그 방에 열리지 않은 자료를 받을 수 없어야 한다.
   * `media` 는 카테고리 슬러그(`NN-...`)가 될 수 없어 글 주소와 겹치지 않는다.
   */
  if (parts[1] === "media" && parts.length === 3) {
    const key = parts[2];
    if (!ROOM_MEDIA_KEY.test(key)) return new Response("not found", { status: 404 });
    const source = `room://${key}`;
    if (!open.some((category) => category.posts.some((post) => canOpen(category, post.id) && (post.body.includes(source) || post.introVideo === source || (post.introVideo && post.introPoster === source))))) {
      return new Response("없는 시각물입니다.", { status: 404 });
    }
    const bytes = await env.COURSE.get(`media/${key}`, { type: "arrayBuffer", cacheTtl: 3600 });
    if (!bytes) return new Response("없는 시각물입니다.", { status: 404 });
    if (!localAccess && !previewAccess && !/\.(webp|png|jpg|jpeg|gif|svg|mp4|webm)$/i.test(key)) {
      const post = open.flatMap(c => c.posts).find(p => p.body.includes(source))!;
      const name = [...post.body.matchAll(/\[([^\]]+)\]\((room:\/\/[^)]+)\)/g)].find(m => m[2] === source)?.[1];
      await recordActivity(env, room, "download", `${post.title} · ${name ?? "실습 자료"}`, key);
    }
    const headers = new Headers({
      "content-type": mediaContentType(key),
      // 내용 해시 주소라 영원히 같다. 다만 공유 캐시에는 남기지 않는다. 비공개 자료다.
      "cache-control": "private, max-age=31536000, immutable",
      etag: `"${key}"`,
      "x-robots-tag": "noindex",
      "accept-ranges": "bytes",
    });
    const range = request.headers.get("range");
    const validator = request.headers.get("if-range");
    const match = range && (!validator || validator === headers.get("etag"))
      ? /^bytes=(\d*)-(\d*)$/i.exec(range.trim()) : null;
    if (match && (match[1] || match[2])) {
      const total = bytes.byteLength;
      const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= total) {
        headers.set("content-range", `bytes */${total}`);
        return new Response(null, { status: 416, headers });
      }
      headers.set("content-range", `bytes ${start}-${end}/${total}`);
      // 고정 길이 본문에서 Workers가 Content-Length를 정한다. 버퍼를 복제하지 않는다.
      return new Response(new Uint8Array(bytes, start, end - start + 1), { status: 206, headers });
    }
    return new Response(bytes, { headers });
  }

  const assigned = open.flatMap(c => c.posts.map((p, j) => ({ lesson: c.slug + "/" + p.id, title: p.title, course: c.title, number: j + 1, optional: p.optional, available: canOpen(c, p.id) })));
  const required = assigned.filter(p => !p.optional);
  const completedCount = required.filter(p => completed.has(p.lesson)).length;
  const progress = (resume: string) => studentEnabled ? `<div class="lesson-progress"><span>${required.length < assigned.length ? "필수 " : ""}학습 완료 ${completedCount} / ${required.length}편</span><progress value="${completedCount}" max="${required.length || 1}" aria-label="완료한 필수 수업"></progress>${resume}</div>` : resume;
  if (parts.length === 1) {
    if (!localAccess && !previewAccess) await recordActivity(env, room, "visit", "수업 목록");
    // 다음에 볼 편. 필수 편이 먼저이고, 필수를 다 마쳤으면 아직 안 본 선택편, 그것도 없으면 첫 편이다.
    const upNext = required.find(p => p.available && !completed.has(p.lesson)) ?? assigned.find(p => p.available && !completed.has(p.lesson));
    const target = upNext ?? assigned[0];
    const cards = open.length
      ? open
          .map((c, i) => {
            const n = c.displayNumber ?? String(i + 1).padStart(2, "0");
            const mustDo = c.posts.filter(p => !p.optional);
            const doneCount = mustDo.filter(p => completed.has(`${c.slug}/${p.id}`)).length;
            const minutes = c.posts.reduce((sum, p) => sum + lessonStats(p).minutes, 0);
            const posts = c.posts
              .map(
                (p, j) =>
                  `${canOpen(c, p.id) ? `<a class="post" href="${esc(roomRoot)}/${esc(c.slug)}/${esc(p.id)}">` : '<span class="post lesson-locked" aria-disabled="true" title="앞 편의 학습을 완료하면 열립니다">'}<b>${String(
                    j + 1,
                  ).padStart(2, "0")}</b><span class="post-t">${esc(p.title)}${p.optional && !p.title.startsWith('(선택)') ? ' <small>(선택)</small>' : ""}<i class="post-meta">${esc(lessonMeta(p))}</i></span>${studentEnabled && upNext?.lesson === `${c.slug}/${p.id}` ? '<em class="lesson-next">학습할 차례</em>' : ""}${completed.has(`${c.slug}/${p.id}`) ? '<em class="lesson-done" aria-label="학습 완료">✓</em>' : ""}${canOpen(c, p.id) ? "</a>" : "</span>"}`,
              )
              .join("");
            const courseProgress = studentEnabled && mustDo.length;
            return `<div class="cat"><div class="cat-h"><span class="cat-n">${esc(n)}</span>
              <h2>${esc(c.title)}</h2>${courseProgress ? `<span class="cat-progress${doneCount === mustDo.length ? " full" : ""}">${mustDo.length < c.posts.length ? "필수 " : ""}${doneCount} / ${mustDo.length}편 완료</span>` : ""}</div>
              <p class="cat-meta"><span>${c.posts.length}편 · ${formatMinutes(minutes)}</span>${courseProgress ? `<progress value="${doneCount}" max="${mustDo.length}" aria-label="${esc(c.title)} 완료한 필수 수업"></progress>` : ""}</p>
              ${c.goal ? `<p class="goal">${esc(c.goal)}</p>` : ""}
              ${posts}
            </div>`;
          })
          .join("")
      : '<p class="wait">곧 시작합니다. 이 화면을 열어 두시면 됩니다.</p>';
    const total = open.reduce((n, c) => n + c.posts.length, 0);
    const totalMinutes = open.reduce((n, c) => n + c.posts.reduce((sum, p) => sum + lessonStats(p).minutes, 0), 0);
    const allDone = required.length > 0 && completedCount === required.length;
    const startLabel = upNext ? (completedCount ? "이어서 하기" : "학습 시작") : "다시 보기";
    const studyNext = target
      ? `<section class="study-next" data-study-next data-next="${esc(roomRoot)}/${esc(target.lesson)}" data-next-label="${startLabel}" aria-label="이어서 학습">
           <div class="study-next-copy">
             <p class="study-next-k" data-resume-kind>${upNext ? (allDone ? "선택 학습" : completedCount ? "다음 학습" : "학습 시작") : "모든 수업을 마쳤습니다"}</p>
             <p class="study-next-t" data-resume-title>${esc(target.course)} · ${target.number}편 ${esc(target.title)}</p>
             <p class="study-next-s" data-resume-where hidden></p>
             ${progress("")}
           </div>
           <a class="study-next-go" data-resume href="${esc(roomRoot)}/${esc(target.lesson)}">${startLabel}</a>
         </section>`
      : progress("");
    return roomPage(
      room.title,
      `${header()}
       <section class="hero">
         <p class="eyebrow">EDDM Course</p>
         <h1>${esc(room.title)}</h1>
         <p class="sub">${
           total
             ? `${open.length}개 과정 ${total}편, 전체 ${formatMinutes(totalMinutes)} 분량입니다. ${sequential ? "필수 편을 완료하면 다음 필수 편이 열립니다." : "순서대로 따라오시면 됩니다."}${required.length < assigned.length ? " 선택편은 필수 진도에 포함되지 않으며 언제든 읽을 수 있습니다." : ""}`
             : "곧 시작합니다. 이 화면을 열어 두고 기다리시면 됩니다."
         }</p>
       </section>${studyNext}${studentEnabled ? `<p class="wait" style="font-size:.8rem">강의장 접속, 수업 열람과 제출 기록은 강사가 학습 안내에 사용합니다.</p>` : ""}${cards}`,
      stamp + STUDY_HOME_SCRIPT,
    );
  }

  if (parts.length === 3) {
    const category = open.find((c) => c.slug === parts[1]);
    // 잠긴 카테고리는 본문을 만들지도 않는다. 여기서 막는 것이 이 설계의 요점이다.
    if (!category) return new Response("아직 열리지 않았습니다.", { status: 404 });
    const at = category.posts.findIndex((p) => p.id === parts[2]);
    const post = category.posts[at];
    if (!post) return new Response("없는 글입니다.", { status: 404 });
    if (!canOpen(category, post.id)) {
      const first = open.flatMap(c => c.posts.map(p => ({ category: c, post: p }))).find(item => requiredLessons(category, post.id).includes(`${item.category.slug}/${item.post.id}`) && !completed.has(`${item.category.slug}/${item.post.id}`) && canOpen(item.category, item.post.id));
      return new Response(null, { status: 303, headers: { location: first ? `${roomRoot}/${first.category.slug}/${first.post.id}` : roomRoot, "cache-control": "no-store" } });
    }
    if (!localAccess && !previewAccess) await recordActivity(env, room, "lesson", post.title, `${category.slug}/${post.id}`);
    // 비공개 시각물은 이 방의 경로로 붙는다. 쿠키가 방 경로에 묶여 있어 그 아래 주소에만 실린다.
    const media = { mediaBase: `${roomRoot}/media` };
    const githubLesson = studentInfo.github?.lesson === `${category.slug}/${post.id}`;
    // 카테고리가 발행할 때 실은 용어집을 먼저 쓰고, 글이 다른 뜻으로 쓰는 용어는 이 글의 툴팁에서만 뺀다.
    const glossary = postGlossary(category.glossary ?? courseState.glossary, post.glossarySkip);
    const { html, headings, hasCells } = renderPost(post.body, category.cells ?? {}, glossary, {
      ...media,
      scenes: post.scenes ?? [],
      github: studentInfo.github ? {
        connect: githubLesson ? githubForm(studentInfo.github, room, localAccess || previewAccess, Boolean(env.GITHUB_INVITE_TOKEN)) : undefined,
        practice: githubLesson ? githubPractice(room) : undefined,
        file: githubPractice(room, false),
      } : undefined,
    });
    const lecture = renderLecture(post.body, post.scenes ?? [], category.cells ?? {}, glossary, media);
    const noteSections = await notebookSections(headings);

    // 왼쪽. 같은 과정의 글을 오간다. 강의 중에 앞 편으로 되돌아가는 일이 잦다.
    const nav = category.posts
      .map(
        (p, i) =>
          canOpen(category, p.id) ? `<a class="nav-post${p.id === post.id ? " on" : ""}" href="${esc(roomRoot)}/${esc(
            category.slug,
          )}/${esc(p.id)}" title="${esc(p.title)}"${p.id === post.id ? ' aria-current="page"' : ""}><b>${String(i + 1).padStart(2, "0")}</b><span>${esc(p.title)}${p.optional && !p.title.startsWith('(선택)') ? ' <small>(선택)</small>' : ""}</span>${completed.has(`${category.slug}/${p.id}`) ? '<em class="lesson-done" aria-label="학습 완료">✓</em>' : ""}</a>`
          : `<span class="nav-post lesson-locked" aria-disabled="true" title="${esc(p.title)} · 앞 편의 학습을 완료하면 열립니다"><b>${String(i + 1).padStart(2, "0")}</b><span>${esc(p.title)}</span></span>`,
      )
      .join("");
    const mustDo = category.posts.filter(p => !p.optional);
    const courseDone = mustDo.filter(p => completed.has(`${category.slug}/${p.id}`)).length;
    const sideProgress = studentEnabled && mustDo.length
      ? `<p class="side-progress"><span>${courseDone} / ${mustDo.length}편 완료</span><progress value="${courseDone}" max="${mustDo.length}" aria-label="${esc(category.title)} 완료한 필수 수업"></progress></p>`
      : "";

    // 오른쪽. 절이 스물 몇 개라 목차 없이는 강사가 원하는 자리를 스크롤로 찾아야 한다.
    const toc = headings.length
      ? `<details class="toc" open><summary class="toc-h"><span>목차</span><span class="toc-at">1 / ${
          headings.length
        }</span></summary>${headings
          .map(
            (h: string, i: number) =>
              `<a href="#s${i + 1}" data-to="s${i + 1}" title="${esc(h)}"><b>${String(i + 1).padStart(
                2,
                "0",
              )}</b><span>${esc(h)}</span></a>`,
          )
          .join("")}</details>`
      : "";

    const previousCategory = open.find(c => c.nextCategory === category.slug);
    const followingCategory = open.find(c => c.slug === category.nextCategory);
    const prevCategory = at > 0 ? category : previousCategory;
    const nextCategory = at < category.posts.length - 1 ? category : followingCategory;
    const prev = at > 0 ? category.posts[at - 1] : previousCategory?.posts.at(-1);
    const next = at < category.posts.length - 1 ? category.posts[at + 1] : followingCategory?.posts[0];
    const foot =
      prev || next
        ? `<div class="pager">${
            prev
              ? `<a href="${esc(roomRoot)}/${esc(prevCategory!.slug)}/${esc(prev.id)}"><span>${prevCategory === category ? "이전" : `이전 과정 · ${esc(prevCategory!.title)}`}</span><b>${esc(prev.title)}</b></a>`
              : "<i></i>"
          }${
            next
              ? canOpen(nextCategory!, next.id) ? `<a class="nx" href="${esc(roomRoot)}/${esc(nextCategory!.slug)}/${esc(next.id)}"><span>${nextCategory === category ? "다음" : `다음 과정 · ${esc(nextCategory!.title)}`}</span><b>${esc(next.title)}</b></a>`
                : `<div class="nx lesson-locked" aria-disabled="true"><span>학습 완료 후 다음 편</span><b>${esc(next.title)}</b></div>`
              : "<i></i>"
          }</div>`
        : "";

    const completion = sequential ? `<section class="lesson-completion" id="lesson-completion" aria-label="학습 완료">
      ${completed.has(`${category.slug}/${post.id}`) ? `<p role="status">✓ 이 편의 학습을 완료했습니다.${next ? " 다음 편을 열 수 있습니다." : ""}</p>`
        : `<p>이 편의 학습과 실습을 마쳤다면 완료를 눌러 주세요${next ? "<br>완료하면 다음 편이 열립니다." : ""}</p><form method="post" action="${esc(roomRoot)}/${esc(category.slug)}/${esc(post.id)}/complete"><button type="submit">학습 완료${next ? "하고 다음 편 열기" : ""}</button></form>`}
      </section>` : "";
    const lectureUi = lecture.ok
      ? `<div class="lecture-deck" data-lecture-deck data-lecture-runtime="${COURSE_SCENE_RUNTIME}" role="dialog" aria-modal="true" aria-label="${esc(
          post.title,
        )} 강의 모드" tabindex="-1" hidden>
           <aside class="lecture-rail" aria-label="강의 화면 인덱스">
             <span class="lecture-brand">
               <span class="lecture-symbol-wrap"><svg class="lecture-symbol" viewBox="${esc(SYMBOL.viewBox)}" aria-hidden="true">${symbolMarkup()}</svg></span>
               <span class="lecture-brand-copy"><svg class="lecture-wordmark" viewBox="${esc(WORDMARK.viewBox)}" role="img" aria-label="EDDM">${wordmarkMarkup()}</svg><i>${esc(category.title)} · ${esc(post.title)}</i></span>
             </span>
             <nav class="lecture-map-list" data-lecture-map-list aria-label="화면 바로가기"></nav>
             <div class="lecture-rail-foot">
               <span class="lecture-progress" data-lecture-progress role="progressbar" aria-label="강의 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">01 / 01</span>
               <div class="lecture-actions">
                 ${themeToggle("lecture-theme-toggle")}
                 <button type="button" class="lecture-tool-secondary" data-lecture-fullscreen aria-label="전체화면 시작" title="전체화면 시작" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3.5H3.5V8M16 3.5h4.5V8M8 20.5H3.5V16M16 20.5h4.5V16"/></svg><span>전체화면</span></button>
               </div>
             </div>
           </aside>
           <p class="lecture-alert" data-lecture-alert role="status" aria-live="assertive" aria-atomic="true" hidden></p>
           <div class="lecture-bar">
             <select data-lecture-chapters aria-label="영상 섹션 선택"></select>
             <button type="button" data-lecture-resource-open aria-expanded="false">실습 자료</button>
             <button type="button" data-lecture-close>교안으로</button>
           </div>
           <aside class="lecture-resources" data-lecture-resources aria-label="현재 섹션 실습 자료" hidden>
             <button type="button" data-lecture-resource-close>닫기</button>
             <div data-lecture-resource-body></div>
           </aside>
           <div class="lecture-stage">
             ${lecture.html}
           </div>
           <p class="sr-only" data-lecture-status aria-live="polite" aria-atomic="true"></p>
         </div>`
      : "";
    // 좁은 화면의 아래 이동 막대. 순서대로 듣는 수강생이 아직 완료하지 않았으면 다음은 학습 완료 자리로 간다.
    const dock = lessonDock(
      prev ? `${roomRoot}/${prevCategory!.slug}/${prev.id}` : null,
      next && canOpen(nextCategory!, next.id) ? `${roomRoot}/${nextCategory!.slug}/${next.id}` : null,
      sequential && !completed.has(`${category.slug}/${post.id}`),
      headings.length,
    );

    return roomPage(
      post.title,
      `<a class="skip-link" href="#lesson-main">본문 바로가기</a>
       <div class="prog" aria-hidden="true"><i></i></div>
       ${header()}
       <div class="lay">
         <aside class="side">
           <a class="back" href="${esc(roomRoot)}">← ${esc(room.title)}</a>
           <p class="side-h">${esc(category.title)}</p>
           ${sideProgress}
           ${nav}
         </aside>
         <main class="body" id="lesson-main" tabindex="-1">
           <div class="body-top"><div class="body-title">
             <p class="eyebrow">${esc(category.title)} · ${at + 1}편${post.optional ? " · 선택 학습 (필수 진도 제외)" : ""}</p>
             <h1>${esc(post.title)}</h1>
           </div>${
             lecture.ok
               ? `<div class="lecture-entry"><button type="button" class="lecture-open" data-lecture-watch hidden>▶ 영상으로 학습</button><button type="button" class="lecture-open" data-lecture-open><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="m9 21 3-4 3 4M8 9h8M8 12h5"/></svg>강의 모드</button></div>`
               : ""
           }</div>
           ${lessonHeadMeta(post, media.mediaBase, studentEnabled && completed.has(`${category.slug}/${post.id}`))}
           ${post.introVideo ? `<figure class="lesson-video"><video src="${esc(mediaSrc(media.mediaBase, post.introVideo.slice(7)))}"${post.introPoster ? ` poster="${esc(mediaSrc(media.mediaBase, post.introPoster.slice(7)))}"` : ""} controls playsinline preload="metadata" aria-label="${esc(post.title)} 개념 영상"></video></figure>` : ""}
           <p class="sub">${esc(post.summary)}</p>
           <article>${notebookHeadings(html, noteSections)}</article>
           ${completion}
           ${foot}
         </main>
         ${headings.length ? notebookMarkup(toc) : toc}
       </div>${dock}${lectureUi}`,
      stamp
        + (!localAccess && !previewAccess ? `(() => {const seen=new Set();const send=(kind,section)=>fetch(${JSON.stringify(`${roomRoot}/activity`)},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind,section,category:${JSON.stringify(category.slug)},post:${JSON.stringify(post.id)}})});const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting||seen.has(entry.target.id)||document.hidden)continue;seen.add(entry.target.id);send('section',Number(entry.target.id.slice(1))).catch(()=>{});}},{threshold:.5});document.querySelectorAll('article h2[id^="s"]').forEach(h=>observer.observe(h));document.querySelectorAll('[data-lecture-open],[data-lecture-watch]').forEach(button=>button.addEventListener('click',()=>send('lecture').catch(()=>{})));document.querySelector('[data-lecture-deck]')?.addEventListener('lectureframe',event=>{const section=event.detail.scene+1;const id='s'+section;if(!seen.has(id)){seen.add(id);send('section',section).catch(()=>{});}});})();` : "")
        + TOC_SCRIPT
        + STUDY_LESSON_SCRIPT
        + (headings.length ? notebookScript({ endpoint: `${roomRoot}/notes`, roomId: room.id, lesson: `${category.slug}/${post.id}`, sections: noteSections, personal: studentEnabled, readOnly: previewAccess || virtual }) : "")
        + COMMAND_SCRIPT
        + (html.includes("data-github-form") ? githubScript : "")
        + (hasCells || lecture.hasCells ? CELL_SCRIPT : "")
        + CAROUSEL_SCRIPT
        + (lecture.ok ? LECTURE_SCRIPT : "")
        + (html.includes('class="term"') || lecture.html.includes('class="term"') ? TERM_SCRIPT : ""),
      true,
      hasCells || lecture.hasCells,
    );
  }

  return new Response("not found", { status: 404 });
}
