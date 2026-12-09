/**
 * 과정 소개 시안. 강의를 팔 때 방문자가 보는 소개 화면을 운영장 안에서 먼저 본다.
 *
 * 내용은 발행한 교안 묶음에서만 만든다. 과정 이름과 목표, 수업과 섹션 제목, 예상 시간, 영상과
 * 실습 자료 수는 묶음에 있는 값이고 따로 적은 홍보 문구는 없다. 가격, 신청과 결제는 운영자가
 * 정하기 전이라 자리만 둔다. 운영장 로그인 뒤에만 열리고 공개 주소에는 연결하지 않는다.
 * 디자인 값은 src/design.ts 의 변수만 쓴다.
 */
import { esc } from "./classroom-render.ts";
import { formatMinutes, lessonStats } from "./classroomStudy.ts";
import type { CourseCategory, CoursePost } from "./course.ts";

export const INTRO_ROOT = "/admin/students/intro";

/**
 * 소개할 과정. 기존 CR 강의방에 연 과정은 봉인이라 신규 과정 목록에 넣지 않고, 수업이 없는
 * 과정도 뺀다.
 */
export function introCategories(categories: CourseCategory[], rooms: { slug: string; unlocked: string[] }[]): CourseCategory[] {
  const sealed = new Set(rooms.find(room => room.slug === "cr")?.unlocked ?? []);
  return categories.filter(category => !sealed.has(category.slug) && category.posts.length);
}

/** 수업 하나의 섹션 제목. 교안의 `## ` 줄에서 마크다운 표시만 지운다. */
export function sectionTitles(post: CoursePost): string[] {
  return (post.body.match(/^## .+$/gm) ?? []).map(line =>
    line.slice(3).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "").trim(),
  ).filter(Boolean);
}

/** 과정 하나의 합계. 같은 실습 자료가 여러 수업에 있으면 한 번만 센다. */
export function courseTotals(category: CourseCategory) {
  const files = new Set<string>();
  let minutes = 0, sections = 0, videos = 0, lecture = false;
  for (const post of category.posts) {
    const found = lessonStats(post);
    minutes += found.minutes;
    sections += found.sections;
    if (found.video) videos += 1;
    for (const file of found.files) files.add(file.key);
    if (post.scenes?.length) lecture = true;
  }
  return { lessons: category.posts.length, minutes, sections, videos, files: files.size, lecture };
}

function factsLine(category: CourseCategory): string {
  const total = courseTotals(category);
  return [`${total.lessons}편`, formatMinutes(total.minutes), total.videos ? `영상 ${total.videos}편` : "", total.files ? `실습 자료 ${total.files}개` : ""].filter(Boolean).join(" · ");
}

/** 과정 목록. 과정마다 카드 하나. */
export function introList(categories: CourseCategory[]): string {
  if (!categories.length) return '<p class="empty">발행한 과정이 없습니다.</p>';
  return `<p class="notice">강의를 팔 때 방문자가 볼 소개 화면의 시안입니다. 운영장에서만 열리고 수강생과 방문자에게는 보이지 않습니다.</p>
  <div class="intro-grid">${categories.map(c => `<a class="intro-card" href="${INTRO_ROOT}/${esc(c.slug)}">
    <span class="intro-card-n">${esc(c.displayNumber ?? c.slug.split("-")[0])}</span>
    <h2>${esc(c.title)}</h2>
    ${c.goal ? `<p class="intro-card-goal">${esc(c.goal)}</p>` : ""}
    <p class="intro-card-meta">${esc(factsLine(c))}</p>
  </a>`).join("")}</div>`;
}

