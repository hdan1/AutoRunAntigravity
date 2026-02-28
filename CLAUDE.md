# CLAUDE.md — Antigravity Auto-Run Script

## Purpose

This project contains a JavaScript injection script that automates clicking **Run** and **Retry** buttons in Google Antigravity IDE. It eliminates the need to manually approve every terminal command while the AI agent is working.

## How It Works

The script runs in Antigravity's Developer Tools console (`Ctrl+Shift+I`). It scans the DOM every 2 seconds for Run and Retry buttons and clicks them automatically after a short delay.

## Usage

1. Open Antigravity
2. Open Developer Tools: `Ctrl+Shift+I` → Console tab
3. Paste the script and press Enter
4. The script runs in the background for the session

To stop: run `clearInterval(window.__autoRunInterval)` in the console.

## Target Buttons

The script matches these **exact** button texts from Antigravity's DOM:

| Button | innerText | Action |
|--------|-----------|--------|
| Run | `RunAlt+⏎` | Approves pending terminal commands |
| Retry | `Retry` | Retries failed commands |

**Important:** The script intentionally does NOT click "Always run" buttons. Those are dropdown toggles in Antigravity's UI, not approval buttons. Clicking them repeatedly opens/closes a menu and causes issues.

## Configuration

These constants at the top of the script can be adjusted:

- `CLICK_DELAY` (default: 1500ms) — wait time before clicking a detected button
- `CHECK_SPEED` (default: 2000ms) — how often the DOM is scanned
- `MAX_ACTIONS` (default: 200) — safety limit to prevent infinite clicking

## Key Technical Details

- Uses `dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }))` instead of `.click()` — required for Antigravity's event handlers
- Checks `b.offsetWidth > 0` to ensure buttons are visible, not hidden
- The Run button match excludes any button containing "Always" to avoid the dropdown toggle
- State is stored on `window.__autoRunInterval` and `window.__autoRunCount` so re-pasting the script cleanly resets the previous instance

## When Modifying This Script

- Always run the button diagnostic first to check exact button text:
  ```js
  document.querySelectorAll('button').forEach(b => {
      console.log(`"${b.innerText.trim()}" | visible: ${b.offsetWidth > 0}`);
  });
  ```
- Antigravity updates may change button text — if the script stops working, re-run the diagnostic
- Never add "Always run" to the click targets — it's a dropdown toggle, not an approval button
- Test changes by pasting in console and watching for repeated clicks in the log

## Alternatives

Antigravity has a built-in setting that may eliminate the need for this script:
**Settings (`Ctrl+,`) → Terminal Command Auto Execution → "Always proceed"**

This script is useful when you want auto-approval with logging, action limits, and the ability to stop/start without changing IDE settings.
