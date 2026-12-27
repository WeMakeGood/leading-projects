# How a new version reaches someone by itself

It does for this marketplace, once automatic updating is turned on. It is off until then. A release has to raise the plugin's version ([Claude Code's docs](https://code.claude.com/docs/en/plugins/host-marketplace.md#release-a-new-version)).

## What happens once it is on

Claude Code [waits a random time of up to ten minutes](https://code.claude.com/docs/en/plugins/loading.md#when-auto-update-runs) after the first thing you send, then fetches. Seen: the new version on disk after 18 s to 619 s, over seven sessions. The running session kept the old copy until `/reload-plugins`, and a new session had the new one. A session sent nothing fetched nothing in 11 minutes. So a session closed before the wait ends gets nothing (read from the code, not tried).

2.1.325 said `Plugin updated: leading-projects · Run /reload-plugins to apply`. No notice was seen on 2.1.358.

## Turning it on

**In a terminal:** `/plugin`, the **Marketplaces** tab, `leading-projects`, **Turn on auto-update** (**Enable auto-update** on 2.1.325), then quit and start again. An update did not arrive in the session where it was clicked, on either version: the list of marketplaces to update seems to be fixed when the first thing is sent, and `/plugin` counts. In the session after, it arrived.

Where it is clicked decides which file is written, in a project setup has set up (tried on 2.1.358):

| Clicked from | Written | Who it turns on for |
| --- | --- | --- |
| inside the set-up project | `"autoUpdate": true` in the project's shared `.claude/settings.json`; the person's own settings are unchanged | everyone in the project, once committed |
| the home folder | `"autoUpdate": true` in `~/.claude/settings.json`; the shared file is unchanged | that person |

Both also record it in `~/.claude/plugins/known_marketplaces.json`.

**In VS Code:** the `/plugins` window has no switch for it. [Its docs](https://code.claude.com/docs/en/plugins/install.md#manage-marketplaces-in-vs-code) list add, refresh and remove, and the extension's screen code has no such words. A line in `~/.claude/settings.json` does it, in the `leading-projects` entry that installing wrote there. The README's `--scope project` command writes that entry too, without the line.

```json
"extraKnownMarketplaces": {
  "leading-projects": {
    "source": { "source": "git", "url": "https://github.com/WeMakeGood/leading-projects.git" },
    "autoUpdate": true
  }
}
```

The extension's own `claude`, driven as the extension drives it, updated with that line, and `/reload-plugins` sent as a message loaded the new copy. Its output said nothing about the update.

## `"autoUpdate": true` in a project's `.claude/settings.json`

It works. A teammate's computer that had only run the README's `--scope project` command got the new version, with no step of their own.

What else it does:

- It reaches everyone who works in that project and has trusted the folder.
- It also updated a teammate's own install for all their projects. An install for a different project was left alone.
- A teammate's `~/.claude/plugins/known_marketplaces.json` then recorded auto-update as on. Whether updates then go on in their other projects wasn't tried.
- Turning it off on the `/plugin` screen there rewrites the team's shared file to `"autoUpdate": false`, on both versions.

It doesn't move a team at one moment. Each computer fetches in its own session, so teammates are on the same release only once each has had a session long enough to fetch it and has started another (inferred from the above).

Setup doesn't write the line, and leaves an entry that is already there as it is. A project already set up gets it by hand, or by the click from inside it.

## Not seen

GitHub itself (a repository on this machine stood in for it), the VS Code window, the desktop app, Windows, and an install made from the VS Code window.

## Run it

```sh
node plan/research/automatic-updates/try.mjs [case ...]
```

`try.mjs` has the cases, and `computer.mjs` makes the throwaway home, the made-up repository and the stand-in for the model. A case that waits takes up to 12 minutes, and they run side by side. It needs `claude` and, for some cases, the VS Code extension. Claude Code's own updating was off, with plugin updating [forced on](https://code.claude.com/docs/en/plugins/org.md#turn-updates-off-for-the-whole-fleet) beside it.