/** 과정 소개 한 장. 첫 화면에 과정 이름·목표·숫자와 신청 자리, 그 아래 커리큘럼. */
export function introPage(category: CourseCategory): string {
  const total = courseTotals(category);
  const facts = [
    [`${total.lessons}편`, "수업"],
    [formatMinutes(total.minutes), "예상 학습 시간"],
    total.videos ? [`${total.videos}편`, "개념 영상"] : null,
    total.files ? [`${total.files}개`, "실습 자료"] : null,
  ].filter((x): x is string[] => Boolean(x));
  const includes = [
    total.videos ? `개념 영상 ${total.videos}편` : "",
    total.files ? `실습 자료 ${total.files}개 다운로드` : "",
    "개인 강의장에서 진도와 읽던 위치 저장",
    "섹션마다 메모와 질문",
    total.lecture ? "슬라이드처럼 보는 강의 모드" : "",
    "PC와 휴대폰에서 학습",
  ].filter(Boolean);
  const lessons = category.posts.map((post, i) => {
    const found = lessonStats(post);
    const titles = sectionTitles(post);
    const optional = post.optional && !post.title.startsWith("(선택)");
    const meta = [found.video ? "영상" : "", found.files.length ? `실습 자료 ${found.files.length}개` : "", formatMinutes(found.minutes)].filter(Boolean).join(" · ");
    return `<li><details>
      <summary><b>${String(i + 1).padStart(2, "0")}</b><span class="intro-l-t">${esc(post.title)}${optional ? " <small>선택</small>" : ""}</span><span class="intro-l-m">${esc(meta)}</span></summary>
      <div class="intro-l-body">
        ${post.summary ? `<p>${esc(post.summary)}</p>` : ""}
        ${titles.length ? `<ol class="intro-sections">${titles.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
      </div>
    </details></li>`;
  }).join("");
  return `<a class="backlink" href="${INTRO_ROOT}">← 과정 목록</a>
  <div class="intro-layout">
    <section class="intro-copy">
      <h2 class="intro-title">${esc(category.title)}</h2>
      ${category.goal ? `<p class="intro-goal">${esc(category.goal)}</p>` : ""}
      <ul class="intro-facts">${facts.map(([value, name]) => `<li><b>${esc(value)}</b><span>${esc(name)}</span></li>`).join("")}</ul>
    </section>
    <aside class="intro-buy" aria-label="수강 신청">
      <p class="intro-price">가격 미정</p>
      <button type="button" class="primary" disabled title="가격과 결제 방법이 정해지면 연결합니다">수강 신청</button>
      <h3>이 과정에 포함된 것</h3>
      <ul class="intro-includes">${includes.map(item => `<li>${esc(item)}</li>`).join("")}</ul>
    </aside>
    <section class="intro-curriculum" aria-labelledby="intro-curriculum-h">
    <div class="intro-ch">
      <h2 id="intro-curriculum-h">커리큘럼</h2>
      <span class="muted small">${total.lessons}편 · 섹션 ${total.sections}개 · ${esc(formatMinutes(total.minutes))}</span>
      <button type="button" data-intro-all>모두 펼치기</button>
    </div>
    <ol class="intro-lessons">${lessons}</ol>
    </section>
  </div>`;
}

const CHECK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12 5 5 9-10'/%3E%3C/svg%3E\")";
const CHEVRON = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

export const INTRO_STYLE = `
.intro-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(17rem,1fr));gap:1rem;margin-top:1.2rem}
.intro-card{display:flex;flex-direction:column;gap:.45rem;padding:1.3rem;border:1px solid var(--eddm-line);border-radius:.85rem;text-decoration:none;color:var(--eddm-text)}
.students .intro-card{color:var(--eddm-text)}
.intro-card:hover{border-color:var(--eddm-accent-line)}
.intro-card-n{font-size:.78rem;color:var(--eddm-accent-dim);font-variant-numeric:tabular-nums}
.intro-card h2{margin:0;font-size:1.1rem;line-height:1.45}
.intro-card-goal{margin:0;color:var(--eddm-text-muted);font-size:.9rem;line-height:1.6;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.intro-card-meta{margin:auto 0 0;padding-top:.4rem;font-size:.82rem;color:var(--eddm-text-dim)}
.intro-layout{display:grid;grid-template-columns:minmax(0,1fr) 20rem;grid-template-areas:"copy buy" "curriculum buy";column-gap:2.5rem;row-gap:2.8rem;align-items:start;margin-top:.5rem}
.intro-copy{grid-area:copy}.intro-curriculum{grid-area:curriculum}.intro-buy{grid-area:buy}
.students .intro-title{margin:0 0 1rem;font-size:2rem;line-height:1.3;letter-spacing:-.03em}
.intro-goal{margin:0 0 1.6rem;font-size:1.1rem;color:var(--eddm-text-muted);line-height:1.75;max-width:44rem}
.intro-facts{display:flex;flex-wrap:wrap;gap:.8rem 2.2rem;list-style:none;margin:0;padding:1.2rem 0 0;border-top:1px solid var(--eddm-line)}
.intro-facts li{display:flex;flex-direction:column;gap:.2rem}
.intro-facts b{font-size:1.35rem;font-variant-numeric:tabular-nums}
.intro-facts span{font-size:.82rem;color:var(--eddm-text-muted)}
.intro-buy{position:sticky;top:1.5rem;padding:1.4rem;border:1px solid var(--eddm-line-base);border-radius:.85rem;background:var(--eddm-carbon)}
.intro-price{margin:0 0 .9rem;font-size:1.4rem;font-weight:700}
.students .intro-buy button{width:100%;padding:.85rem}
.students .intro-buy button:disabled{cursor:not-allowed}
.students .intro-buy h3{margin:1.4rem 0 .6rem;font-size:.9rem}
.intro-includes{list-style:none;margin:0;padding:0;display:grid;gap:.55rem;font-size:.9rem;color:var(--eddm-text-muted)}
.intro-includes li{display:flex;gap:.55rem;align-items:flex-start;line-height:1.5}
.intro-includes li:before{content:"";flex:0 0 1rem;height:1rem;margin-top:.2rem;background:var(--eddm-accent);-webkit-mask:${CHECK} center/contain no-repeat;mask:${CHECK} center/contain no-repeat}
.intro-ch{display:flex;align-items:baseline;gap:1rem;flex-wrap:wrap;margin-bottom:.8rem}
.students .intro-ch h2{margin:0}
.students .intro-ch button{margin-left:auto;padding:.45rem .8rem;font-size:.85rem}
.intro-lessons{list-style:none;margin:0;padding:0;border:1px solid var(--eddm-line);border-radius:.85rem;overflow:hidden}
.intro-lessons > li + li{border-top:1px solid var(--eddm-line)}
.students .intro-lessons details{margin:0}
.students .intro-lessons summary{display:grid;grid-template-columns:2.2rem minmax(0,1fr) auto 1rem;gap:.8rem;align-items:baseline;padding:1rem 1.2rem;font-weight:500;list-style:none}
.intro-lessons summary::-webkit-details-marker{display:none}
.intro-lessons summary:after{content:"";width:1rem;height:1rem;align-self:center;background:var(--eddm-text-dim);-webkit-mask:${CHEVRON} center/contain no-repeat;mask:${CHEVRON} center/contain no-repeat;transition:transform .15s}
.intro-lessons details[open] summary:after{transform:rotate(180deg)}
.intro-lessons summary:hover{background:var(--eddm-raise)}
.intro-lessons summary b{color:var(--eddm-text-faint);font-weight:500;font-variant-numeric:tabular-nums}
.intro-l-t small{margin-left:.35rem;padding:.1rem .4rem;border-radius:.3rem;background:var(--eddm-raise);color:var(--eddm-text-muted);font-size:.72rem;font-weight:500}
.intro-l-m{font-size:.8rem;color:var(--eddm-text-dim);font-weight:400;white-space:nowrap}
.intro-l-body{padding:0 1.2rem 1.2rem 4.2rem;color:var(--eddm-text-muted);font-size:.92rem}
.intro-l-body p{margin:0 0 .8rem}
.intro-sections{margin:0;padding-left:1.7rem;display:grid;gap:.3rem;font-size:.88rem}
@media(max-width:900px){.intro-layout{grid-template-columns:minmax(0,1fr);grid-template-areas:"copy" "buy" "curriculum";row-gap:1.8rem}.intro-buy{position:static}}
@media(max-width:650px){.students .intro-title{font-size:1.55rem}.intro-goal{font-size:1rem}
.students .intro-lessons summary{grid-template-columns:1.8rem minmax(0,1fr) 1rem;padding:.9rem 1rem}
.intro-l-m{grid-column:2;grid-row:2;white-space:normal}
.intro-lessons summary:after{grid-column:3;grid-row:1}
.intro-l-body{padding:0 1rem 1rem 3.6rem}}
`;

export const INTRO_SCRIPT = `
document.querySelector('[data-intro-all]')?.addEventListener('click',event=>{const all=[...document.querySelectorAll('.intro-lessons details')];const open=!all.every(d=>d.open);all.forEach(d=>d.open=open);event.currentTarget.textContent=open?'모두 접기':'모두 펼치기';});
`;
