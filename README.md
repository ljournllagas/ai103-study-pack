# Study desks

Offline-first exam study apps, one folder per exam under `exams/` (chapters, questions, `exam.json`). The shared build, test and Worker code is in `engine/`; the deployed site is `site/`.

- Exams: [`exams/ai103/README.md`](exams/ai103/README.md) (published). `exams/ai200/` is an unpublished draft scaffold.
- Adding an exam: [`docs/new-exam.md`](docs/new-exam.md).

```
node engine/build-quiz.mjs --exam ai103   # build the quiz (draft exams build to .draft/<id>/, never site/)
node --test engine/app.test.mjs engine/page-dates.test.mjs engine/engine.test.mjs engine/parity.test.mjs engine/ste100.test.mjs   # all tests
```

## Cloud sync and accounts

`/api/progress` accepts either a 16-character sync code in the `Authorization` header or the session
cookie of a signed-in account. An account owns one sync code internally, so both paths share the same
row, conflict handling and backups. Passwords are PBKDF2-SHA256 hashes in D1; sessions last 180 days
and are refreshed on use.

```
npx wrangler d1 execute ai103-sync --file engine/schema.sql --remote   # once, before deploying accounts
npx wrangler secret put REGISTRATION_SECRET                            # the setup secret typed to create an account
npx wrangler deploy
```

An account's cloud copy never expires; an anonymous sync code still goes after 90 idle days. There is no
self-service reset. A device that is still signed in can export its progress, and the owner can set a new
password by hand:

```
node -e "const c=require('node:crypto'),s=c.randomBytes(16);console.log(['pbkdf2','sha256',100000,s.toString('base64'),c.pbkdf2Sync('NEW-PASSWORD',s,100000,32,'sha256').toString('base64')].join('$'))"
npx wrangler d1 execute ai103-sync --remote --command "UPDATE accounts SET password_hash='<printed>' WHERE username='<name>'"
```
