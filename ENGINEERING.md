# Engineering standard

How Asteroid is built, checked and released. It applies equally to people and AI agents.

[SPEC.md](SPEC.md) says what the product must do. If the two disagree about behaviour, SPEC.md wins.

## 1. Principles

1. **Correct, then clear, then fast.** Speed work starts only after a slow, obviously correct version exists to compare with.
2. **Prove it.** A claim about accuracy or speed needs a test or a measurement that anyone can repeat.
3. **Make mistakes impossible, not just unlikely.** Prefer a type over a check, a check over a comment, and a comment over memory.
4. **Keep it small.** Every line, dependency and option has to earn its place. Deleting code is progress.
5. **One fact, one place.** Everything else links to it or is generated from it.
6. **Leave a reason.** Code shows what happens. Commits and decision records say why.

## 2. Layout

One package, with folders in strict order. A folder may import only from folders above it. Lint enforces this.

```text
src/
  units/        Angles, time, signs, houses. No dependencies.
  ephemeris/    Reads data packs, returns positions.
  panchangam/   Sunrise, Tamil day, tithi, nakshatra, yoga, karana.
  chart/        Lagnam, houses, divisional charts, dasa.
  rules/        Rule language and evaluator.
  solver/       Search over time.
  places/       Offline search for towns, in Tamil and English.
  fame/         Shared features with well-known people.
  present/      The only door to the interface. Enforces positive-only.
  ask/          Turns a question into a board.
  engine/       Joins all of the above behind the interface's contract.
  app/          React interface, Tamil and English.
rulebook/       Rules as data, with sources and examples.
data/           Built packs, each with a manifest (version, source, licence, hash).
tools/          Python: builds packs, runs the independent reference calculation.
tests/          Golden values, brute-force comparison, end-to-end tests.
docs/adr/       Decision records.
```

Everything above `app/` is pure. It does not read the clock, the network, storage, the locale or random numbers. Whatever it needs is passed in.

## 3. Tools

| Purpose                        | Choice                                                                  |
| ------------------------------ | ----------------------------------------------------------------------- |
| Application                    | TypeScript, Vite, React                                                 |
| Unit and property tests        | Vitest, fast-check                                                      |
| Mutation tests                 | Stryker                                                                 |
| Browser tests                  | Playwright with axe                                                     |
| Data and reference calculation | Python 3.12+, `uv`, Skyfield, pytest, Hypothesis, Ruff, `mypy --strict` |

- Versions are pinned and lock files are committed.
- WebAssembly is used only if a measurement on the reference phone shows that TypeScript misses a budget.

