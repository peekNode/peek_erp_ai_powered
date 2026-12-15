# Prompts

Every word sent to the AI model lives in these text files, so wording can be changed without touching code.
In development a change is picked up on the next question; in production after a restart.

| File | Sent | Notes |
|---|---|---|
| `system.txt` | every request, first | **Keep it free of dates, names and other changing text.** It is identical for everyone, so providers bill repeats at a fraction of the price (prompt caching). |
| `turn.txt` | around each question | `{{placeholders}}` are filled by `assistant/context.js`. |
| `style.*.txt` | one per question | `short` / `detailed` follow the *AI Answer Length* setting, `report` is used for reports. |
| `language.*.txt` | one per question | follows the *AI Answer Language* setting. |

Tool descriptions are part of the prompt too. They sit next to the code that runs them, in `../tools/modules/`.
Texts shown without AI (alerts, table headings, suggested questions) are in `../locales/`.
