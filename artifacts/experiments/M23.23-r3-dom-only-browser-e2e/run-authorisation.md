# M23.23 run 3 — run authorisation

| Item | Value | Label |
|---|---|---|
| Message, in full | `Authorise the run` | FACT |
| Sent | 2026-12-24 06:24:35 IST (`2026-12-24T00:54:35.729Z`) | FACT, from the session transcript |
| Where | the Claude Code session on W1 that prepared run 3 | FACT |
| Sent by | the person using that session, recorded as the project owner | FACT that the message came from the user's side of the session; **who was at the keyboard is not proved by the transcript** |
| It answered | "Authorise browser run 3 under the frozen revision 3 procedure?" | FACT |
| Message id | `1fb10a5d-7dc2-4904-9ef7-ca3f678ac707` | FACT |
| SHA-256 of that transcript line, without its line ending | `2a9b7c0dac300859ce45ac6ccf8dec5d9f2a2551bbcc5a54a20aff361819f649` | FACT |

- **The original** is the session transcript on W1. It is not committed, because it holds local paths and unrelated conversation. The message id and the hash let the owner show that one line and a reviewer check it.
- **The text matches a reply button** that the session offered with its question. The app sends a clicked button as the user's message.
- **Scope:** it authorised the execution of the approved revision 3 procedure, once. The approval of the text was separate: "Approve the text", 2026-12-24 06:22:29 IST.
- **It does not carry over.** Another run needs a new authorisation.

**To complete this record:** the owner confirms by name that they sent the message, in their own words or with a screenshot of it.

*This replaces the note committed in `537d5fc` as `artifacts/experiments/M23.23-owner-authorisation.md`, which gave the same message and time but not its source.*