TypeScript runs with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch` and `verbatimModuleSyntax`. `any`, non-null `!` and unexplained `@ts-expect-error` are lint errors.

## 4. Code

### Types and values

- Angles, instants, Julian days, signs and houses are distinct branded types, created only by functions that validate.
- Validate once, where data enters. Inside, trust the types.
- Model alternatives as tagged unions, and handle every case with an exhaustive `switch`.
- Expected failures are return values. Exceptions are for bugs.
- Data is read-only by default.

### Numbers

- Compare angles as whole milliarcseconds. Never compare floating-point angles with `===`.
- Use half-open intervals everywhere: `[start, end)`.
- Every constant has a name, a unit and a source.
- Wrap-around at 360° has one implementation, used by everyone.

```ts
// One nakshatra, 13°20′, in milliarcseconds. Source: SPEC.md section 3.
const NAKSHATRA_MAS = 48_000_000;
```

### Fast paths

- Hot loops allocate nothing. They use typed arrays and plain `for` loops.
- Hot code is marked, has a benchmark, and has a slow twin that tests compare it with.
- An optimisation is merged only with before and after numbers from the same machine.

### Style

- Names use the domain's words from the glossary. Say `sunriseBefore(instant, place)`, not `getSR(t, p)`.
- A function does one thing and fits on a screen.
- Comments explain why, in one or two lines. No commented-out code.
- No abstraction until the third real use.
- No `TODO` without an issue number.

### Look

- Printed like a panchangam: black and red on white paper, and no other colour, tint or shade. In the dark theme it is white and red on black. A test in `src/app/styles` holds every style sheet to this.
- Red is for headings, the Lagnam, what runs now, and what can be chosen on the board. Red is never the only sign: a number, a word or bold type says the same.
- One serif typeface in three widths, thin black lines, square corners.
- Planets are told apart by name. On the board they are small tiles with a short name, and a square always shows its own name and its number beside them. A screen reader hears the full name.

## 5. Spec first

1. **Specify.** Write or change the requirement in SPEC.md, with its ID and a concrete example.
2. **Fail.** Write a test that names the ID, and watch it fail for the right reason.
3. **Pass.** Write the least code that passes.
4. **Tidy.** Improve names and structure while tests stay green.
5. **Prove.** Add property, comparison and boundary tests. Run the benchmark if a budget is involved.
6. **Record.** Add a decision record if a real alternative was rejected.

`npm run trace` compares SPEC.md with the tests. It fails if a `[v1]` requirement being released has no test, or if a test names an ID that does not exist.

## 6. Tests

| Layer        | What proves it                                                                       |
| ------------ | ------------------------------------------------------------------------------------ |
| `units`      | Property tests over the full range, including both sides of 0° and 360°              |
| `ephemeris`  | Comparison with the independent Python and NASA calculation                          |
| `panchangam` | Golden days, plus 1 second before, at, and after every boundary                      |
| `chart`      | Golden charts, plus properties such as "a D1 sign allows exactly 9 D9 signs"         |
| `rules`      | Each rule's matching, non-matching and boundary examples                             |
| `solver`     | Fast search equals brute force on random boards                                      |
| `present`    | No negative finding gets through, and nothing untrue is added                        |
| `app`        | Real browser tests on phone and desktop sizes, in both languages, with keyboard only |

Rules for tests:

- A test name states behaviour and the ID: `SOLVE-003 finds a window shorter than one index slot`.
- Expected values come from an independent source, never from the code under test.
- A golden value changes only in its own commit, with the evidence.
- Random tests print their seed, and a failing seed becomes a permanent test.
- A flaky test is a bug. It is fixed the same day or removed with an issue.
- Coverage shows what was missed; it does not prove quality. Mutation tests do. The starting target is 85% of mutants caught in pure code, and it only goes up.

## 7. Git

- `main` is always releasable. Nobody pushes to it directly.
- A branch lives for a day or two and holds one change. A person keeps at most two open. Each agent has exactly one, in its own worktree.
- Agent branches are reviewed and merged into `integration`. Only a person approves `integration` into `main`.
- Every commit on `main` builds and passes all tests, so `git bisect` always works. A failing test lives on the branch and lands together with the code that fixes it.
- History is linear and commits are signed.
- Refactoring and behaviour changes go in separate commits.
- `bash tools/backup.sh <folder on another drive>` saves every branch and all unfinished work. Run it after each merge into `integration`.

### Commit messages

```text
<type>(<area>): <what the project does now, in plain words, 72 characters at most>

<why, only when the subject does not already say it; three lines at most>

