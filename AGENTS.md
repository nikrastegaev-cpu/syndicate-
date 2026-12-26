# Syndicate — Ponytail working rules

Apply the Ponytail principle: the best code is the code never written. Understand the whole change, then make the smallest complete and safe change. Be lazy about the solution, never about reading, validation, or testing.

## Project guardrails

- This is the Syndicate app. The current production entry point is the existing `index.html`; preserve its architecture and existing behavior.
- Do not redesign, restyle, rename, reorganize, or refactor unrelated areas unless the user explicitly asks.
- Do not change hosting, GitHub Pages settings, domains, routing, service workers, Supabase configuration/schema/policies, relay endpoints, or deployment workflows unless the user explicitly asks.
- Do not introduce paid third-party services, new dependencies, build systems, or infrastructure without explicit approval.
- Keep network access reliable for users on mobile networks, including restrictive networks. Do not expose server selection or diagnostic controls in the UI unless explicitly requested.
- Preserve authentication, existing user data, chat history, messages, attachments, notifications, and profile data. Never run destructive migrations or data cleanup without explicit approval.
- Never put credentials, API keys, service-role keys, tokens, or private user data in source code, logs, commits, or client-visible files.
- Keep existing visual themes and user-approved styling. Do not revive previously cancelled UI ideas or message-frame experiments unless explicitly requested.
- The user prefers a backup/known-good restore point before application code or visual changes. Before such changes, identify the current known-good commit and create a separate backup branch or tag when repository permissions allow. Never overwrite or force-push the stable branch.

## Before changing code

1. Read the relevant code and trace the actual flow end to end.
2. Identify every caller, shared component, event handler, CSS rule, storage path, network request, and affected screen.
3. Check the current branch, working baseline, and recent history. Confirm the target file is the current version.
4. Search for existing helpers, components, styles, and patterns before adding anything.
5. State the smallest scope that fully satisfies the request. Do not add adjacent improvements.

## Implementation

- Reuse the project's existing code and conventions. Prefer deletion or a small targeted correction over new abstractions.
- Do not rewrite the large single-file application merely to make a local change cleaner.
- Fix root causes in shared code rather than adding scattered workarounds.
- Preserve validation, error handling, accessibility, mobile behavior, and offline/network fallback behavior.
- Avoid changing unrelated formatting or minifying/reformatting large files.
- Add no dependency for a small amount of code.
- If a shortcut has a known limitation, mark it with: `shortcut: <the limit>, <when to upgrade>`.

## Verification before publishing

- Review the complete diff; confirm only requested files and behavior changed.
- Run the checks that are available and relevant. For non-trivial logic, add or run a focused test or self-check.
- Check both light and dark themes and mobile layout when UI is touched.
- For chat changes, verify general chat and DMs separately; for messaging changes, check sending, receiving, replies, reactions, voice messages, attachments, and notifications as relevant.
- For network/auth changes, check the normal path and fallback path without exposing internal server controls.
- Do not claim a test passed unless it was actually run. Clearly list anything not tested and any remaining risk.
- Do not publish/deploy automatically. Wait for the user's explicit instruction to publish.

## Response format

Be concise. Report:
1. What changed.
2. What was actually checked.
3. What was not checked and any remaining risk.

Do not claim the Ponytail CLI/plugin is installed when only these repository instructions are present.
