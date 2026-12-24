import { describe, expect, it } from "vitest";
import { findPrivateData, isPrivateFile } from "./private-data.mjs";

// The samples are put together here, so that this file does not trip the check itself.
const join = (...parts) => parts.join("");
const what = (text) => findPrivateData(text).map((problem) => problem.replace(/;.*/, ""));

describe("keys and personal details", () => {
  it.each([
    ["private key", join("-----BEGIN RSA PRIV", "ATE KEY-----")],
    ["GitHub token", join("gh", "p_", "a1B2".repeat(9))],
    ["cloud key", join("AK", "IA", "ABCD1234EFGH5678")],
    ["service key", join("s", "k-", "abcdefghij0123456789")],
    ["signed token", join("ey", "Jhbguiabcde", ".ey", "Jzdwiabcdef", ".x")],
    ["password", join("pass", 'word = "correct-horse-battery"')],
    ["personal folder", join('"/ho', 'me/someone/file"')],
    ["personal folder", join("C:", "\\Users\\someone")],
    ["e-mail address", join("someone", "@", "mail.test.in")],
    ["phone number", join("+91 98765", " 43210")],
  ])("PRIV-005 finds a %s", (name, text) => {
    expect(what(`first line\n${text}`)).toEqual([`2: ${name}`]);
  });

  it.each([
    "someone@example.org",
    "1+users@users.noreply.github.com",
    "uses: actions/checkout@0123456789abcdef0123456789abcdef01234567",
    "https://example.org/home/page/",
    "2026-12-24T06:27:36+05:30",
    'const token = ""',
    `[data-token="$\{current.body}"]`,
  ])("PRIV-005 leaves %s alone", (text) => {
    expect(findPrivateData(text)).toEqual([]);
  });
});

it("PRIV-005 finds keys in packed data, but no addresses that are there by chance", () => {
  const packed = "#$%".repeat(400);
  expect(what(packed + join("a.b", "@", "c.de"))).toEqual([]);
  expect(what(packed + join("gh", "p_", "a1B2".repeat(9)))).toEqual(["1: GitHub token"]);
});

describe("birth details", () => {
  const birth = join("bir", "th");

  it("PRIV-005 finds a birth date and time in one line and across lines", () => {
    // Every date here is invented.
    const found = ["1: birth date and time"];
    expect(what(`${birth}: 1990-05-17 04:20`)).toEqual(found);
    expect(what(`const ${birth} = {\n  date: "1990-05-17",\n  time: "04:20",\n};`)).toEqual(found);
    expect(what("பிறந்த நேரம் 17/05/1990 4:20")).toEqual(found);
  });

  it("PRIV-005 accepts them when they are marked as invented", () => {
    expect(what(`// Invented.\nconst ${birth} = "1990-05-17 04:20";`)).toEqual([]);
  });

  it("PRIV-005 needs both a date and a time", () => {
    // Invented as well.
    expect(what(`- 2026-12-24 01:25 | people | NOTE | the day of ${birth}`)).toEqual([]);
    expect(what(`${birth} on 1990-05-17`)).toEqual([]);
    expect(what(`a ${birth} within 5 minutes of 06:27`)).toEqual([]);
  });
});

it("PRIV-005 refuses private files by name", () => {
  const refused = ["PLAN.md", ".env", "app/.env.local", "id_rsa", "certs/site.pem"];
  expect(refused.filter(isPrivateFile)).toEqual(refused);
  expect(["README.md", "src/app/environment.ts", "tools/keys.mjs"].filter(isPrivateFile)).toEqual(
    [],
  );
});
