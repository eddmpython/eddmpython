/**
 * 운영장 과정 소개 시안 검사.
 *
 * 숫자와 커리큘럼이 교안 묶음에서만 나오는지, 같은 실습 자료를 두 번 세지 않는지, 교안 글자가
 * HTML 로 실행되지 않는지, 가격이 정해지기 전에는 신청 버튼이 눌리지 않는지 본다.
 */
import assert from "node:assert/strict";
import { courseTotals, introCategories, introList, introPage, sectionTitles } from "../courseIntro.ts";

const hash = "a".repeat(64);
const lesson = (id: string, title: string, body: string, extra = {}) => ({ id, title, summary: `${title} 요약`, body, ...extra });
const category = {
  slug: "08-01-sample",
  order: 1,
  displayNumber: "08-01",
  title: "환경 준비",
  goal: "작업할 PC 를 준비한다",
  posts: [
    lesson("01-a", "첫 수업", `## 깃(Git)이란?\n${"가".repeat(800)}\n\n## [링크](https://x) 와 **굵게**\n[시작.xlsx](room://${hash}.xlsx)`, { introVideo: `room://${"c".repeat(64)}.mp4`, scenes: [{}] }),
    lesson("02-b", "<b>둘째</b> 수업", `## 하나\n[시작.xlsx](room://${hash}.xlsx)`, { optional: true }),
  ],
};

assert.deepEqual(sectionTitles(category.posts[0]), ["깃(Git)이란?", "링크 와 굵게"], "섹션 제목에서 마크다운 표시를 지운다");

const total = courseTotals(category as never);
assert.equal(total.lessons, 2);
assert.equal(total.sections, 3);
assert.equal(total.videos, 1);
assert.equal(total.files, 1, "여러 수업에 같은 자료가 있으면 한 번만 센다");
assert.equal(total.minutes, 10);
assert.equal(total.lecture, true);

const list = introList([category as never]);
assert.match(list, /href="\/admin\/students\/intro\/08-01-sample"/);
assert.match(list, /2편 · 약 10분 · 영상 1편 · 실습 자료 1개/);
assert.match(introList([]), /발행한 과정이 없습니다/);

const page = introPage(category as never);
assert.match(page, /작업할 PC 를 준비한다/);
assert.match(page, /<button type="button" class="primary" disabled[^>]*>수강 신청<\/button>/, "가격이 정해지기 전에는 신청 버튼이 눌리지 않는다");
assert.match(page, /가격 미정/);
assert.match(page, /개념 영상 1편/);
assert.match(page, /슬라이드처럼 보는 강의 모드/);
assert.match(page, /<small>선택<\/small>/);
assert.ok(!page.includes("<b>둘째</b>"), "교안의 글자는 태그로 실행되지 않는다");
assert.match(page, /&lt;b&gt;둘째&lt;\/b&gt; 수업/);

const plain = introPage({ ...category, goal: undefined, posts: [lesson("01-a", "첫 수업", "본문")] } as never);
assert.ok(!plain.includes("intro-goal"), "목표가 없으면 목표 줄이 없다");
assert.ok(!plain.includes("개념 영상") && !plain.includes("실습 자료") && !plain.includes("강의 모드"), "없는 것은 포함된 것으로 적지 않는다");
assert.ok(!plain.includes("intro-sections"), "섹션이 없으면 섹션 목록이 없다");

const empty = { ...category, slug: "02-empty", posts: [] };
const sealedOne = { ...category, slug: "01-sealed" };
const all = [sealedOne, category, empty] as never[];
const slugs = (rooms: { slug: string; unlocked: string[] }[]) => introCategories(all, rooms).map(c => c.slug);
assert.deepEqual(slugs([{ slug: "cr", unlocked: ["01-sealed"] }, { slug: "study", unlocked: ["08-01-sample"] }]), ["08-01-sample"], "기존 CR 방에 연 과정은 소개하지 않는다");
assert.deepEqual(slugs([{ slug: "study", unlocked: ["01-sealed"] }]), ["01-sealed", "08-01-sample"], "CR 방이 없으면 다른 방에 연 과정은 빠지지 않는다");
assert.deepEqual(slugs([]), ["01-sealed", "08-01-sample"], "수업이 없는 과정은 빠진다");

console.log("course intro: 과정 숫자·커리큘럼·신청 자리·CR 제외 확인");
