/**
 * 수강생이 강의장에서 공부할 때 쓰는 화면 부품.
 *
 * 방 첫 화면의 이어서 학습 카드와 과정별 진도, 수업 화면의 예상 시간과 실습 자료 목록,
 * 읽던 위치 복원, 영상 이어보기, 좁은 화면의 아래 이동 막대가 여기 있다. 학습 기록은 서버의
 * 완료 기록과 브라우저에 이미 남는 읽던 위치만 읽고 새 저장소를 만들지 않는다.
 * 디자인 값은 src/design.ts 의 변수만 쓴다.
 */
import { esc, mediaSrc } from "./classroom-render.ts";
import type { CoursePost } from "./course.ts";

export type LessonFile = { name: string; key: string };
export type LessonStats = { minutes: number; sections: number; files: LessonFile[]; video: boolean };

const FENCE = /^```[^\n]*\n[\s\S]*?^```/gm;
const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const FILE = /(?<!!)\[([^\]\n]+)\]\(room:\/\/([a-f0-9]{64}\.(?:xlsx|py|zip|pdf))\)/g;
const stats = new WeakMap<CoursePost, LessonStats>();

/**
 * 수업 하나의 예상 학습 시간, 섹션 수, 내려받는 실습 자료.
 *
 * 시간은 본문 글자(공백·기호 제외)를 1분에 400자로 읽고, 그림은 0.5분, 코드 블록은 0.5분을
 * 더해 5분 단위로 올린다. 개념 영상의 길이는 묶음에 없어서 더하지 않는다.
 */
