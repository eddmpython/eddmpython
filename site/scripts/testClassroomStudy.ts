/**
 * 강의장 공부 화면 부품 검사.
 *
 * 예상 시간과 실습 자료 목록이 교안 원고에서 바르게 나오는지, 교안 글자가 HTML 로 실행되지
 * 않는지, 좁은 화면의 아래 이동 막대가 순서대로 듣는 수강생을 학습 완료 자리로 보내는지 본다.
 */
import assert from "node:assert/strict";
import { formatMinutes, lessonDock, lessonHeadMeta, lessonMeta, lessonStats } from "../classroomStudy.ts";

const hash = "a".repeat(64);
const other = "b".repeat(64);
const post = {
  id: "01-sample",
  title: "예시",
  summary: "예시 수업",
  introVideo: `room://${"c".repeat(64)}.mp4`,
  body: [
    "## 첫 섹션",
    "가".repeat(2000),
    "![그림](room://" + "d".repeat(64) + ".png)",
    "```python\nprint(1)\n```",
    "```course-scene\nrole: concept\n```",
    `[시작파일.xlsx](room://${hash}.xlsx) 와 다시 [시작파일.xlsx](room://${hash}.xlsx)`,
    "## 둘째 섹션",
    `[<b>완성</b>](room://${other}.zip)`,
  ].join("\n\n"),
};

const found = lessonStats(post);
assert.equal(found.sections, 2);
assert.equal(found.video, true);
assert.deepEqual(found.files.map(file => file.key), [`${hash}.xlsx`, `${other}.zip`], "같은 자료는 한 번만, 그림은 자료가 아니다");
assert.equal(found.minutes, 10, "본문 2,000자 5분 + 그림 0.5분 + 코드 0.5분을 5분 단위로 올린다");
assert.equal(lessonStats(post), found, "같은 수업은 다시 세지 않는다");
assert.equal(lessonStats({ id: "x", title: "x", summary: "", body: "" }).minutes, 5, "빈 수업도 5분으로 보인다");

assert.equal(formatMinutes(45), "약 45분");
assert.equal(formatMinutes(60), "약 1시간");
assert.equal(formatMinutes(620), "약 10시간 20분");
assert.equal(lessonMeta(post), "영상 · 실습 자료 2개 · 약 10분");

const head = lessonHeadMeta(post, "/room/x/media", true);
assert.match(head, /✓ 학습 완료/);
assert.match(head, /섹션 2개/);
assert.match(head, new RegExp(`href="/room/x/media/${hash}\\.xlsx" download="시작파일\\.xlsx"`));
assert.match(head, new RegExp(`download="${other}\\.zip"`), "이름에 확장자가 없으면 저장 이름은 주소의 이름이다");
assert.ok(!head.includes("<b>완성</b>"), "교안의 글자는 태그로 실행되지 않는다");
assert.ok(!lessonHeadMeta(post, "/m", false).includes("학습 완료"));
assert.ok(!lessonHeadMeta({ id: "y", title: "y", summary: "", body: "본문" }, "/m", false).includes("lesson-files"), "자료가 없으면 목록도 없다");

const toDone = lessonDock("/room/x/a/01", "/room/x/a/03", true, 12);
assert.match(toDone, /href="#lesson-completion">다음/, "완료하지 않은 수업의 다음은 학습 완료 자리로 간다");
assert.match(toDone, /1 \/ 12/);
const free = lessonDock(null, "/room/x/a/03", false, 0);
assert.match(free, /href="\/room\/x\/a\/03">다음/);
assert.match(free, /class="dock-prev" aria-disabled="true"/);
assert.ok(!free.includes("data-dock-toc"), "섹션이 없으면 목차 버튼이 없다");
assert.match(lessonDock(null, null, false, 3), /class="dock-next" aria-disabled="true"/);

console.log("classroom study: 예상 시간·실습 자료·학습 완료 표시·아래 이동 막대 확인");
