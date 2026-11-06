# Study desks

Offline-first exam study apps, one folder per exam under `exams/` (chapters, questions, `exam.json`). The shared build, test and Worker code is in `engine/`; the deployed site is `site/`.

- Exams: [`exams/ai103/README.md`](exams/ai103/README.md) (published). `exams/ai200/` is an unpublished draft scaffold.
- Adding an exam: [`docs/new-exam.md`](docs/new-exam.md).

```
node engine/build-quiz.mjs --exam ai103   # build the quiz (draft exams build to .draft/<id>/, never site/)
node --test engine/app.test.mjs engine/page-dates.test.mjs engine/engine.test.mjs engine/parity.test.mjs   # all tests
```