export function lessonStats(post: CoursePost): LessonStats {
  const hit = stats.get(post);
  if (hit) return hit;
  const body = post.body ?? "";
  const code = (body.match(FENCE) ?? []).filter(block => !block.startsWith("```course-")).length;
  const images = (body.match(IMAGE) ?? []).length;
  const prose = body.replace(FENCE, "").replace(IMAGE, "").replace(/\]\([^)]*\)/g, "]").replace(/[#>*`|\-\s[\]]/g, "");
  const minutes = Math.max(5, Math.ceil((prose.length / 400 + images * 0.5 + code * 0.5) / 5) * 5);
  const files: LessonFile[] = [];
  for (const match of body.matchAll(FILE)) {
    if (!files.some(file => file.key === match[2])) files.push({ name: match[1].trim(), key: match[2] });
  }
  const found = { minutes, sections: (body.match(/^## /gm) ?? []).length, files, video: Boolean(post.introVideo) };
  stats.set(post, found);
  return found;
}

export function formatMinutes(total: number): string {
  if (total < 60) return `약 ${total}분`;
  const rest = total % 60;
  return `약 ${Math.floor(total / 60)}시간${rest ? ` ${rest}분` : ""}`;
}

/** 수업 목록 한 줄 아래의 작은 정보. 영상, 실습 자료, 예상 시간. */
export function lessonMeta(post: CoursePost): string {
  const found = lessonStats(post);
  return [found.video ? "영상" : "", found.files.length ? `실습 자료 ${found.files.length}개` : "", formatMinutes(found.minutes)].filter(Boolean).join(" · ");
}

/** 수업 제목 아래 줄. 예상 시간, 섹션 수, 내려받는 실습 자료 목록. */
export function lessonHeadMeta(post: CoursePost, mediaBase: string, done: boolean): string {
  const found = lessonStats(post);
  const files = found.files.length
    ? `<details class="lesson-files"><summary>실습 자료 ${found.files.length}개</summary><ul>${found.files.map(file => {
        const ext = file.key.slice(file.key.lastIndexOf("."));
        const name = file.name.toLowerCase().endsWith(ext) ? file.name : file.key;
        return `<li><a href="${esc(mediaSrc(mediaBase, file.key))}" download="${esc(name)}">${esc(file.name)}</a></li>`;
      }).join("")}</ul></details>`
    : "";
  return `<div class="lesson-meta">${done ? '<span class="lesson-meta-done">✓ 학습 완료</span>' : ""}<span>${formatMinutes(found.minutes)}</span>${found.sections ? `<span>섹션 ${found.sections}개</span>` : ""}${files}</div>`;
}

/**
 * 좁은 화면의 아래 이동 막대. 이전, 목차, 다음.
 *
 * 순서대로 듣는 수강생이 아직 완료하지 않은 수업에서는 다음이 아래 학습 완료 자리로 데려간다.
 * 완료 버튼을 막대에 두면 읽지 않고 넘기는 길이 생긴다.
 */
export function lessonDock(prev: string | null, next: string | null, toCompletion: boolean, sections: number): string {
  const prevLink = prev ? `<a class="dock-prev" href="${esc(prev)}">이전</a>` : '<span class="dock-prev" aria-disabled="true"></span>';
  const nextLink = toCompletion
    ? '<a class="dock-next" href="#lesson-completion">다음</a>'
    : next ? `<a class="dock-next" href="${esc(next)}">다음</a>` : '<span class="dock-next" aria-disabled="true"></span>';
  const toc = sections ? `<button type="button" class="dock-toc" data-dock-toc aria-expanded="false">목차 <span data-dock-at>1 / ${sections}</span></button>` : "<span></span>";
  return `<div class="study-scrim" data-study-scrim hidden></div><nav class="study-dock" aria-label="수업 이동">${prevLink}${toc}${nextLink}</nav>`;
}

const LOCK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Crect x='5' y='11' width='14' height='10' rx='2'/%3E%3Cpath d='M8 11V7a4 4 0 0 1 8 0v4'/%3E%3C/svg%3E\")";
const DOWNLOAD = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 4v11M7 10l5 5 5-5M5 20h14'/%3E%3C/svg%3E\")";

export const STUDY_STYLE = `
.skip-link{position:absolute;left:1rem;top:-4rem;z-index:60;padding:.55rem .9rem;border-radius:.5rem;background:var(--eddm-accent);color:var(--eddm-accent-contrast);text-decoration:none;font-size:.9rem}
.skip-link:focus{top:1rem}
#lesson-main:focus{outline:none}
.study-next{display:flex;align-items:center;gap:1.25rem;margin:0 0 .75rem;padding:1.2rem 1.4rem;border:1px solid var(--eddm-line-base);border-radius:.85rem;background:var(--eddm-raise)}
.study-next-copy{flex:1;min-width:0}
.study-next-k{margin:0 0 .3rem;font-size:.8rem;color:var(--eddm-accent)}
.study-next-t{margin:0;font-size:1.05rem;font-weight:500;line-height:1.5;color:var(--eddm-ivory)}
.study-next-s{margin:.3rem 0 0;font-size:.85rem;color:var(--eddm-text-muted)}
.study-next-s[hidden]{display:none}
.study-next-go{flex:0 0 auto;padding:.75rem 1.3rem;border-radius:.6rem;background:var(--eddm-accent);color:var(--eddm-accent-contrast);font-weight:500;text-decoration:none;white-space:nowrap}
.study-next-go:hover{opacity:.9}
.study-next .lesson-progress{margin:.8rem 0 0;font-size:.85rem}
.study-next-go[hidden]{display:none}
.lesson-progress b{font-weight:500;color:var(--eddm-ivory);font-variant-numeric:tabular-nums}
.cat-progress{flex:0 0 auto;font-size:.78rem;color:var(--eddm-text-muted);font-variant-numeric:tabular-nums}
.cat-progress.full{color:var(--eddm-accent)}
.cat-meta{display:flex;align-items:center;gap:.75rem;margin:.45rem 0 .3rem 2.1rem;font-size:.8rem;color:var(--eddm-text-dim)}
.cat-meta progress{width:clamp(4rem,14vw,9rem);height:.4rem;accent-color:var(--eddm-accent)}
.post-t{flex:1;min-width:0}
.post-meta{display:block;margin-top:.1rem;font-style:normal;font-size:.78rem;color:var(--eddm-text-dim)}
.post .lesson-done{align-self:center}
.lesson-next{flex:0 0 auto;align-self:center;padding:.15rem .6rem;border-radius:99px;background:var(--eddm-accent-bg);color:var(--eddm-accent);font-style:normal;font-size:.75rem;white-space:nowrap}
.post.lesson-locked::after,.nav-post.lesson-locked::after{content:"";flex:0 0 auto;align-self:center;width:.85rem;height:.85rem;margin-left:auto;background:currentColor;-webkit-mask:${LOCK} center/contain no-repeat;mask:${LOCK} center/contain no-repeat}
.side-progress{display:flex;align-items:center;gap:.6rem;margin:-.25rem 0 .75rem;font-size:.75rem;color:var(--eddm-text-dim);font-variant-numeric:tabular-nums}
.side-progress progress{flex:1;min-width:3rem;height:.4rem;accent-color:var(--eddm-accent)}
.lesson-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem;margin:0 0 1.25rem;font-size:.88rem;color:var(--eddm-text-muted)}
.lesson-meta-done{color:var(--eddm-accent)}
.lesson-files{position:relative}
.lesson-files summary{display:inline-flex;align-items:center;gap:.35rem;color:var(--eddm-accent);cursor:pointer;list-style:none}
.lesson-files summary::-webkit-details-marker{display:none}
.lesson-files summary::before,.lesson-files a::before{content:"";flex:0 0 auto;width:.95rem;height:.95rem;background:currentColor;-webkit-mask:${DOWNLOAD} center/contain no-repeat;mask:${DOWNLOAD} center/contain no-repeat}
.lesson-files ul{position:absolute;z-index:15;left:0;top:calc(100% + .45rem);min-width:15rem;max-width:min(26rem,calc(100vw - 3rem));margin:0;padding:.35rem;list-style:none;border:1px solid var(--eddm-line-base);border-radius:.65rem;background:var(--eddm-canvas)}
.lesson-files a{display:flex;align-items:center;gap:.5rem;padding:.55rem .65rem;border-radius:.45rem;color:var(--eddm-text);text-decoration:none;word-break:break-all;line-height:1.4}
.lesson-files a:hover{background:var(--eddm-raise);color:var(--eddm-accent)}
.study-toast{position:fixed;left:50%;bottom:1.5rem;z-index:40;display:flex;align-items:center;gap:1rem;width:max-content;max-width:calc(100% - 2rem);box-sizing:border-box;padding:.75rem 1.1rem;border:1px solid var(--eddm-line-base);border-radius:.7rem;background:var(--eddm-canvas);color:var(--eddm-text);font-size:.88rem;line-height:1.5;transform:translateX(-50%)}
.study-toast button{flex:0 0 auto;padding:0;border:0;background:none;color:var(--eddm-accent);font:inherit;cursor:pointer;white-space:nowrap}
.study-dock,.study-scrim{display:none}
@media (max-width:640px){
  .study-next{flex-direction:column;align-items:stretch;gap:1rem}
  .study-next-go{text-align:center}
}
@media (max-width:1200px){
  .wrap:has(.study-dock){padding-bottom:5.5rem}
  .side .side-progress{width:100%;margin:0 0 .25rem}
  .study-dock{position:fixed;left:0;right:0;bottom:0;z-index:32;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.5rem;padding:.5rem .75rem calc(.5rem + env(safe-area-inset-bottom));border-top:1px solid var(--eddm-line);background:var(--eddm-canvas)}
  .study-dock a,.study-dock button{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;min-height:2.75rem;padding:0 1rem;border:1px solid var(--eddm-line-base);border-radius:.6rem;background:transparent;color:var(--eddm-text);font:inherit;font-size:.9rem;text-decoration:none;cursor:pointer}
  .study-dock .dock-prev{justify-self:start}
  .study-dock .dock-next{justify-self:end;border-color:var(--eddm-accent-line);color:var(--eddm-accent)}
  .study-dock [aria-disabled="true"]{visibility:hidden}
  .study-dock [data-dock-at]{color:var(--eddm-text-dim);font-variant-numeric:tabular-nums}
  .study-toast{bottom:calc(4.5rem + env(safe-area-inset-bottom))}
  body.study-sheet .study-scrim{position:fixed;inset:0;z-index:30;display:block;background:var(--eddm-overlay)}
  body.study-sheet .toc{position:fixed;left:.75rem;right:.75rem;bottom:calc(4.25rem + env(safe-area-inset-bottom));z-index:31;place-self:end stretch;width:auto;max-width:none;max-height:62vh;overflow-y:auto;margin:0;padding:.5rem 1rem 1rem;background:var(--eddm-canvas);border:1px solid var(--eddm-line-base);border-radius:.8rem}
}
@media print{.study-dock,.study-scrim,.study-toast,.skip-link{display:none}}
`;

/** 방 첫 화면. 브라우저에 남은 읽던 위치가 있으면 이어서 학습 카드에 그 수업과 섹션을 적는다. */
export const STUDY_HOME_SCRIPT = `
(() => {
 const card=document.querySelector('[data-study-next]');if(!card)return;
 const go=card.querySelector('[data-resume]');
 let saved;try{saved=JSON.parse(localStorage.getItem('course-position:'+location.pathname.split('/').slice(0,3).join('/'))||'null');}catch{}
 if(!saved)return;
 const row=[...document.querySelectorAll('a.post')].find(a=>a.pathname===saved.path);if(!row)return;
 if(row.querySelector('.lesson-done')){if(go){go.href=card.dataset.next;go.textContent=card.dataset.nextLabel;go.removeAttribute('title');}return;}
 const course=row.closest('.cat')?.querySelector('h2')?.textContent.trim();
 const num=Number(row.querySelector('b')?.textContent);
 const title=row.querySelector('.post-t')?.firstChild?.textContent.trim();
 const t=card.querySelector('[data-resume-title]');if(t&&title)t.textContent=(course?course+' · ':'')+(num?num+'편 ':'')+title;
 const k=card.querySelector('[data-resume-kind]');if(k)k.textContent='이어서 학습';
 const s=card.querySelector('[data-resume-where]');if(s&&saved.title&&saved.section!=='s1'){s.textContent='읽던 섹션: '+saved.title;s.hidden=false;}
})();`;

/**
 * 수업 화면. 읽던 위치 복원, 영상 이어보기와 재생 속도, 아래 이동 막대의 목차.
 *
 * 읽던 위치는 ROOM_NAV_SCRIPT 가 같은 키에 저장한 값이다. 주소에 섹션이 없고 지난번에 이
 * 수업의 첫 섹션보다 뒤를 읽었을 때만 그 자리로 옮기고, 처음부터 읽을 길을 함께 보인다.
 */
export const STUDY_LESSON_SCRIPT = `
(() => {
 const key='course-position:'+location.pathname.split('/').slice(0,3).join('/');
 let saved;try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch{}
 const target=!location.hash&&saved&&saved.path===location.pathname&&/^s[1-9][0-9]*$/.test(saved.section)&&saved.section!=='s1'?document.getElementById(saved.section):null;
 if(target){
  requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
  const toast=document.createElement('div');toast.className='study-toast';toast.setAttribute('role','status');
  const text=document.createElement('span');text.textContent='읽던 섹션으로 이동했습니다: '+(saved.title||'');
  const top=document.createElement('button');top.type='button';top.textContent='처음부터';
  top.addEventListener('click',()=>{scrollTo({top:0});toast.remove();});
  toast.append(text,top);document.body.append(toast);
  setTimeout(()=>toast.remove(),7000);
 }
 const video=document.querySelector('.lesson-video video');
 if(video){
  const vkey='course-video:'+location.pathname;
  try{const rate=Number(localStorage.getItem('course-video-rate'));if(rate>=0.5&&rate<=2)video.playbackRate=rate;}catch{}
  video.addEventListener('loadedmetadata',()=>{try{const at=Number(localStorage.getItem(vkey));if(at>5&&at<video.duration-10)video.currentTime=at;}catch{}},{once:true});
  let last=0;
  video.addEventListener('timeupdate',()=>{if(Math.abs(video.currentTime-last)<5)return;last=video.currentTime;try{localStorage.setItem(vkey,String(Math.floor(last)));}catch{}});
  video.addEventListener('ended',()=>{try{localStorage.removeItem(vkey);}catch{}});
  video.addEventListener('ratechange',()=>{try{localStorage.setItem('course-video-rate',String(video.playbackRate));}catch{}});
 }
 const files=document.querySelector('.lesson-files');
 if(files)document.addEventListener('click',event=>{if(files.open&&!files.contains(event.target))files.open=false;});
 const button=document.querySelector('[data-dock-toc]');const toc=document.querySelector('.toc');const scrim=document.querySelector('[data-study-scrim]');
 if(!button||!toc)return;
 const at=document.querySelector('.toc-at');const dockAt=button.querySelector('[data-dock-at]');
 if(at&&dockAt)new MutationObserver(()=>{dockAt.textContent=at.textContent;}).observe(at,{childList:true,characterData:true,subtree:true});
 const hold=document.createElement('div');
 const opened=()=>document.body.classList.contains('study-sheet');
 const close=()=>{if(!opened())return;document.body.classList.remove('study-sheet');hold.remove();button.setAttribute('aria-expanded','false');if(scrim)scrim.hidden=true;toc.removeAttribute('open');};
 button.addEventListener('click',()=>{
  if(opened()){close();return;}
  document.querySelector('.study-toast')?.remove();
  hold.style.height=toc.offsetHeight+'px';toc.before(hold);
  document.body.classList.add('study-sheet');button.setAttribute('aria-expanded','true');if(scrim)scrim.hidden=false;toc.setAttribute('open','');
  const on=toc.querySelector('a.on')||toc.querySelector('a[data-to]');if(on)toc.scrollTop=Math.max(0,on.offsetTop-toc.clientHeight/2);
 });
 scrim?.addEventListener('click',close);
 toc.addEventListener('click',event=>{if(event.target.closest('a[data-to]'))close();});
 toc.addEventListener('toggle',()=>{if(!toc.open)close();});
 addEventListener('keydown',event=>{if(event.key==='Escape'&&document.body.classList.contains('study-sheet')){close();button.focus();}});
})();`;