Spec: <IDs, when behaviour changes>
```

Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `data`, `rules`, `build`, `ci`.

Good subjects from this project:

```text
fix(panchangam): take the weekday from the last sunrise, not the calendar
feat(solver): return exact windows even when a match lasts a few minutes
data(zones): reach back to November 1899 for the first Tamil month
```

- Name the thing that changed and what it does now. A reader should not need the diff.
- Say what changed for the user or the next developer, not which files were touched.
- Nothing else goes in a message: no signatures, co-authors, tool names, links to sessions, or emoji.
- Avoid `update`, `misc`, `wip`, `improve`, `various`, and any message that only repeats the diff.
- Proof belongs in the tests and the pull request.

## 8. GitHub

- Work starts from an issue that names the spec IDs and says what "done" looks like.
- A pull request aims for fewer than 300 changed lines, not counting generated files.
- Its description covers what changed, why, proof, risk, and how to undo it. Interface changes include phone and desktop screenshots in both languages.
- The author reviews their own diff first, line by line.
- `main` is protected: pull request required, all checks green, linear history, signed commits, no force push.
- Labels are few: area, type and release.

### Review questions

1. Does the behaviour match the spec ID?
2. Would the test fail if the code were wrong?
3. What happens at the boundary, at sunrise, at midnight and at 360°?
4. Can this be simpler, or not exist at all?
5. Is every number traced to a source?
6. Does anything negative, untrue or private reach the user?

## 9. Checks on every pull request

| Check                          | Blocks merging when                                  |
| ------------------------------ | ---------------------------------------------------- |
| Format, lint, types            | Anything is reported                                 |
| Tests                          | Anything fails                                       |
| Trace                          | A requirement and its test do not match              |
| Mutation, on changed pure code | The score falls                                      |
| Reference comparison           | Two calculations differ by more than the spec allows |
| Budgets                        | Size, accuracy or operation count exceeds the limit  |
| Languages                      | A translation is missing or a banned word appears    |
| Network                        | The app contacts another host                        |
| Licences                       | A dependency or data file has no approved licence    |
| Docs                           | A link is broken or an example no longer runs        |
| Secrets and private data       | A key or real birth detail is found                  |

Shared CI machines vary in speed, so pull requests are judged on counted operations. Wall-clock time is measured on the reference phone before each release.

`npm run check` works offline and takes under a minute: format, lint, types, layers, trace, documents, licences, private data and tests. `npm run check:all` adds the slower jobs of CI: the Python reference, the built site in a browser, budgets and mutation tests. CI has no private rules of its own.

## 10. Documents

| File                     | Holds                           | Changes when                             |
| ------------------------ | ------------------------------- | ---------------------------------------- |
| `README.md`              | What it is and how to run it    | Setup changes                            |
| `SPEC.md`                | Behaviour, definitions, budgets | Behaviour changes                        |
| `ENGINEERING.md`         | This standard                   | The way of working changes               |
| `docs/adr/NNNN-title.md` | One decision each               | Never edited; replaced by a newer record |
| `docs/glossary.md`       | Tamil and English terms         | A term is added                          |
| `BOARD.md` | Who is working on what, and the shared log | An agent starts, is blocked or finishes |
| `data/*/manifest.json`   | Origin, licence, hash           | Data is rebuilt                          |
| `CHANGELOG.md`           | What users will notice          | Every release                            |

- Documents change in the same pull request as the code.
- Examples in documents run as tests.
- Tables that code can produce are generated, never typed.
- Say what is true now. History belongs in Git.
- A document nobody has needed for two releases is deleted.

A decision record has five short parts: context, decision, alternatives rejected and why, consequences, and what would make us revisit it.

## 11. Releases

- The app, the rulebook and the data packs have separate version numbers. Every result shows all three.
- The app uses semantic versioning. A changed definition or a changed answer is always a major version of the part it belongs to.
- A release is built once by CI from a signed tag, tested, and then published unchanged.
- The previous release stays available, and going back takes one step.
- Before a release: all checks green, speed measured on the reference phone, both languages read through, and a full offline test on a phone and a desktop.

## 12. When something breaks

1. Go back to the previous release if users are affected.
2. Write a test that reproduces the problem.
3. Fix the cause, not the symptom.
4. Search for the same mistake elsewhere.
5. Record the cause, and the check that will catch it next time.

A wrong date, time or yoga is the most serious kind of bug, ahead of a crash.

## 13. Security and supply chain

- Few dependencies. Each new one needs a reason, an approved licence and a look at its size and upkeep.
- Install scripts are off by default. GitHub Actions are pinned to full commit hashes.
- A strict content security policy allows only the app's own origin.
- Imported text and data are treated as untrusted and are never run or inserted as HTML.

## 14. AI agents

- Read SPEC.md and this file before changing code.
- Work on one issue at a time, and stop at its edge.
- Never invent a source, verse, licence, measurement or test result. Write "unknown" instead.
- Never change a golden value or weaken a test to make a check pass.
- Never put strategy notes or anyone's birth details into a tracked file.
- Report what was run and what it printed, including failures and skipped steps.
- A person approves every merge into `main`. An astrologer approves every rule.

### Several agents at once

- The lead agent fixes shared types and interfaces first. After that, only the lead changes them.
- Each agent owns a set of folders, a branch and a worktree, listed in `BOARD.md`. It writes nowhere else.
- `BOARD.md` in the main worktree is the one shared board. The lead edits the tables. Everyone else only adds lines to the log, and never edits or removes them.
- An agent logs when it starts, when it is blocked, when it needs a shared type changed, and when it finishes, with what it ran and what failed.
- An agent may push its own branch after a commit that passed every check. It never force-pushes, merges, rebases, or touches another branch.
- The agent that writes a calculation does not produce the values that check it.

## 15. Ready and done

**Ready** means the requirement has an ID, an example, a source for its numbers, and no open question that blocks it.

**Done** means:

- the spec, tests, code and documents agree;
- `npm run check` passes;
- it works on a phone and a desktop, in Tamil and English, offline;
- nothing negative, untrue or private reaches the user;
- someone new could understand why it was built this way.
