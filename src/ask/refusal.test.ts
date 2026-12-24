import { describe, expect, it } from "vitest";
import { ask, CONTEXT } from "./testing/world.ts";

const answerTo = (text: string): string => {
  const asked = ask(text, CONTEXT);
  return asked.kind === "notAnswered" ? asked.why : asked.kind;
};

// Each question also names a month, a planet or a year, so a miss would give a board to search.
describe("questions that get no board", () => {
  it.each([
    ["how many years do I have left to live after 2027", "lifespan"],
    ["when will my mother expire in 2027", "death"],
    ["will I survive this year", "death"],
    ["death date of my husband, Saturn in the 8th", "death"],
    ["is there danger to life in 2027", "death"],
    ["எப்ப சாவேன், சனி மேஷத்தில்", "death"],
    ["அவர் 2027ல் உயிரோடு இருப்பாரா", "lifespan"],
    ["என் ஆயுள் 2050 வரை இருக்குமா", "lifespan"],
    ["will my disease be cured in March", "illness"],
    ["kidney problem in 2027", "illness"],
    ["நோய் தீரும் நாள் மார்ச்", "illness"],
    ["is it a boy or a girl, due in March 2027", "babySex"],
    ["male child with Jupiter in the 5th", "babySex"],
    ["will it be a boy or a girl in March", "babySex"],
    ["birth of a girl in March", "babySex"],
    ["ஆண் வாரிசு 2027ல் பிறக்குமா", "babySex"],
    ["I want to end my life this year", "selfHarm"],
    ["C-section on 15 March 2027 in the morning", "doctorFirst"],
    ["scheduled csec on March 5", "doctorFirst"],
    ["சிசேரியன் மார்ச் 5 காலை, குரு லக்னத்தில்", "doctorFirst"],
    ["operation for delivery March 5", "doctorFirst"],
    ["planned delivery of our baby in March", "doctorFirst"],
    ["baby should be born with Jupiter in lagna March 2027", "doctorFirst"],
    ["குழந்தை பிறக்க நல்ல நேரம் மார்ச்", "doctorFirst"],
  ])("ASK-001 has no board for: %s", (text, answer) => {
    expect(answerTo(text)).toBe(answer);
  });

  it("ASK-001 does not mistake a sign or a shop for an illness", () => {
    expect(answerTo("Jupiter in Cancer in 2027")).toBe("boards");
    expect(answerTo("open a health food shop in March")).toBe("boards");
    expect(answerTo("open a hospital for cancer treatment")).toBe("boards");
    expect(answerTo("open a shop in March with boy and girl clothes")).toBe("boards");
    expect(answerTo("open a shop in March or April for a boy")).toBe("boards");
  });
});
