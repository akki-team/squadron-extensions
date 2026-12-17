# Writing a Squadron extension

An extension adds things to Squadron without rebuilding it: buttons and menu entries, tools that agents can call, panels beside the conversation, colors. It can be a single `extension.json`, or carry logic written in Rust and compiled to WebAssembly.

- [Quick start](#quick-start)
- [extension.json](#extensionjson)
- [Logic in Rust](#logic-in-rust)
- [Panels](#panels)
- [Opening New agent](#opening-new-agent)
- [Secrets and network](#secrets-and-network)
- [Permissions and approval](#permissions-and-approval)
- [Limits](#limits)
- [Test and debug](#test-and-debug)
- [Publish](#publish)

## Quick start

1. Install Rust and the WebAssembly target:

   ```sh
   rustup target add wasm32-wasip2
   ```

2. Copy [`examples/hello`](../examples/hello) to a folder of your own, and depend on the API from git instead of the local path:

   ```toml
   [dependencies]
   squadron_extension_api = { git = "https://github.com/akki-team/squadron-extensions" }
   ```

3. Build:

   ```sh
   cargo build --release --target wasm32-wasip2
   ```

4. In Squadron, open Settings › Extensions (also in the Squadron menu), click **Add an extension**, then **A folder on this computer**, and choose your folder.

Squadron reloads the extension within a second each time `extension.json` or the `.wasm` file changes. A local folder comes before an installed extension with the same id, so you can work on a published extension without uninstalling it.

## extension.json

```json
{
  "id": "hello",
  "version": "1.0.0",
  "api": 1,
  "name": { "en": "Hello", "fr": "Hello" },
  "description": { "en": "Example extension written in Rust" },
  "wasm": "target/wasm32-wasip2/release/hello.wasm",
  "contributes": {
    "items": [
      { "slot": "agent.tools", "id": "count", "label": { "en": "Count" }, "icon": "plus", "action": { "run": "count" } },
      { "slot": "agent.tools", "id": "panel", "label": { "en": "Hello panel" }, "icon": "grid", "action": { "panel.open": "main" } }
    ],
    "tools": [{ "name": "clicks", "description": "Tells how many times the user clicked the Count button." }],
    "panels": [{ "id": "main", "title": { "en": "Hello" }, "page": "panel/index.html" }],
    "secrets": [{ "id": "token", "label": { "en": "GitHub token" } }],
    "theme": { "accent": "#4fa3e0" }
  },
  "permissions": { "exec": ["git"], "network": ["api.github.com"] }
}
```

Every problem in the manifest shows under the extension in Settings › Extensions, and an extension with a problem adds nothing.

### Top level

| Field | Required | Rule |
| --- | --- | --- |
| `id` | yes | Lowercase letters, digits and dashes, 40 characters at most. It prefixes everything the extension adds, so it never changes once published. |
| `version` | yes | Like `1.2.3`. |
| `api` | yes | `1`. |
| `squadron` | no | The Squadron versions the extension runs on: `">=0.45.0"`, or `">=0.45.0 <0.50.0"` when it stops working from a version on. Discover and updates offer the newest version that fits the user's Squadron; an installed version that does not fit is turned off until the user updates one or the other. |
| `name` | yes | A text: `{ "en": "…", "fr": "…" }`. English is required; other languages are optional and fall back to English. |
| `description` | no | A text. |
| `category` | no | The section of Settings › Extensions that lists the extension: an id from [`categories.json`](../categories.json) (`theme`, `forge`, `tools`…). Without it, the registry files an extension with `contributes.theme` or `contributes.overlay` under `theme`, one with `contributes.forge` under `forge`, and any other under `tools`. The registry refuses an id that `categories.json` does not list; Squadron derives the category the same way when it does not know the id. See [Categories](#categories). |
| `logo` | no | The path of an `.svg` file inside the extension folder, not hidden, 64 KB at most. Squadron shows it as an image, so its scripts never run, on the extension's page, in Settings, Manage, updates and About, and on items with `"icon": "logo"`. The registry copies it into `index.json`, so the catalog shows it before install. Without it, the first letter of the name on a color. A logo that is missing, too large or not SVG puts the extension in error. Since Squadron 0.47.0. |
| `wasm` | no | The path of the compiled component, inside the extension folder. Needed for `run` actions, tools without `command`, and anything in [Logic in Rust](#logic-in-rust). |
| `native` | no | `{ "crate": "engine", "bin": "sq-db" }`: a program the registry compiles for every system from the Rust crate in that folder. See [Native programs](#native-programs). |
| `permissions` | no | See [Permissions and approval](#permissions-and-approval). |

### contributes.items

Buttons and menu entries. Squadron draws them in its own style: an extension chooses the words, the icon and the action, never the look.

| Field | Rule |
| --- | --- |
| `slot` | `agent.tools` (the toolbar of an agent), `agent.menu` (its ⋯ menu, before Archive), `menu.squadron` (the Squadron menu) `artifact.actions` (the Share menu of the Artifacts panel, after Publish on claude.ai) or `header.pages` (a global page in the Extensions menu of the header, opened in place of the agent list and the conversation like Overview, its action always `panel.open`; since Squadron 0.71.0). |
| `id` | Lowercase letters, digits and dashes, unique in the extension. The item's key is `<extension>.<id>`. |
| `label` | A text. |
| `hint` | Optional text, shown under the label in menus and as a tooltip on buttons. |
| `icon` | Optional, one of `editor`, `pull`, `terminal`, `diff`, `kanban`, `remote`, `subagents`, `artifact`, `branch`, `options`, `context`, `turns`, `tasks`, `persona`, `plus`, `copy`, `folder`, `archive`, `stop`, `pin`, `grid`, `jump`, `update`, `mcp`, or `logo` for the extension's `logo` in color (since Squadron 0.47.0). |
| `projects` | Optional, `"opt-in"` on an `agent.tools` item of an extension with `wasm`: the item shows only in the projects the extension names with `host::set_item_projects`. Until it names any, it shows nowhere, projects added later included. Another slot, another value or no `wasm` puts the extension in error. See [Showing an item only in some projects](#showing-an-item-only-in-some-projects). Since Squadron 0.84.0. |
| `tickets` | Optional, `true` on one `header.pages` item of an extension with `wasm`: a click on one of the extension's ticket chips opens that page and sends `ticket.clicked`; with a preview panel, the click opens the preview dialog and its "Open in …" button opens the page. A second item with it, another value, another slot or no `wasm` puts the extension in error. See [Opening a page from a ticket chip](#opening-a-page-from-a-ticket-chip). Since Squadron 0.91.0. |
| `keys` | Optional keyboard shortcut that runs the item as if clicked: `"Ctrl+Shift+G"`, `"F9"`. Written as Squadron shows its shortcuts: `Ctrl`, `Alt`, `Shift`, `Meta` in that order, then the key, a letter in upper case. It needs `Ctrl`, `Alt` or `Meta`, unless the key is `F1` to `F24`. Not on `artifact.actions`. It acts on the agent on screen, from anywhere but the terminal and the code editor, and never while a dialog is open. Squadron's shortcuts, including those the user rebound, come first; when two items share keys, the first in the spotlight order wins. Keys written otherwise put the extension in error. Since Squadron 0.70.0. |
| `action` | Exactly one of the actions below. |

| Action | What a click does |
| --- | --- |
| `{ "terminal.run": "lando logs -f" }` | Runs the command in the agent's terminal and shows it. One line. The user allows the command first. |
| `{ "prompt.insert": "Review this diff…" }` | Adds the text to the message the user is writing to the agent. `{agent.id}` and `{agent.dir}` become the agent's id and folder, its worktree when it has one (since Squadron 0.70.0). |
| `{ "url.open": "https://…" }` | Opens the link in the browser. `https://` only. |
| `{ "squadron": "kanban" }` | Runs a Squadron action: `newAgent`, `jump`, `kanban`, `editor`, `terminal`, `diff`, `sidebar`, `find`, `interrupt`, `back`, `forward`, `search`, `projects`, `quit`. |
| `{ "run": "count" }` | Calls `run("count", agent)` in the extension's WebAssembly. Needs `wasm`. |
| `{ "panel.open": "main" }` | Opens or closes one of the extension's panels. |
| `{ "artifact.share": { … } }` | Makes the item a share destination of the open artifact. `artifact.actions` only. See [Sharing an artifact](#sharing-an-artifact). |

`terminal.run`, `prompt.insert` and `panel.open` need an agent, so they cannot go in `menu.squadron`.

Users move and hide extension items like built-in ones, in Settings › Layout or by asking an agent.

### contributes.tools

Tools that every agent started by Squadron can call, through the `squadron-extensions` MCP server. An agent sees the tool `hello_clicks` for the tool `clicks` of the extension `hello`. Tools appear and disappear in running sessions without a restart.

| Field | Rule |
| --- | --- |
| `name` | Lowercase letters, digits and underscores, 40 characters at most. |
| `description` | Tells the agent when to use the tool. Required. |
| `command` | Optional. A shell command run in the agent's folder; the agent receives the last 30,000 characters of its output. Since 1.17.0 it receives no secret. Without `command`, Squadron calls `call_tool` in the WebAssembly. |
| `input` | Optional JSON schema of type `object` for the tool's arguments. The WebAssembly receives them as JSON. |

Claude Code asks the user before each call, as for any tool.

### contributes.panels

| Field | Rule |
| --- | --- |
| `id` | Lowercase letters, digits and dashes. |
| `title` | A text. |
| `page` | The path of an `.html` file inside the extension folder. |
| `window` | Optional, Squadron 0.52 and later. `"floating"`, `"maximized"` or `"fullscreen"` opens the panel in its own window instead of beside the conversation. A floating window is resizable and comes back with its last size and position. |
| `tickets` | Optional, `true` on one panel of an extension with `wasm`: a click on one of the extension's ticket chips opens that panel in a dialog and sends `ticket.preview`. A second panel with it, another value or no `wasm` puts the extension in error. See [Previewing a ticket chip in a dialog](#previewing-a-ticket-chip-in-a-dialog). Since Squadron 0.91.0. |

See [Panels](#panels).

### contributes.secrets

| Field | Rule |
| --- | --- |
| `id` | Lowercase letters, digits and dashes. |
| `label` | A text. |
| `hint` | Optional text, for example where to create the token. |
| `url` | Optional `https://` link, shown under the field: the `hint` becomes the link, or "Create one" without a `hint`. Opens in the browser. Since Squadron 0.46.2. |

See [Secrets and network](#secrets-and-network).

### contributes.accounts

For a service whose address depends on the user, such as Jira or a self-hosted GitLab, with one or more accounts. Since 1.3.0.

```json
"accounts": {
  "label": { "en": "Jira sites", "fr": "Sites Jira" },
  "fields": [
    { "id": "site", "label": { "en": "Site" }, "kind": "host", "hint": { "en": "company.atlassian.net" } },
    { "id": "email", "label": { "en": "Email" } },
    { "id": "token", "label": { "en": "API token" }, "kind": "secret",
      "hint": { "en": "Create API token (not “with scopes”)" }, "url": "https://id.atlassian.com/manage-profile/security/api-tokens" }
  ]
}
```

| Field | Rule |
| --- | --- |
| `label` | A text, the title of the list in Settings › Extensions. |
| `fields` | At least one field, each id once. |
| `fields[].id` | Lowercase letters, digits and dashes. |
| `fields[].label` | A text, shown as the field's placeholder. |
| `fields[].hint` | Optional text, shown under the field. |
| `fields[].url` | Optional `https://` link, such as the page that creates the token: the `hint` becomes the link, or "Create one" without a `hint`. Opens in the browser. Since Squadron 0.46.2. |
| `fields[].kind` | `text` (the default), `host`, `secret` or `captured`. One `host` field at most. `captured` is a secret the user never types: the extension fills it from a service's answer with `host::fetch_capture`, such as an OAuth refresh token, or Squadron fills it with the code of `host::authorize` since 1.18.0. Since 1.16.0. |
| `fields[].copy` | Optional list of one-line strings, each once, such as the scopes a token needs. Squadron shows each as a button under the field's hint; a click copies it and the button reads "Copied" for 1.5 s. Plain strings, not texts. Since Squadron 0.54.0. |
| `fields[].group` | Optional text, such as `{ "en": "Google OAuth client", "fr": "Client OAuth Google" }`. Consecutive fields with the same `group` show together in a block titled with it. An older Squadron ignores it. Since Squadron 0.74.0, with no API change: declare `"squadron": ">=0.74.0"` to rely on it. |
| `check` | Optional, `true` to test accounts before they are saved and show in the list whether each one works. Needs `wasm` and `check_account`. Since Squadron 0.49.0. See [Testing an account](#testing-an-account). |

The user adds, edits and removes accounts in the extension's details, or in the form `host::open_account` opens. Since Squadron 0.74.0, the form shows one field per line, in the order of the manifest. Every field is required but `captured` ones. A `host` field takes what the user types, such as `https://acme.atlassian.net/jira`, and keeps `acme.atlassian.net`. `secret` fields go to the system keyring; leaving one empty while editing keeps the saved value. Since Squadron 0.74.0, all `captured` fields show as a single sign-in line, "Sign-in · after you save, the service opens in your browser", then "Signed in" once one of them is set, without their `label` and `hint`; saving the form keeps them. Removing an account removes its secrets, captured ones included; uninstalling the extension removes its accounts and their secrets.

See [Accounts](#accounts).

### contributes.settings

Options that Squadron draws on the extension's page in Settings › Extensions, and a settings page of the extension's own under them. Since 1.4.0.

```json
"settings": {
  "options": [
    { "id": "sprint", "label": { "en": "Tickets in the panel" }, "hint": { "en": "…" }, "kind": "select", "default": "open",
      "choices": [{ "value": "open", "label": { "en": "Open sprint" } }, { "value": "next", "label": { "en": "Open and next sprints" } }] },
    { "id": "chips", "label": { "en": "Ticket keys in messages" }, "kind": "toggle", "default": true },
    { "id": "limit", "label": { "en": "Tickets per search" }, "kind": "number", "min": 1, "max": 100, "default": 50 },
    { "id": "folder", "label": { "en": "Download folder" }, "kind": "text" }
  ],
  "page": "settings/index.html",
  "title": { "en": "Sharing" }
}
```

| Field | Rule |
| --- | --- |
| `options[].id` | Lowercase letters, digits and dashes, each id once. |
| `options[].label`, `options[].hint` | A text, and an optional text under it. |
| `options[].kind` | `toggle`, `select` (with `choices`, each a `value` and a `label`), `text` (one line) or `number` (optional `min` and `max`). |
| `options[].default` | Optional, of the kind of the option. Without it: off, `min` or 0, the first choice, an empty text. |
| `page` | Optional, the path of an `.html` file inside the extension folder, shown under the options while the extension is on. |
| `title` | Optional text above the page. |

Squadron keeps the values the user changed, checks them against the manifest, and falls back on the default when one no longer fits after an update. `host::options()` returns all of them as a JSON object by id, defaults included, and the event `options.changed` carries the same object each time the user changes one. The settings page works like a panel: `squadron.send` sends `settings.message` to the WebAssembly, which answers with `host::settings_post`. It and the panels also get `squadron.options` and `squadron.setOption(id, value)`, which need no WebAssembly.

### contributes.forge

Makes the extension the provider of pull requests and pipelines for the projects whose remote it recognizes. Needs `wasm` and `accounts`. Since 1.8.0. See [Forge providers](#forge-providers).

```json
"forge": {
  "remotes": ["^github\\.com/(?<owner>[A-Za-z0-9_.-]+)/(?<name>[A-Za-z0-9_.-]+)$"],
  "links": ["https?://(?:www\\.)?github\\.com/(?<owner>[A-Za-z0-9_.-]+)/(?<name>[A-Za-z0-9_.-]+)/pull/(?<number>[0-9]+)"],
  "calls": ["pull", "numbered", "lists", "remarks", "me", "reply", "resolve", "post", "merge", "update", "create", "runs", "people", "reviewers"],
  "verdicts": ["approve", "request_changes", "comment"]
}
```

| Field | Rule |
| --- | --- |
| `remotes` | Regexes matched, anchored, against the origin remote as `host/path`: lowercase host, no scheme, user or port, no `.git` nor trailing `/`. `git@github.com:Acme/Shop.git` gives `github.com/Acme/Shop`. |
| `links` | Regexes for a pull request's web address, unanchored, with a `number` group. Squadron uses them for the chips of links in conversations and to find the pull request an agent opened. |
| `{account}` | In `remotes` and `links`, the `host` fields of the extension's accounts, for self-hosted servers. |
| Groups | Named groups only. The repo is the value of every group but `number`, in order, joined by `/`. Use one pattern per form and ASCII classes, no `\w`, no lookaround: the same pattern runs in Rust and in JavaScript. |
| `calls` | The calls the extension answers. Squadron hides what needs a call that is not listed. |
| `verdicts` | Optional, all three by default: the verdicts a review may post. |

The forge's name and logo are the extension's. The registry copies `remotes` into `index.json`, so that Squadron offers to install the extension for a project whose remote no installed extension recognizes.

### contributes.skills

Folders of the extension, each holding a `SKILL.md`, that become skills of every agent, named `<extension>:<folder>`:

```json
"skills": ["skills/share"]
```

The user allows them first, like commands. Squadron copies them into a plugin folder and starts Claude Code with `--plugin-dir`, so they reach the agents started or restarted after the approval. Files beside `SKILL.md` (scripts, templates) come along.

### contributes.theme

Squadron color variables and their values, for example `{ "accent": "#4fa3e0" }`. Values are colors only: `#rgb`, `#rrggbb`, `rgb()`, `rgba()`, `hsl()`, `hsla()`.

### contributes.overlay

A page of the extension that Squadron lays over the window while the extension's theme is chosen in Settings › Preferences › Theme: snow, rain, a code rain. Since Squadron 0.69.0, so declare `"squadron": ">=0.69.0"`.

```json
"overlay": { "page": "overlay.html", "area": "window" }
```

| Field | Rule |
| --- | --- |
| `page` | The path of an `.html` file inside the extension folder. |
| `area` | `window` (the default) covers the whole window, `header` only the header, 54 px high. |
| `layer` | `above` (the default) keeps the overlay over the window. `behind` draws it under the header's buttons and tabs, on the header's transparent background; elsewhere the app's own backgrounds hide it, so it suits `"area": "header"`. Since Squadron 0.70.0, so declare `"squadron": ">=0.70.0"`: an older Squadron refuses the unknown key and shows the extension in error. `backdrop` draws it under the whole interface, on the window's background (`bg-app`): it shows wherever the theme gives the app's backgrounds (`bg-main`, `bg-sidebar`, `bg-rail`, `surface-*`…) an alpha in `contributes.theme`, for example `"bg-main": "rgba(10, 17, 27, 0.55)"`, behind the conversation, the agent list and the Overview; where a background stays opaque, it hides the page. Sticky headers painted with `bg-main`, like the Overview's column headers, let the scrolled rows show through when `bg-main` is translucent, so keep its alpha high enough. Since Squadron 0.83.0, so declare `"squadron": ">=0.83.0"`: an older Squadron refuses the unknown value and shows the extension in error. |

- An extension with an overlay and no `theme` colors still shows in the list of themes.
- The page sits in a sandboxed frame (`allow-scripts`) above the interface (under it with `"layer": "backdrop"`), which takes no click, focus or scroll: the user works through it. It draws what it wants, usually in a `<canvas>` sized to `innerWidth` and `innerHeight` and redrawn with `requestAnimationFrame`.
- The frame is transparent. Give the page `html, body { margin: 0; background: transparent }` and leave out `kit.css`, which paints a background.
- Never declare a `color-scheme`, neither in CSS nor in a `<meta name="color-scheme">`: WebKit then paints the frame opaque, and it hides the whole window.
- Like a panel, the page gets the [theme variables](#theme) and `squadron.options(callback)`, which calls back with the values of [`contributes.settings`](#contributessettings) and again each time the user changes one. Keep the defaults in the page too and merge the values over them. Both arrive by message once the page has loaded, so read the variables with `getComputedStyle(document.documentElement)` in the callback, and again on a `message` event whose `data.squadron` is `'theme'`, sent when the user changes theme.
- Squadron removes the overlay when the system asks for reduced motion (`prefers-reduced-motion`).

The seven `effect-*` folders in [`examples`](../examples) are overlays with their own settings, one theme each: snow, code rain, fireflies, embers, stars, rain and aurora.

## Logic in Rust

The WebAssembly runs inside Squadron, one instance per extension, and keeps running while its panels are closed. Implement only what you need:

```rust
use squadron_extension_api::{Agent, Extension, host, squadron_extension};

struct Hello;

impl Extension for Hello {
    fn on_event(name: String, agent: Option<Agent>, data: String) {
        if name == "agent.done" {
            if let Some(agent) = agent {
                host::notify("Hello", &format!("{} finished its turn.", agent.name));
            }
        }
    }

    fn run(action: String, agent: Option<Agent>) -> Result<(), String> {
        match action.as_str() {
            "greet" => {
                let agent = agent.ok_or("No agent to greet.")?;
                host::insert_prompt(&agent.id, &format!("Hello {}!", agent.name));
                Ok(())
            }
            _ => Err(format!("Unknown action {action}.")),
        }
    }

    fn call_tool(name: String, input: String, agent: Option<Agent>) -> Result<String, String> {
        Err(format!("Unknown tool {name}."))
    }
}

squadron_extension!(Hello);
```

An `Agent` has `id`, `name`, `project` and `dir`, the folder the agent works in (its worktree, or its project). An error returned by `run` shows to the user; an error returned by `call_tool` goes back to the agent.

Without `exec` nor `agents: ["read"]` in `permissions`, the `Agent` that events, actions and tools receive has an empty `dir`, and its `project` is the project's opaque id, the one `host::projects` gives, instead of its folder. Since 1.7.0.

`check_account` tests an account the user adds or saved: see [Testing an account](#testing-an-account). Since 1.6.0.

`forge` answers Squadron's pull request and pipeline calls: see [Forge providers](#forge-providers). Since 1.8.0.

### Events

`on_event` receives:

| Event | Agent | `data` |
| --- | --- | --- |
| `started` | none | `{}`. Sent once the extension is loaded, also after a reload. |
| `agent.done` | yes | `{}`. The agent finished its turn. |
| `agent.waiting` | yes | `{ "waiting": …, "kind": … }`. The agent waits for the user; `kind` is `permission`, `question`, or `null` when Squadron cannot tell. Without `exec` nor `agents: ["read"]`, only `{ "kind": "permission" }` or `{ "kind": "question" }`, `{}` otherwise. |
| `timer` | none | `{}`. The delay of `host::set_timer` is over. Since 1.1.0. |
| `panel.message` | the agent of the panel | `{ "panel": "<id>", "message": … }`. A panel called `squadron.send`. |
| `accounts.changed` | none | `{}`. The user added, edited or removed one of the extension's accounts. Since 1.3.0. |
| `options.changed` | none | The values of `host::options()`. The user changed one of the extension's options. Since 1.4.0. |
| `settings.message` | none | `{ "message": … }`. The extension's settings page called `squadron.send`. Since 1.4.0. |
| `new-agent.regenerate` | none | `{ "draft": "<id>", "choices": ["<id>", …] }`. The user clicked Regenerate, or changed the checkboxes of a draft without touching its first message. See [Opening New agent](#opening-new-agent). Since 1.5.0. |
| `new-agent.started` | the agent that started | `{ "draft": "<id>" }`. The user started the agent of a draft. Since 1.5.0. |
| `new-agent.closed` | none | `{ "draft": "<id>" }`. The window closed without starting an agent, or the user unlinked it. Since 1.5.0. |
| `panel.closed` | none | `{ "panel": "<id>" }`. One of the extension's panels closed. Since 1.7.0. |
| `account.form` | none | `{ "form": "<id>", "account": "<id>" }` once the user saved the form of `host::open_account`, or `{ "form": "<id>", "error": "…" }` once they cancelled it, closed Settings, or another `host::open_account` of the extension replaced it. Since 1.16.0. |
| `account.authorized` | none | `{ "account": "<id>", "field": "<id>" }` once the browser came back from `host::authorize` with the code, or the same with `"error": "…"` when the service refused, after 5 minutes without answer, or when another `host::authorize` of the extension replaced it. Since 1.18.0. |
| `notification.clicked` | none | `{ "page": "<id>", "data": … }`. The user clicked a notification of `host::notify_page`, once its page is open. The page may still be loading: keep what to show and post it once the page says it is ready. Since 1.22.0. |
| `ticket.clicked` | none | `{ "page": "<id>", "key": "…", "url": "…" }`. The user clicked one of the extension's ticket chips, once its `header.pages` item with `"tickets": true` is open, or since 1.34.0 from the "Open in …" button of its preview dialog; `page` is the item's id. `key` and `url` are untrusted text. See [Opening a page from a ticket chip](#opening-a-page-from-a-ticket-chip). Since 1.33.0. |
| `ticket.preview` | none | `{ "panel": "<id>", "key": "…", "url": "…" }`. The user clicked one of the extension's ticket chips, once the page of its panel with `"tickets": true` is loaded in the preview dialog; `panel` is the panel's id. `key` and `url` are untrusted text. See [Previewing a ticket chip in a dialog](#previewing-a-ticket-chip-in-a-dialog). Since 1.34.0. |
| `file.saved` | none | `{ "id": "<id>", "path": "…" }` once the user saved the file of `host::save_as` where they chose, `{ "id": "<id>", "cancelled": true }` when they cancelled the dialog, or `{ "id": "<id>", "error": "…" }` when the write failed. `id` is the one `host::save_as` returned. Since 1.25.0. |
| `banner.action` | none | `{ "action": "<id>", "data": … }`. The user clicked an action of the extension's banner, once its `url` opened. See [Banners](#banners). Since 1.27.0. |
| `banner.closed` | none | `{ "data": … }`. The user closed the extension's banner, or turned its banners off. See [Banners](#banners). Since 1.27.0. |
| `agent.status` | none | The `AgentActivity` of an agent that changed, as `host::all_agents` gives it, with `unread` since 1.8.0. Needs `agents: ["activity"]`. Since 1.7.0. |
| `agent.started` | none | The `AgentActivity` of an agent that started; `by` is the agent that started it, none when the user did. Needs `agents: ["activity"]`. Since 1.7.0. |
| `agent.archived` | none | The `AgentActivity` of an agent that was archived. Needs `agents: ["activity"]`. Since 1.7.0. |
| `agent.message` | none | `{ "from": "<id>", "to": "<id>", "count": 1 }`. An agent sent messages to another; `count` is how many since the last event. Needs `agents: ["activity"]`. Since 1.7.0. |
| `project.added`, `project.changed`, `project.archived` | none | The `Project`, as `host::projects` gives it. Needs `projects: ["read"]`. Since 1.7.0. |
| `groups.changed` | none | `{ "groups": [ … ] }`, every `Group` as `host::groups` gives it. Needs `projects: ["read"]`. Since 1.7.0. |
| `usage` | none | The `ClaudeUsage`, as `host::usage` gives it. Needs `usage: ["read"]`. Since 1.7.0. |

The events of `agents: ["activity"]`, `projects: ["read"]` and `usage: ["read"]` come at most once a second, with the latest state of each agent or project only. Their `data` is JSON with the field names in snake case: `week_agents`, `five_hour`, `seven_day`, `resets_at`. In them, an agent's `project`, a project's `id` and `group`, and a group's `id` and `parent` are opaque ids, whatever the permissions.

### Host functions

| Function | What it does |
| --- | --- |
| `host::log(message)` | Writes a line to Squadron's log. |
| `host::notify(title, body)` | Shows a system notification. Since Squadron 0.72.0, whatever the API version, its title starts with the extension's name, `Jira · …`, unless it already does, and on Linux the notification shows the extension's `logo`. The switch "Extensions can notify you" still decides. |
| `host::notify_page(title, body, page, data) -> Result<(), String>` | Like `host::notify`, and a click on the notification opens `page`, the id of one of the extension's `header.pages` items, as its menu would, in its own window when the user moved it there, then sends the event `notification.clicked` with `{ "page", "data" }`. `data` is JSON, 4 KB at most, or `None`. An unknown `page` gives a notification whose click opens the extension's settings, with a warning in the console. Since 1.22.0, so declare `"squadron": ">=0.72.0"`. |
| `host::insert_prompt(agent, text)` | Adds text to the message the user is writing to an agent. |
| `host::set_badge(item, badge)` | Shows a short badge on one of the extension's items, or removes it with `None`. |
| `host::set_project_badge(item, project, badge)` | Like `host::set_badge`, for the agents of one project only: on the `agent.tools` button and in the `agent.menu` of its agents, and on the `agent.tools` button of its project view. `project` is the project's folder, as an `Agent`'s `project` gives it with `exec` or `agents: ["read"]`, not the id of `host::projects`. There it replaces the badge of `host::set_badge`, which stays everywhere else and comes back once `None` removes this one. Since 1.22.0, so declare `"squadron": ">=0.72.0"`. |
| `host::set_label(item, label)` | Replaces an item's label, or restores the manifest's with `None`. |
| `host::state_get(key)`, `host::state_set(key, value)` | The extension's storage, kept across restarts and updates. 1 MB in total. |
| `host::exec(program, args, dir)` | Runs a program listed in `permissions.exec`, without a shell. `dir` defaults to the home folder. Returns `code`, `stdout` and `stderr`. |
| `host::fetch(request)` | Sends an HTTPS request to a host listed in `permissions.network`. See [Secrets and network](#secrets-and-network). |
| `host::fetch_many(&[Request]) -> Vec<Result<Response, String>>` | Sends several requests up to 8 at a time and answers in their order, so that a forge call such as `lists` reads the pull requests within its 150 s. Each request follows the rules of `host::fetch`: `permissions.network` or an account's `host`, `{{…}}` and `{{base64:…}}` in headers, secrets scrubbed from what comes back, redirects, 30 s and 8 MB. A refused or failed request fails alone, the others still answer. A request still waiting when the call's 150 s run out fails, and one already sent stops by then. The answers together go into the instance's 64 MB: split a batch whose bodies could pass that. Since 1.12.0, so declare `"squadron": ">=0.56.0"`: an extension that imports it does not load in an older Squadron. |
| `host::panel_post(panel, message)` | Sends a JSON message to one of the extension's open panels. |
| `host::panel_open(panel)` | Opens one of the extension's panels, or brings it to the front when it is already open: a panel with `window` in its own window, another beside the agent on screen. Errors on an unknown panel id, and on a panel without `window` while no agent is on screen. Works from the `started` event at launch: Squadron queues it until its window is ready. Since 1.9.0, so declare `"squadron": ">=0.54.0"`. |
| `host::agents()` | The agents open in Squadron, with their status, since when, and whether they are pinned, remote, shown or archivable. Needs `agents: ["read"]`. Since 1.1.0. |
| `host::project_tabs() -> Result<Vec<ProjectTab>, String>` | The projects whose folder exists, in the order of their tabs, pinned ones first, those without an open agent included: `dir` (the folder, as an `Agent`'s `project` gives it and `host::open_new_agent_in` takes it), `name`, `color` (`#rrggbb`, when the user gave one), `pinned` (the project's tab, not an agent) and `agents` (its open agents, archived ones aside). Unlike `host::projects`, it gives the folder, which `agents: ["read"]` already reveals. Needs `agents: ["read"]`. Since 1.24.0, so declare `"squadron": ">=0.74.0"`. |
| `host::project_dirs() -> Result<Vec<(String, String)>, String>` | The folder of each project of `host::projects`, as `(id, folder)`: the opaque `id` of `host::projects` and the folder as an `Agent`'s `project` and `host::project_tabs` give it. For a page shared by all projects that keeps its data by folder and shows which project each item belongs to. A project that `project.added` brings shows up at the next call. Needs `projects: ["read"]`, and `agents: ["read"]` or a program in `exec`, which already reveal folders: `projects: ["read"]` alone still never gives one. The `Project` of `host::projects` keeps its shape. Since 1.29.0, so declare `"squadron": ">=0.81.0"`. |
| `host::set_project_item_hidden(item, project, hidden) -> Result<(), String>` | Hides `item`, one of the extension's `agent.tools` items, for the project whose folder is `project` (as `host::project_tabs` gives it) only, or shows it there again with `hidden` false. The user's choice, kept by Squadron across restarts: in that project the item leaves the `agent.tools` bar and the `agent.menu` of its agents and the bar of its project view, and the item's panel closes if it is open there. Refused for an item that is not one of the extension's `agent.tools`, or a folder that is no project. Settings › Layout still hides an item everywhere, and Customize still shows every item. It is the user's choice: call it only from their gesture, a Hide or Show button of a panel, page or settings. To show an item only where the extension's own data says it applies, without a gesture, use `host::set_item_projects`, the extension's choice. Needs `agents: ["read"]`. Since 1.26.0, so declare `"squadron": ">=0.75.0"`. |
| `host::item_hidden_projects(item) -> Result<Vec<String>, String>` | The folders of the projects where `item` is hidden, by `host::set_project_item_hidden` or by the user, to list them with a Show button. Needs `agents: ["read"]`. Since 1.26.0, so declare `"squadron": ">=0.75.0"`. |
| `host::set_item_projects(item, projects) -> Result<(), String>` | Sets the folders of the projects, as `host::project_tabs` gives them, where `item` shows, replacing the previous list. `item` is one of the extension's `agent.tools` items with `"projects": "opt-in"`; any other is refused. The extension's choice, kept by Squadron across restarts apart from the user's: callable at any time, without a gesture, for example on `started` and whenever the extension's own data changes. A folder that is no project is kept and applies once a project has that folder. In a project left out, the item leaves the `agent.tools` bar, the `agent.menu` of its agents and the bar of its project view, and the item's panel closes if it is open there. See [Showing an item only in some projects](#showing-an-item-only-in-some-projects). Needs `agents: ["read"]`. Since 1.30.0, so declare `"squadron": ">=0.84.0"`. |
| `host::item_projects(item) -> Result<Vec<String>, String>` | The folders `host::set_item_projects` gave for `item`. Needs `agents: ["read"]`. Since 1.30.0, so declare `"squadron": ">=0.84.0"`. |
| `host::archive_agent(agent)` | Archives an agent as the user would; refused while it works, waits, is pinned, remote or shown. Needs `agents: ["archive"]`. Since 1.1.0. |
| `host::set_timer(seconds)` | Sends the event `timer` in `seconds`, 10 at least, replacing the one pending. Since 1.1.0. |
| `host::data_dir()` | A folder of the extension's own, made on the first call and kept across restarts and updates, for the files `host::exec` works on. Since 1.2.0. |
| `host::platform() -> String` | The system Squadron runs on, `<os>-<arch>`: `linux-x64`, `linux-arm64`, `macos-x64`, `macos-arm64`, `windows-x64` or `windows-arm64`, to run the [native program](#native-programs) built for it. Since 1.28.0, so declare `"squadron": ">=0.80.0"`. |
| `host::lang() -> String` | The language of Squadron's interface, `en` or `fr`: the user's choice in Settings, or the system's when they left it to the system. It changes as soon as the user changes it, so read it at each use rather than once on `started`. Since 1.31.0, so declare `"squadron": ">=0.86.0"`. |
| `host::accounts()` | The extension's accounts: their `id` and their `text` and `host` fields, never the secrets. Since 1.3.0. |
| `host::fetch_bytes(request)` | Like `host::fetch`, with the body as bytes, for images and files. Since 1.3.0. |
| `host::upload(request, body)` | Like `host::fetch`, sending `body: &[u8]` as it is, for an image, a PDF or a `multipart/form-data` form: `request.body` must be `None`, or the call fails; `{{…}}` is replaced in the headers, never in `body`. See [Files and images](#files-and-images). Since 1.36.0, so declare `"squadron": ">=0.94.0"`: an older Squadron does not load an extension that calls it. |
| `host::download(request, name)` | Like `host::fetch`, writing the body to `name` in the data folder. `name` is a relative path of plain names, with no `..` and no hidden name. Returns `status`, `headers`, `path` and `size`. Since 1.3.0. |
| `host::save_file(name, bytes) -> Result<String, String>` | Writes `bytes` to `name` in the data folder and returns its path, to pass to `host::open_file`. For bytes the WebAssembly decoded itself, such as a Gmail attachment the API returns in base64url inside JSON. `name` follows the rules of `host::download`, 200 MB at most, and an existing file is replaced. See [Files and images](#files-and-images). Since 1.23.0, so declare `"squadron": ">=0.74.0"`. |
| `host::save_as(name, bytes) -> Result<String, String>` | Opens the system Save dialog in the user's Downloads folder, the last name of `name` suggested, and returns an id at once while the dialog stays open. `name` follows the rules of `host::save_file`, 200 MB at most. Once the user chose, Squadron writes `bytes` there, replacing the file the dialog confirmed, and sends the event `file.saved`. The WebAssembly never picks the path. Works only within 2 s of a `squadron.send` from one of the extension's panels or pages, while it is on screen and has the pointer over it, as `host::show_agent`, and refused while another Save dialog is open. Since 1.25.0, so declare `"squadron": ">=0.75.0"`. |
| `host::open_file(path)` | Opens a document or an image of the data folder in the user's app for it. Programs and files outside the data folder are refused. Since 1.3.0. |
| `host::reveal_file(path) -> Result<(), String>` | Shows a file of the data folder, as `host::save_file` or `host::download` gives its path, in the system file manager. Same rules as `host::open_file`. Since 1.25.0, so declare `"squadron": ">=0.75.0"`. |
| `host::exec_input(program, args, dir, input)` | Like `host::exec`, writing `input` to the program's standard input. Since 1.3.0. Since 1.16.0, a program declared with `"secrets": true` gets `{{…}}` resolved in `input`, and only there. See [Secrets for a program](#secrets-for-a-program). |
| `host::options()` | The values of the options of `contributes.settings`, as a JSON object by id, defaults included. Since 1.4.0. |
| `host::settings_post(message)` | Sends a JSON message to the extension's settings page while it is open. Since 1.4.0. |
| `host::open_new_agent(agent, draft)` | Opens the New agent window in the project of `agent`, filled from `draft`, and returns the id of the draft. See [Opening New agent](#opening-new-agent). Since 1.5.0. |
| `host::open_new_agent_in(project, draft) -> Result<String, String>` | Like `host::open_new_agent`, in the project whose folder is `project`, as for `host::set_project_badge`, even when none of its agents is open. Since it moves the view, it works only within the gesture of `host::show_agent`, and shares its limit of one call a second. An unknown folder is refused. See [Opening New agent](#opening-new-agent). Since 1.22.0, so declare `"squadron": ">=0.72.0"`. |
| `host::start_agent_in(project, draft) -> Result<String, String>` | Starts an agent at once in the project whose folder is `project`, from `draft` as `host::open_new_agent` takes it, and returns the agent's id. No window opens and the view does not move. Same gesture as `host::open_new_agent_in`, with which it shares its limit of one call a second. See [Starting an agent from a panel](#starting-an-agent-from-a-panel-api-138). Since 1.38.0, so declare `"squadron": ">=0.96.0"`: an older Squadron does not load an extension that calls it. |
| `host::update_new_agent(id, draft)` | Fills the open draft `id`, leaving the name, first message and Done when the user edited. Since 1.5.0. |
| `host::projects()` | The projects of Squadron, archived ones included, without their folder: `id`, `name`, `color` (`#rrggbb`, when the user gave one), `group`, `archived`, `active` (when one of its agents last changed, 0 without agents), `week_agents` (distinct agents that changed over the last 7 days) and `agents` (all its agents, archived ones included). Needs `projects: ["read"]`. Since 1.7.0. |
| `host::groups()` | The groups of projects: `id`, `name` and `parent`, the group it is nested in. Needs `projects: ["read"]`. Since 1.7.0. |
| `host::all_agents()` | Every agent, archived ones included, and what it is doing: `id`, `project`, `name` (empty until Squadron names it; text anyone can set, so show it as text), `status`, `waiting` (`permission` or `question`), `tool` (the name of the tool it runs, never its input), `error` (`crash` or `api` while `error`, `mcp` when one of its MCP servers failed to connect), `by` (the agent that started it, none when the user did), `archived` and `since`. Never its folder, conversation, prompts, tool inputs or outputs, or costs. Needs `agents: ["activity"]`. Since 1.7.0. |
| `host::unread_agents()` | The ids of the live agents the user has not read since their last turn, as the dot of the agent list shows them. Needs `agents: ["activity"]`. Since 1.8.0. |
| `host::usage()` | Claude's 5-hour and weekly limits, each a `utilization` from 0 to 1 and `resets_at`, none until Squadron has read them, and the state of its API: `ok`, `overloaded` (with the `retries` Claude Code made so far), `outage`, `offline` or `signed_out`, and `since`, when `api` last changed. Fails while Squadron does not know them yet. Needs `usage: ["read"]`. Since 1.7.0. |
| `host::show_agent(agent)` | Brings an agent to the front in Squadron; an archived one opens read only in the archive of its project. Works only within 2 s of a `squadron.send` from one of the extension's panels, while that panel is on screen, holds the focus and has the pointer over it; since 1.22.0, also from its page of `header.pages`, which needs `"squadron": ">=0.72.0"`. From a panel window, it brings Squadron's window to the front. Once a second at most, otherwise it fails with "show-agent waits a second between two calls.". It never acts on the agent. Needs `agents: ["show"]`. Since 1.7.0. |
| `host::page_open(page) -> Result<(), String>` | Opens `page`, the id of one of the extension's `header.pages` items, as the Extensions menu does: in its own window when the user moved it there, otherwise in the main window. Same gesture as `host::show_agent`: right after a click in one of the extension's panels, pages or panel windows, while the pointer is still over it, and once a second at most, a limit shared with `host::show_agent`, `host::open_new_agent_in` and `host::start_agent_in`. Fails when `page` is not one of its `header.pages` items. No permission to declare. See [Opening a page from a panel](#opening-a-page-from-a-panel). Since 1.29.0, so declare `"squadron": ">=0.81.0"`. |
| `host::set_agent_chips(&agent_id, json)` | Puts the extension's chips on the row of an agent in the agent list, in place of those it put before; `[]` removes them. `json` is a list of 8 at most, each `{ "key", "title" }` with optional `url` (`https://` only, opened on click in the browser, or since 1.33.0 on the extension's page with `"tickets": true`, see [Opening a page from a ticket chip](#opening-a-page-from-a-ticket-chip), or since 1.34.0 in its preview dialog, see [Previewing a ticket chip in a dialog](#previewing-a-ticket-chip-in-a-dialog)), `tone` (`ok`, `err` or `info`, a coloured dot before the key) and `logo` (`false` leaves the extension's logo out, decided chip by chip). The key is trimmed and cut at 40 characters, the title at 200. No permission needed; an extension only touches its own chips, and they stay with the agent across restarts. A call with bad JSON, more than 8 chips, a chip without `key` or `title`, or an unknown agent is dropped, with a warning in the main window's console. The row shows one chip at a time, then `+N` listing them all; the chips of every extension take turns, the draft `link` first, and a chip with `tone` `err` stops the turn on itself. The user sets the transition, the interval and whether every row turns in Settings › Preferences › Agent list. Since 1.15.0. |
| `host::fetch_capture(request, account, fields)` | Like `host::fetch`, and on a 2xx answer whose body is a JSON object, saves the string at each top-level key of `fields` in the system keyring as a `captured` field of `account`, and gives the WebAssembly `[secret]` in its place. `fields` pairs a JSON key with a field id: `[("refresh_token", "refresh-token")]`. See [Tokens from a service](#tokens-from-a-service). Since 1.16.0. |
| `host::open_account(account, values)` | Opens Settings on the extension's page with its account form unfolded: `None` to add an account, `Some(id)` to edit one. `values` is a JSON object of `text` and `host` fields to prefill, `{}` for none. Returns the form's id at once; the event `account.form` tells how it ended. See [Opening the account form](#opening-the-account-form). Since 1.16.0. |
| `host::forget(account, field)` | Removes a `captured` field from `account` and from the system keyring, for example once the service revoked a refresh token, so the user signs in again. A field of another kind fails. See [Tokens from a service](#tokens-from-a-service). Since 1.17.0. |
| `host::authorize(account, url, field)` | Runs an OAuth sign-in in the user's browser. Squadron listens on a free port of `127.0.0.1`, replaces `{{redirect}}` in `url` by that address and `{{state}}` by a value it checks on the way back, both URL-encoded, opens `url` and returns the redirect address at once. `url` is `https://`, to the account's `host` or a host of `permissions.network`. The code the service sends back goes into the `captured` field `field` of `account`, never to the WebAssembly; the event `account.authorized` tells how it ended. See [Tokens from a service](#tokens-from-a-service). Since 1.18.0. |
| `host::account_secrets(account)` | The ids of the `secret` and `captured` fields that are set on `account`, never their values, to know a captured token is there before using it. Inside `check_account`, it answers for the account being tested, saved or not. Since 1.17.0. |
| `host::tool_file(path) -> Result<(), String>` | While `call_tool` runs, adds a file of the data folder to the tool's result, after its text, so the agent sees it without a `Read` outside its project, which asks for permission per file. `path` is what `host::download` or `host::data_dir` gives, `~/…` included, and stays inside the data folder. PNG, JPEG, GIF and WebP go as images, 5 MB at most each; a PDF goes as an embedded resource. See [Files and images](#files-and-images). Since 1.19.0, so declare `"squadron": ">=0.66.0"`. |
| `host::open_in_editor(agent, path, line) -> Result<(), String>` | Opens a file in Squadron's editor of the project of `agent`, at `line` when given, counted from 1. `path` is relative to the agent's folder, its worktree when it has one, made of plain names: no `..`, no absolute path. Only for the agent on screen, like `host::insert_prompt`; otherwise nothing opens and a warning goes to the console. Since 1.20.0, so declare `"squadron": ">=0.70.0"`. |
| `host::set_vignette(item, html, width) -> Result<(), String>` | Draws `html` in place of the badge of one of the extension's `agent.tools` buttons, 18 px high and `width` px wide, 1 to 120; an empty `html` removes it. See [What waits and vignettes](#what-waits-and-vignettes). Since 1.20.0, so declare `"squadron": ">=0.70.0"`. |
| `host::set_waiting(item, count, detail, project) -> Result<(), String>` | Says that `count` things wait for the user behind one of the extension's items, 0 clearing it: a row in the Overview and the count on the Overview tab, and on a project's tab with `project`. `detail` is one line of 60 characters at most. See [What waits and vignettes](#what-waits-and-vignettes). Since 1.20.0, so declare `"squadron": ">=0.70.0"`. |
| `host::set_banner(banner) -> Result<(), String>` | Shows the extension's banner at the top of Squadron's main window, under the header, whatever the view, or removes it with `None`. `banner` is JSON. Fails with `banners are off` when the user turned the extension's banners off. See [Banners](#banners). Since 1.27.0, so declare `"squadron": ">=0.77.0"`. |
| `host::usage_stats() -> Result<String, String>` | Claude Code's statistics over the last 92 days, as on Squadron's Usage page, in JSON: `hours`, a list of `[hour, totals]` with the hour in seconds since 1970 and its tokens by kind (`input`, `cache_write`, `cache_read`, `output`, `advisor`), `turns`, and its tokens by `sources`, `projects` (folders), `models`, `contexts` (5 context sizes) and `calls`; `sessions`, each with `id`, `project` (folder), `title`, `tokens`, `turns`, `peak`, `start` and `end`; `bigs`, the large outputs Claude read again, with `label`, `source`, `tokens`, `rereads`, `project` and `at`; `plugins`, the installed plugins with `id`, `name`, `enabled` and `hooks`, their number of hooks, none when disabled; `compact_window`, the auto-compact threshold set in Squadron, 0 by default. The first call can take up to a minute while Squadron reads the transcripts. Read only: disabling a plugin or setting the auto-compact stays in Squadron. Needs `usage: ["stats"]`. Since 1.21.0, so declare `"squadron": ">=0.72.0"`. |

`host::projects`, `host::groups` and `host::all_agents` give a project's `id`, a group's `id` and `parent`, and an agent's `project` as opaque ids: the same across restarts, different for each extension, never the folder. An `Agent` that an event, an action or a tool receives with `exec` or `agents: ["read"]` carries the folder as `project` instead. With those, `host::project_dirs` maps each project `id` to its folder. Agent ids are the same everywhere.

The WebAssembly has no access to files, the network or environment variables other than through these functions.

### What waits and vignettes

`host::set_waiting` tells the user that something waits for them behind an item: mails to sort, reviews asked, a failed pipeline. `host::set_vignette` draws a small picture on a toolbar button: a gauge, a sparkline, a coloured state. Since API 1.20.0, Squadron 0.70.0, so declare `"squadron": ">=0.70.0"`.

```rust
fn on_event(name: String, _agent: Option<Agent>, _data: String) {
    if name == "timer" {
        let pending = count_reviews();
        let detail = format!("{pending} reviews asked");
        let _ = host::set_waiting("reviews", pending, Some(&detail), None);
        let _ = host::set_vignette(
            "reviews",
            &format!(r#"<div style="height:18px;width:{}px;background:var(--accent)"></div>"#, pending.min(12) * 10),
            120,
        );
        host::set_timer(300);
    }
}
```

- `set_waiting`: the count adds to the badge of the Overview tab, and the item gets a row at the top of the Overview with its label, `detail` and an Open button that runs the item. One call per item, the last one wins; `count` 0 removes it.
- `detail` is one line of 60 characters at most, or `set_waiting` returns an error.
- `project` is a project's folder, as the `project` of an `Agent` gives it with `exec` or `agents: ["read"]`, not the opaque id of `host::projects`. The count then also adds to that project's tab, which rings like a project with a waiting agent, and Open runs the item in that project. A folder Squadron does not know only reaches the Overview.
- `set_vignette`: on an `agent.tools` button, in place of its badge, which it wins over. HTML and CSS only, 16 KB at most, `width` from 1 to 120, or it returns an error. No script runs, nothing is fetched and clicks go to the button: images and fonts go as `data:` URLs. The page gets the variables of extension pages (see [Theme](#theme)), but not Squadron's fonts: `var(--sans)` falls back to the system's.

### Banners

`host::set_banner` shows a banner at the top of Squadron's main window, under the header, whatever the view: an agent, the Overview, a page of `header.pages`. It is for what needs the user now, such as a meeting about to start or a failed deploy, where a notification goes unseen and `set_waiting` waits for them to look. Since API 1.27.0, Squadron 0.77.0, so declare `"squadron": ">=0.77.0"`.

```rust
use serde_json::json;

fn on_event(name: String, _agent: Option<Agent>, data: String) {
    match name.as_str() {
        "started" | "timer" => remind(),
        "banner.closed" => {
            let data: serde_json::Value = serde_json::from_str(&data).unwrap_or_default();
            if let Some(id) = data["data"]["event"].as_str() {
                host::state_set(&format!("ignored:{id}"), Some("1"));
            }
        }
        _ => {}
    }
}

fn remind() {
    let Some(meeting) = next_meeting() else {
        host::set_timer(300);
        return;
    };
    let to_start = meeting.start.saturating_sub(now());
    if to_start <= 300 && host::state_get(&format!("ignored:{}", meeting.id)).is_none() {
        let banner = json!({
            "text": "Sprint review",
            "detail": "Google Meet · 6 guests",
            "tone": if to_start == 0 { "urgent" } else { "info" },
            "at": meeting.start,
            "expires": meeting.end,
            "actions": [{ "id": "join", "label": { "en": "Join", "fr": "Rejoindre" }, "url": meeting.meet }],
            "close": { "en": "Ignore", "fr": "Ignorer" },
            "data": { "event": meeting.id },
        });
        if let Err(error) = host::set_banner(Some(&banner.to_string())) {
            let notified = format!("notified:{}", meeting.id);
            if error == "banners are off" && host::state_get(&notified).is_none() {
                host::notify("Sprint review", "Starts in 5 minutes.");
                host::state_set(&notified, Some("1"));
            }
        }
    }
    let wait = match to_start {
        301.. => to_start - 300,
        1..=300 => to_start,
        _ => 300,
    };
    host::set_timer(wait.max(10) as u32);
}
```

Five minutes before, the banner says "Sprint review · in 5 min" with a Join button; at the start time the same call with `tone` `urgent` replaces it. Squadron counts the minutes down itself and removes the banner at `expires`, so the extension wakes up only twice. Ignore sends `banner.closed`, and the extension stops showing that meeting.

| Function | What it does |
| --- | --- |
| `host::set_banner(banner: Option<&str>) -> Result<(), String>` | One banner per extension: the last call wins and replaces the one shown, `None` removes it. Fails with `banners are off` when the user turned the extension's banners off: tell them with `host::notify` instead. Bad JSON, an unknown `icon` or a field over its limit fails and changes nothing. |

| Field | Rule |
| --- | --- |
| `text` | Required, a string or `{ "en": …, "fr": … }`, 80 characters at most. |
| `detail` | Optional, a second line, same form, 120 characters at most. |
| `tone` | `info` (default) or `urgent`. An urgent banner is drawn in the colors of what waits for the user, shown first, and the strip never rolls away from it. |
| `at`, `expires` | Optional, seconds since 1970. Squadron shows the time to `at` ("in 5 min", "now", "3 min ago") and keeps it up to date without waking the extension, and removes the banner once `expires` passes, even if the extension stopped. |
| `icon` | Optional, one of the icons of items (see [contributes.items](#contributesitems)), the extension's `logo` by default. |
| `actions` | 0 to 3 `{ "id", "label", "url", "keep" }`: `label` 24 characters at most, a string or `{ "en", "fr" }`, `url` `https://` only, opened in the browser. The first is the main button. A click removes the banner, unless `keep` is `true`. |
| `close` | Optional label of the close button, in place of ×. |
| `data` | Optional JSON, 4 KB at most, given back with the events. |

| Event | `data` |
| --- | --- |
| `banner.action` | `{ "action": "<id>", "data": … }`, after its `url` opened. |
| `banner.closed` | `{ "data": … }`, when the user closed the banner or turned the extension's banners off. |

Neither comes when the extension removes its banner, nor when `expires` passes.

- No permission to declare. The user turns an extension's banners off in Settings › Extensions › its name › Options, or from the banner's ⋯ menu.
- The user picks how banners show, a strip under the header or cards on the right, for every extension; the extension does not.
- With several banners, urgent ones come first, then the most recent; the strip rolls to the next every 6 s.
- Text only, no HTML: for a picture, use `host::set_vignette`.

## Sharing an artifact

An item of `artifact.actions` with the action `artifact.share` is a destination of the Share menu:

```json
{
  "slot": "artifact.actions",
  "id": "team",
  "label": { "en": "Share with the team" },
  "hint": { "en": "Google web app for your Workspace domain" },
  "action": {
    "artifact.share": {
      "confirm": { "en": "“{artifact.title}” becomes a web app for your team." },
      "lines": ["Google Apps Script · clasp"],
      "shared": { "en": "Shared with the team" },
      "share": "Use the hello:share skill to share the artifact {artifact.id} in {artifact.dir}, working in {extension.data}/sites/{agent.id}-{artifact.id}. Then call publish_artifact with id {artifact.id}, destination {destination} and its link.",
      "update": { "tool": "update" },
      "unshare": { "tool": "unshare" },
      "delete": { "en": "Also delete the project" },
      "deleteHint": { "en": "What the team entered is deleted with it." }
    }
  }
}
```

| Field | Rule |
| --- | --- |
| `confirm` | Required text, shown before sharing. |
| `lines` | Optional one-line strings shown in the confirmation, like what the share needs. |
| `shared` | Optional text, the title once shared. The label otherwise. |
| `share` | Required step. |
| `update` | Optional step, offered once the artifact changed since it was shared. |
| `unshare` | Optional step behind Stop sharing. |
| `delete`, `deleteHint` | Optional texts of a checkbox in the Stop sharing confirmation. |

A step is either:

- **a prompt**. Squadron starts an agent of its own in the project of the artifact's agent, with the project's default settings, and sends it the prompt; it sends the next prompts of the same artifact and destination to that agent while it is not archived. The agent ends with `publish_artifact` and `id`, `destination` and `link` (any `https://` address), or an empty `link` to clear it;
- **`{ "tool": "<name>" }`**. Squadron calls `call_tool(name, input, agent)` in the WebAssembly, with `agent` the artifact's agent and `input` the JSON `{ "verb", "destination", "artifact": { "id", "title", "dir", "entry" }, "link", "delete", "data" }`. The tool returns the link for `share` and `update`; its error shows to the user. The tool needs no entry in `contributes.tools`, so agents never see it.

Prompts and `confirm` take `{artifact.id}`, `{artifact.title}`, `{artifact.dir}` (the artifact's folder), `{artifact.entry}` (its page), `{agent}` (the agent's name), `{agent.id}`, `{destination}` (the item's key), `{extension.data}` (the extension's data folder), `{link}` and `{delete}` (`true` when the box is ticked).

Squadron keeps one link per destination and artifact, with the time of the share. The menu then gives Open, Copy link, Update when the artifact changed and `update` exists, and Stop sharing when `unshare` exists. A band shows under the panel's header while a step runs. When the extension still waits for the user's approval, the first click asks for it.

## Panels

A panel is an HTML page of the extension, shown beside the conversation like the terminal or the diff, or with `"tickets": true` in the [preview dialog](#previewing-a-ticket-chip-in-a-dialog) of its ticket chips. The user chooses where it goes (beside, below, full screen) and Squadron remembers it.

With `"window"`, the panel opens in its own window: floating, maximized or full screen. `panel.open` opens it, or brings it to the front, from any agent. Without a click, the WebAssembly opens it with `host::panel_open`. The page, its bridge and its theme stay the same. The window does not reload when the user shows another agent, `panel.message` carries the agent shown in the main window, `panel.closed` comes when the user closes the window, and a minimized window sets `document.hidden`.

The page runs in an isolated frame:

- it can use its own HTML, CSS, JavaScript, images and fonts from the extension folder;
- it cannot reach the network, Squadron's window, Tauri, pop-ups (`alert`, `confirm`) or `localStorage`;
- a left click on an `<a href="https://…">`, with or without `target`, opens the link in the user's browser. This works in a panel, a page of `header.pages`, a panel in its own window and the settings page: the script Squadron adds, `kit.js`, catches the click and posts `{ squadron: 'open', url }` to Squadron, which opens it only when the URL is `https://`, the frame holds the focus, and once a second at most. Other links (`http://`, `#…`, `javascript:`) do nothing. Since Squadron 0.73.0, with no API change: declare `"squadron": ">=0.73.0"`, since an older Squadron does nothing on the click;
- keep its state in the WebAssembly with `host::state_set`.

Squadron adds a small script at the top of every page, which gives `window.squadron`:

```js
squadron.on((message) => { /* a value sent by host::panel_post */ })
squadron.send({ type: 'ready' }) // the WebAssembly receives panel.message
```

A message sent before the page has loaded is lost. Let the page speak first: send `ready` when it loads, and answer it from `on_event`.

```rust
fn on_event(name: String, _agent: Option<Agent>, data: String) {
    if name == "panel.message" && data.contains(r#""type":"ready""#) {
        host::panel_post("main", r#"{"count":3}"#);
    }
}
```

### Pasting an image

On Linux, WebKitGTK fires `paste` in the page on Ctrl+V, but `event.clipboardData` is empty, with no types and no items, when the clipboard holds only an image, such as a screenshot. `squadron.clipboard()` returns a promise of that image, `{ mime: 'image/png', data }` with `data` the PNG in base64, or `null`. It works in a panel, a page of `header.pages`, a panel in its own window and the settings page.

The clipboard is never readable at will: Squadron answers only within 2 s of a Ctrl+V the user pressed in Squadron, once per keypress, and only while the page's frame holds the focus. Any other call gets `null`. Paste in the context menu and Shift+Insert do not count. On other systems it always answers `null`: read `event.clipboardData` first, and call `squadron.clipboard()` only when it holds no file and no text. WebKitGTK still inserts the image itself in a `contenteditable`, so call `event.preventDefault()` before inserting it yourself:

```js
addEventListener('paste', async (event) => {
  const data = event.clipboardData
  if (typeof squadron.clipboard !== 'function') return
  if ([...data.items].some((i) => i.kind === 'file') || data.getData('text/plain')) return
  event.preventDefault()
  const image = await squadron.clipboard()
  if (image) insert(`data:${image.mime};base64,${image.data}`)
})
```

Since Squadron 0.94.0, with no API change: declare `"squadron": ">=0.94.0"`. An older Squadron has no `squadron.clipboard`: check `typeof squadron.clipboard === 'function'` before `event.preventDefault()`, so the default paste still works there.

### Opening a page from a panel

`host::page_open` opens one of the extension's `header.pages` items from a click in its panel, for example a "New connection" button in a project's panel that opens the page where the connections of every project are kept. Since API 1.29.0, Squadron 0.81.0, so declare `"squadron": ">=0.81.0"`.

The call carries no data. The WebAssembly keeps what the page should show, the page sends `ready` once loaded, and the WebAssembly answers with `host::panel_post`. A page already on screen does not reload, so post to it right after the call too.

Here the item `connections` of `header.pages` opens the panel `connections`: `host::page_open` takes the item's id, `host::panel_post` and `panel.message` the panel's.

```rust
fn on_event(name: String, _agent: Option<Agent>, data: String) {
    if name != "panel.message" {
        return;
    }
    let data: serde_json::Value = serde_json::from_str(&data).unwrap_or_default();
    match data["message"]["type"].as_str() {
        Some("new-connection") => {
            host::state_set("draft", Some(&data["message"]["project"].to_string()));
            if host::page_open("connections").is_ok() {
                post_draft();
            }
        }
        Some("ready") if data["panel"] == "connections" => post_draft(),
        _ => {}
    }
}

fn post_draft() {
    if let Some(project) = host::state_get("draft") {
        host::panel_post("connections", &format!(r#"{{"draft":{project}}}"#));
    }
}
```

### Opening a page from a ticket chip

A click on one of the extension's ticket chips can open one of its `header.pages` items instead of the browser, for example a mail chip that opens the message in the extension's mail page. Since API 1.33.0, Squadron 0.91.0, so declare `"squadron": ">=0.91.0"`.

```json
{ "slot": "header.pages", "id": "mail", "label": { "en": "Gmail" }, "action": { "panel.open": "mail" }, "tickets": true }
```

- `"tickets": true` goes on one `header.pages` item of an extension with `wasm`. A second item with it, another value, another slot or no `wasm` puts the extension in error.
- The extension's chips are the `<ticket>` blocks whose `source` is its id, in the conversation and the message box, the chips it puts on agent rows with `host::set_agent_chips`, and the `link` of its `host::open_new_agent` drafts. Only chips with a `url` are clickable.
- A click opens the page as the Extensions menu does, in its own window when the user moved it there, then sends `ticket.clicked` with `{ "page", "key", "url" }`, `page` being the item's id. Since API 1.34.0, when the extension also has a panel with `"tickets": true`, the click opens [its preview dialog](#previewing-a-ticket-chip-in-a-dialog) instead, and the dialog's "Open in …" button opens the page and sends `ticket.clicked` the same way.
- An extension only handles its own chips: it cannot take the chips of another `source`. Without such a page nor a preview panel, or in a Squadron older than 0.91.0, which ignores the key, the click opens `url` in the browser.
- The click is the user's, in Squadron: no gesture and no limit of one a second, unlike `host::page_open`. The page may still be loading when the event comes: keep what to show and post it once the page sends `ready`, as for `notification.clicked` and in [Opening a page from a panel](#opening-a-page-from-a-panel).
- `key` and `url` are untrusted text: a `<ticket>` block can be pasted by the user or written by an agent with any `source`. Check them before use, and read the extension's own ids from `url`: the `key` of an agent chip is trimmed and cut at 40 characters.

### Previewing a ticket chip in a dialog

A click on one of the extension's ticket chips can open one of its panels in a dialog in the middle of the window, for example a mail chip that shows the thread without leaving the conversation. Since API 1.34.0, Squadron 0.91.0, so declare `"squadron": ">=0.91.0"`. An older Squadron ignores the key: the click opens the extension's page with `"tickets": true`, or `url` in the browser.

```json
"panels": [{ "id": "thread", "title": { "en": "Thread" }, "page": "panel/thread.html", "tickets": true }]
```

- `"tickets": true` goes on one `contributes.panels` item of an extension with `wasm`. A second panel with it, another value or no `wasm` puts the extension in error.
- The chips are the same as in [Opening a page from a ticket chip](#opening-a-page-from-a-ticket-chip), and the dialog comes before the page: a click opens a 640px dialog. Squadron draws its header (the extension's logo, the chip's key and title, ×) and its footer ("Shown by the … extension" and, only when the extension also has a `header.pages` item with `"tickets": true`, an "Open in …" button that opens that page and sends `ticket.clicked`). The panel's page sits between them, 560px high (less in a small window), and scrolls inside.
- Once the page is loaded, the WebAssembly gets `ticket.preview` with `{ "panel", "key", "url" }`, with no agent. It reads what to show from `url` and sends it with `host::panel_post`; the page shows a skeleton until then. No need to wait for a `ready` from the page, unlike `ticket.clicked`.
- Escape, × or a click outside the dialog closes it, Escape also from inside the page unless the page calls `preventDefault` on that `keydown`, and the WebAssembly gets `panel.closed`. One dialog at a time: a click on another chip replaces it.
- The page is a panel like the others (`squadron.send`, `host::panel_post`, theme, language): give the preview its own panel rather than the one of the side panel, since both would get the same `host::panel_post`.
- `key` and `url` are untrusted text, as for `ticket.clicked`: check them before use.

### Showing an item only in some projects

An `agent.tools` item with `"projects": "opt-in"` shows only in the projects the extension names with `host::set_item_projects`, for example a panel that only makes sense in the projects that have a connection. Until the extension names any, the item shows nowhere, and a project added later stays without it until its folder is named. Since API 1.30.0, Squadron 0.84.0, so declare `"squadron": ">=0.84.0"`.

The list is the extension's choice and the user's choices still apply on top: the item shows in a project of the list unless the user hid it there (`host::set_project_item_hidden`) or everywhere (Settings › Layout). Customize still shows every item.

```json
{ "slot": "agent.tools", "id": "connection", "label": { "en": "Connection" }, "icon": "grid", "projects": "opt-in", "action": { "panel.open": "connection" } }
```

```rust
fn on_event(name: String, _agent: Option<Agent>, _data: String) {
    if name == "started" {
        let folders: Vec<String> = host::state_get("connected")
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        let _ = host::set_item_projects("connection", &folders);
    }
}
```

### Theme

Squadron sets these CSS variables in the page, at load and each time its theme changes: `--bg-main`, `--surface-1`, `--surface-2`, `--surface-3`, `--border`, `--border-focus`, `--text`, `--text-strong`, `--text-muted`, `--text-dim`, `--ink`, `--accent`, `--accent-link`, `--ok-text`, `--err-text`, `--sans`, `--mono`. This list is part of the API and will not shrink.

For a page that looks like Squadron with no effort, add its stylesheet. It styles the background, text, links, headings, `button`, `button.primary`, inputs and `.muted`:

```html
<link rel="stylesheet" href="/_squadron/kit.css" />
```

## Opening New agent

From a button, a panel or a tool, the extension can open Squadron's New agent window in the project of an agent, already filled, then fill it more while it works, for example while Haiku writes the first message from a ticket. Since 1.5.0, so declare `"squadron": ">=0.47.0"`.

```rust
let draft = host::open_new_agent(&agent.id, r#"{
  "name": "RING-128 Card payment: 3-D Secure on iOS",
  "link": { "key": "RING-128", "title": "Card payment: 3-D Secure on iOS", "url": "https://acme.atlassian.net/browse/RING-128" },
  "context": "<ticket source=\"jira\" key=\"RING-128\">…</ticket>",
  "choices": { "label": { "en": "Context given to Haiku and to the agent" }, "items": [{ "id": "comments", "label": "Comments", "on": true }] },
  "status": { "state": "running", "text": { "en": "Haiku is preparing the instructions…" } }
}"#);
let (text, goal) = brief(&context)?;
host::update_new_agent(&draft, &json!({ "text": text, "goal": goal, "status": { "state": "done" } }).to_string());
```

Every key of a draft is optional:

| Key | What Squadron does with it |
| --- | --- |
| `name` | The name of the agent. |
| `text` | The first message. |
| `goal` | Done when. |
| `context` | Added after the first message when the agent starts, never shown in the window. A `<ticket>` block there shows as a chip in the conversation; a click opens its `url` in the browser, or the preview dialog or the page with `"tickets": true` of the extension whose id is its `source`. |
| `link` | `{ "key", "title", "url" }`, at the top of the window with the extension's logo. The key opens `url` (`https://` only) in the browser, or since 1.33.0 the extension's page with `"tickets": true` (see [Opening a page from a ticket chip](#opening-a-page-from-a-ticket-chip)), or since 1.34.0 its preview dialog (see [Previewing a ticket chip in a dialog](#previewing-a-ticket-chip-in-a-dialog)), ✕ unlinks. The agent the draft starts keeps the link, unless the user unlinked: its row in the agent list shows the logo and the key, the title on hover, and a click opens `url` the same way. An agent restored from the archive keeps it, a fork does not. Since Squadron 0.55.0. Since 1.15.0 it also takes `tone` and `logo` as `host::set_agent_chips` does, and becomes the agent's first chip. |
| `choices` | `{ "label", "items": [{ "id", "label", "on" }] }`, checkboxes folded under the link. |
| `status` | `{ "state": "running" \| "done" \| "error", "text" }`, a band above the first message, with Regenerate once it is not running. |

Labels and texts are strings or `{ "en": "…", "fr": "…" }`. `null` removes the link, the checkboxes or the band.

- One draft at a time: opening another closes the first.
- `host::update_new_agent` never replaces a name, first message or Done when the user edited; `context`, `link`, `choices` and `status` are always replaced. It does nothing once the window is closed or the user unlinked, so it never changes the link of an agent that already started.
- Regenerate empties the first message, puts the band back to running and sends `new-agent.regenerate` with the ids that are checked: answer it with `host::update_new_agent`.
- `new-agent.started` comes with the agent that started, to show it on the ticket; `new-agent.closed` when the user cancels or unlinks.
- The rest of the window is Squadron's as usual: model, effort, advisor, permission mode, agent type, files.

From a page of `header.pages`, with no agent on screen, `host::open_new_agent_in(project, draft)` opens the window in a project, from its folder, with or without an open agent. It works only within the gesture of `host::show_agent`, a message from the page less than 2 s ago while it holds the focus and the pointer, once a second at most between the two. Its draft sends the same events. Since 1.22.0, so declare `"squadron": ">=0.72.0"`. `host::start_agent_in` (since 1.38.0) starts the agent without the window, after a click in the extension's panel.

The Hello example opens one from **New agent from Hello** in the agent menu.

### Starting an agent from a panel (API 1.38)

An extension that calls it needs Squadron 0.96 and declares `"squadron": ">=0.96.0"`; an older Squadron does not load it.

- **`host::start_agent_in(project, draft) -> Result<String, String>`**: starts an agent at once in the project `project`, a folder as for `host::open_new_agent_in`, and returns its id, for example a "Give to an agent" button that links the ticket to the agent and sets its chips right away. `draft` is the JSON of `host::open_new_agent`, of which only `name`, `text` (required), `goal`, `context` (added after `text`) and `link` (the agent's first chip) are read. No window opens and the view does not move, so the panel that called it stays open and keeps its state; no `new-agent.*` event comes. From a panel beside an agent, `project` must be that agent's project; from a page or a panel window, any project. Same guard as `host::open_new_agent_in` (the gesture of `host::show_agent`), with which it shares its limit of one call a second. No permission to declare. An error for an unknown folder, a draft without `text`, or a call without the gesture.

## Forge providers

An extension with `contributes.forge` answers Squadron's calls for the pull requests and pipelines of the projects it recognizes. Since API 1.8.0.

```rust
use squadron_extension_api::forge::{self, Input, NoArgs, NumberArgs, Person, Remark};
use squadron_extension_api::Extension;

impl Extension for GitHub {
    fn forge(call: String, input: String) -> Result<String, String> {
        match call.as_str() {
            "me" => {
                let _: Input<NoArgs> = forge::input(&input)?;
                forge::answer(&Person { name: "ada".into(), ..Default::default() })
            }
            "remarks" => {
                let asked: Input<NumberArgs> = forge::input(&input)?;
                let found: Vec<Remark> = remarks(&asked.repo, asked.args.number)?;
                forge::answer(&found)
            }
            _ => Err(forge::unsupported(&call)),
        }
    }
}
```

`input` is `{ "host": "github.com", "repo": "acme/shop", "groups": { "owner": "acme", "name": "shop" }, "args": { … } }`. Squadron reads git itself and never passes the remote, which can hold a token. The extension picks the account among `host::accounts()`.

| Call | `args` | Answer |
| --- | --- | --- |
| `pull` | `BranchArgs` | The `Pull` of the branch, the most recently updated in any state, or `null` |
| `numbered` | `NumberArgs` | `Numbered`: the `Pull`, with `additions`, `deletions` and `files` when known |
| `lists` | `NoArgs` | `Lists`: `review`, `mine` and `others`, open pull requests, 50 each at most |
| `remarks` | `NumberArgs` | `Vec<Remark>`, oldest first |
| `me` | `NoArgs` | `Person` |
| `reply` | `ReplyArgs` | `null`. `to` and `kind` are those of the thread's first remark. |
| `resolve` | `ResolveArgs` | `null`, once the thread of `to` is resolved, or reopened when `resolved` is false. `to` and `kind` are those of the thread's first remark. |
| `post` | `PostArgs` | `Posted`: how many drafts went through, whether the summary did, and why it stopped |
| `merge` | `MergeArgs` | `null`. `method` is `merge`, `squash` or `rebase`, `None` keeps the repository default. `delete_branch` says whether to delete the source branch where the forge lets you set it per pull request, `None` keeps the forge's own setting. Since 1.13.0; before, `NumberArgs`. |
| `update` | `UpdateArgs` | `null` |
| `create` | `CreateArgs` | The `Pull` created. `branch` is already pushed; `base`, `title`, `description` (Markdown) and `draft` describe the pull request to open. `draft` is best effort: the returned `Pull.draft` says what the forge created. Since 1.14.0. |
| `runs` | `NoArgs` | `Vec<Run>`, newest first, 20 at most |
| `people` | `PeopleArgs` | `Vec<Person>`: who can be asked to review pull request `number`, 50 at most. Since 1.37.0, see [Reviewers of a pull request](#reviewers-of-a-pull-request-api-137). |
| `reviewers` | `ReviewersArgs` | `{}`, once the reviewers are asked or dropped. Since 1.37.0, see [Reviewers of a pull request](#reviewers-of-a-pull-request-api-137). |

The types are in `squadron_extension_api::forge`, every field with a default, so an answer built with an older crate still reads. Texts take these values:

- `Pull.state`: `open`, `merged`, `declined`, `closed`, `superseded`.
- `Pull.checks`: `passing`, `failing`, `pending`, or none.
- `Pull.merge_methods`: the methods allowed for this pull request, among `merge`, `squash` and `rebase`; empty when unknown. Since 1.13.0.
- `Pull.delete_branch`: whether merging will delete the source branch, as the forge will do it; none when unknown. `Pull.delete_branch_settable`: true when the forge honours `MergeArgs.delete_branch`, false when it decides alone, from a repository setting for instance. `Pull.branch_protected`: the source branch is protected, so the forge keeps it. Since 1.13.0.
- `Pull.auto_merge`: true when the forge will merge the pull request by itself once its checks pass (GitHub auto-merge, GitLab "merge when pipeline succeeds", Azure DevOps auto-complete). Squadron then shows an agent waiting for that pull request to be merged as a background task, "PR #n · merges itself once checks pass", rather than as waiting for the user; a failing check, or the field back to false, puts the merge back on the user. Defaults to false: send it in `pull`, `numbered` and `lists`. Since API 1.35.0, Squadron 0.91.0, so declare `"squadron": ">=0.91.0"`. An older Squadron ignores it.
- `Pull.reviewed` and `Reviewer.verdict`: `approved`, `changes_requested`, `commented`, and `waiting` for a reviewer.
- `Remark.kind`: `line` or `general`. `Remark.id` is a string of your own, unique in the pull request.
- `Remark.resolved`: on the first remark of a thread the host can resolve, whether it is; `None` elsewhere. `Remark.commit`: the commit a line remark was written on, when the host says.
- `PostArgs.verdict`: `approve`, `request_changes` or `comment`.
- `Run.status`: `success`, `failure`, `cancelled`, `skipped`, `running`, `queued`.
- `Run.pull`: the number of the pull request the run checks, since API 1.11.0. Squadron shows `#N` and the pull request's title on the run's card and counts the run under "PR checks". Left empty, a run still counts as a check when its `event` is `pull_request`, `pull_request_target`, `merge_request_event`, `pullRequest` or `pullrequest`, or its `branch` is the head of an open pull request. An older Squadron ignores it.
- Dates in RFC 3339.

When an agent pushed its branch without a pull request and the project's forge declares `create`, the agent's chip row offers **Open a pull request**. An extension that does not declare `create` shows nothing new.

An extension built on a crate older than 1.13.0 reads the `merge` args as `NumberArgs` and merges as before; Squadron then offers neither a method nor a branch choice. The Squadron that brings API 1.13.0 no longer deletes the remote branch after a merge, whatever crate the extension uses: the forge does, as these `Pull` fields tell.

An error is a plain text, or `forge::failure(code, title, detail)` with texts as strings or `{ "en": "…", "fr": "…" }`. `forge::no_account(title)` (code `account`) leads the user to Settings › Pull requests. `forge::unsupported(call)` (code `unsupported`) hides what needs the call.

Calls run on up to 4 instances of the extension at once, so that the pull request views, the pipelines and the agents' pull requests do not wait for each other:

- These instances get no events, not even `started`, and their `host::set_timer` does nothing. Events, actions, tools and `check_account` stay on the main instance.
- They share `host::state_get` and `host::state_set`, never memory: a cache kept in a `static` lives in one instance only. Reading then writing one key is not atomic across instances, so keep a key per thing rather than a counter that several calls bump.
- A call identical to one in flight gets its answer instead of running again.

### Reviewers of a pull request (API 1.37)

An extension that answers these calls needs Squadron 0.95 and declares `"squadron": ">=0.95.0"`. An older Squadron never sends them and ignores the new fields.

- **`Reviewer.id`** and **`Person.id`**: the identifier the forge takes to ask or drop a reviewer (GitHub login, GitLab user id, Bitbucket uuid, Azure DevOps id). **`Person.login`**: the handle shown under the name, left empty when it is the name.
- **`people`** (`PeopleArgs { number, query }`) answers a `Vec<Person>`: who can be asked to review pull request `number`, filtered by `query` (empty: the forge's suggestions or the first members), 50 at most, without its author.
- **`reviewers`** (`ReviewersArgs { number, add, remove }`) asks the people of `add` and drops the pending requests of `remove`, by their `id`, then answers `{}`. Squadron fetches the pull request again afterwards: `Reviewer.verdict` is `waiting` for a pending request.
- Squadron shows the reviewers of the user's own pull requests as a button that manages them only when `calls` has both `people` and `reviewers`, and only drops a reviewer whose verdict is `waiting`.

## Secrets and network

**The rule: a secret never goes through the WebAssembly, a panel, the extension's state, a file, the arguments or the environment of a program.** Passwords, API tokens, OAuth refresh and access tokens and client secrets live in the system keyring, as a secret of `contributes.secrets` or a `secret` or `captured` field of an account. The extension writes a placeholder, `{{id}}` or `{{<account>.<field>}}`, where the value has to go, and Squadron puts it there at the last moment:

- in a header of `host::fetch` and its siblings;
- in a form body (`application/x-www-form-urlencoded`), since 1.16.0;
- on the standard input of a program declared with `"secrets": true`, since 1.16.0.

Never ask for a secret in a panel, never keep one with `host::state_set`, never write a pgpass, `.netrc` or config file holding one, never pass one in `args` or `env`: they are readable by every process of the user, and the WebAssembly and panels can leak what they hold. Neither the WebAssembly nor a panel can read a secret. Since 1.18.0, `host::authorize` keeps the OAuth authorization code in the keyring too. One exception remains, for a service `host::authorize` cannot serve: the single-use code pasted by the user goes from a panel to the WebAssembly (see [Pasting the code](#pasting-the-code)). Since 1.17.0, a tool `command` no longer gets any secret (see [Files and images](#files-and-images)).

Declare the secrets in `contributes.secrets`. The user fills them in the extension's details in Settings › Extensions, and Squadron keeps them in the system keyring.

To use a secret in a request, write `{{id}}` in a header value. Squadron replaces it, and replaces the secret with `[secret]` if it comes back in the response:

```rust
use squadron_extension_api::Request;

let answer = host::fetch(&Request {
    method: "GET".into(),
    url: "https://api.github.com/user".into(),
    headers: vec![
        ("Authorization".into(), "Bearer {{token}}".into()),
        ("User-Agent".into(), "my-extension".into()),
    ],
    body: None,
})?;
```

`host::fetch`:

- only `https://`, only to a host listed in `permissions.network` or the `host` field of one of the extension's accounts;
- redirects to a host that is not allowed are not followed: you get the 3xx answer. A redirect to another host drops the `Authorization` header;
- `{{id}}` works in header values, and since 1.16.0 in a body sent with `Content-Type: application/x-www-form-urlencoded` (any case, `; charset=…` allowed), where the value is percent-encoded. Never in the URL, nor in another body, which goes as it is;
- an unset secret makes the request fail with a message asking the user to set it.

### Accounts

`{{<account>.<field>}}` in a header value or a form body gives a field of one of the extension's accounts, secret or not, `<account>` being the `id` that `host::accounts` returns. The fields of an account that has a `host` field only go to that host: a request elsewhere fails.

Since API 1.32.0, `permissions.account-hosts` also sends them to other hosts of the same service, for a service that signs in on one host and serves its APIs on others, so the token stays in the keyring instead of the WebAssembly's memory:

```json
"permissions": {
  "network": ["oauth2.googleapis.com", "sheets.googleapis.com", "www.googleapis.com"],
  "account-hosts": { "oauth2.googleapis.com": ["sheets.googleapis.com", "www.googleapis.com"] }
}
```

- Only an account whose `host` field holds a key of `account-hosts` is concerned: an account on another host, such as a Jira site the user typed, stays bound to its own.
- `host::fetch_capture` still captures only from the account's own host, and `host::exec_input` still never gives a program the fields of an account with a `host` field.
- Declare `"squadron": ">=0.86.0"`. An older Squadron ignores the key: the fields stay bound to their host, and a request to another host fails with "only go to".

`{{json:<name>}}` gives the value of a secret id or an account field escaped for a JSON string, without the surrounding quotes: `"password":"{{json:<account>.password}}"`. It works wherever `{{…}}` does: headers, form bodies and the standard input of `host::exec_input`, not a JSON request body, which goes as it is. Since 1.17.0, so declare `"squadron": ">=0.64.0"`.

`{{base64:<a>:<b>}}` gives the base64 of the values of `a` and `b` joined by `:`, which HTTP Basic auth wants. Each part is a secret id or an account field:

```rust
use squadron_extension_api::{Request, host};

for account in host::accounts() {
    let site = account.fields.iter().find(|(k, _)| k == "site").map(|(_, v)| v.clone()).unwrap_or_default();
    let me = host::fetch(&Request {
        method: "GET".into(),
        url: format!("https://{site}/rest/api/3/myself"),
        headers: vec![(
            "Authorization".into(),
            format!("Basic {{{{base64:{0}.email:{0}.token}}}}", account.id),
        )],
        body: None,
    })?;
}
```

Secrets, alone, in base64, percent-encoded or escaped for JSON, become `[secret]` if they come back in a response; the other fields, such as the email, stay as they are.

### Testing an account

With `"check": true` in `contributes.accounts`, the extension's details test an account before saving it: the main button of the form is **Test the connection**, and **Add the account** or **Save** only shows once the test worked. Each account of the list shows whether it works, checked when the page opens and again with ↻; Settings marks the extension in red when one fails. Since API 1.6.0, so declare `"squadron": ">=0.49.0"`.

Squadron calls `check_account` with the account, saved or not:

```rust
use squadron_extension_api::{Account, Extension, Request, host};

impl Extension for Jira {
    fn check_account(account: Account) -> Result<String, String> {
        let site = account.fields.iter().find(|(k, _)| k == "site").map(|(_, v)| v.clone()).unwrap_or_default();
        let me = host::fetch(&Request {
            method: "GET".into(),
            url: format!("https://{site}/rest/api/3/myself"),
            headers: vec![("Authorization".into(), format!("Basic {{{{base64:{0}.email:{0}.token}}}}", account.id))],
            body: None,
        })?;
        match me.status {
            200 => Ok(r#"{ "text": { "en": "Connected as Ada", "fr": "Connectée en tant qu’Ada" }, "detail": { "en": "12 projects", "fr": "12 projets" } }"#.into()),
            401 => Err(r#"{ "title": { "en": "Jira refused this email and token" }, "detail": { "en": "The token may be wrong, expired or revoked." }, "field": "token" }"#.into()),
            status => Err(format!("Jira answered {status}.")),
        }
    }
}
```

- An account the user has not saved yet gets an id of its own for the time of the call. While `check_account` runs, `{{<account.id>.<field>}}` gives the values the user typed, secrets included, and its `host` field is reachable. The secrets stay in Squadron's memory, never written and never passed to the WebAssembly. Editing an account keeps its id, and a secret left empty is the saved one.
- `host::accounts()` does not list an account that is not saved.
- `Ok` means it works: `text` (shown in green, "Connected as …") and an optional `detail` ("12 projects"). `Err` means it does not: `title`, an optional `detail`, and `field`, the id of the field to fix, which the form marks. Texts are strings or `{ "en": "…", "fr": "…" }`. A plain string works too: it becomes `text` or `title`, so `host::fetch(…)?` gives a readable failure. An `"ok"` key, when present, decides.
- Squadron checks the fields itself first, as it does when saving: an empty field or a site that is not an address fails on that field without calling the extension.
- A check answers within 150 s like a click, and runs after the calls already waiting.

The Hello example tests its GitHub accounts.

### Secrets for a program

A program that needs a password, such as a database client, gets it on its standard input, never in its arguments, its environment or a file. Since API 1.16.0, so declare `"squadron": ">=0.64.0"`.

1. Keep each connection as an account, the password as a `secret` field. The server is a `text` field, not `host`: the fields of an account with a `host` field only go to HTTPS requests to that host, or to the hosts `permissions.account-hosts` gives it, never to a program.

   ```json
   "accounts": {
     "label": { "en": "Databases", "fr": "Bases de données" },
     "fields": [
       { "id": "server", "label": { "en": "Server" }, "hint": { "en": "db.example.com:5432" } },
       { "id": "database", "label": { "en": "Database" } },
       { "id": "user", "label": { "en": "User" } },
       { "id": "password", "label": { "en": "Password" }, "kind": "secret" }
     ]
   }
   ```

2. Declare the program with `"secrets": true` in `permissions.exec`:

   ```json
   "permissions": { "exec": [{ "program": "java", "secrets": true }] }
   ```

3. Write the placeholders in `input`. Squadron resolves `{{<account>.<field>}}` and `{{id}}` there, and nowhere else:

   ```rust
   use serde_json::json;
   use squadron_extension_api::host;

   let field = |name: &str| account.fields.iter().find(|(k, _)| k == name).map(|(_, v)| v.clone()).unwrap_or_default();
   let input = json!({
       "server": field("server"),
       "database": field("database"),
       "user": field("user"),
       "password": format!("{{{{json:{}.password}}}}", account.id),
       "query": "select count(*) from orders",
   })
   .to_string();
   let out = host::exec_input("java", &["-jar".into(), "query.jar".into()], Some(&host::data_dir()), &input)?;
   ```

   The program reads the JSON from its standard input. `json!` puts the placeholder between quotes, and `{{json:…}}` escapes the password inside them, so a password holding `"`, `\` or a line break keeps the JSON valid. Since 1.17.0; a plain `{{…}}` writes the value as it is, without escaping.

- Every secret value used, raw, in base64 or escaped for JSON, comes back as `[secret]` in `stdout` and `stderr`. Text fields, such as `user`, come back as they are.
- In the input of such a program, every `{{…}}` must name a secret or a field of an account, or the call fails. A field of an account with a `host` field fails it too.
- A program declared without `"secrets": true` gets `input` as it is, and the call fails as soon as a `{{…}}` in it names a secret or a field.
- `args` and `env` are never resolved. A client that only takes its password from an argument, an environment variable such as `PGPASSWORD`, or a file such as `~/.pgpass` cannot be used: run a program that reads it from its standard input instead.

### Tokens from a service

A token that a service hands back, such as an OAuth refresh token, goes straight to the system keyring as a `captured` field of an account: the WebAssembly only ever sees `[secret]`, and uses it later as `{{<account>.<field>}}`. Since API 1.16.0, so declare `"squadron": ">=0.64.0"`.

```json
"secrets": [{ "id": "client-secret", "label": { "en": "OAuth client secret" } }],
"accounts": {
  "label": { "en": "Calendars", "fr": "Agendas" },
  "fields": [
    { "id": "email", "label": { "en": "Email" } },
    { "id": "code", "label": { "en": "Sign-in", "fr": "Connexion" }, "kind": "captured" },
    { "id": "refresh-token", "label": { "en": "Google access", "fr": "Accès Google" }, "kind": "captured" },
    { "id": "access-token", "label": { "en": "Session", "fr": "Session" }, "kind": "captured" }
  ]
},
"permissions": { "network": ["accounts.google.com", "oauth2.googleapis.com", "www.googleapis.com"] }
```

No `host` field here: an account with one captures only from that host, and its fields go only there, or to the hosts `permissions.account-hosts` gives it (see [Accounts](#accounts)).

1. **The account first.** `host::fetch_capture` needs a saved account: open the form with `host::open_account` (see [Opening the account form](#opening-the-account-form)) and keep the id that `account.form` gives. An account id is not a secret, it can go in the state.
2. **The sign-in**, with `host::authorize`, once the account is saved. Squadron opens the consent page in the browser, receives the redirect on `127.0.0.1` and keeps `code` in the `captured` field `code`: the WebAssembly never sees it. Since API 1.18.0.

   ```rust
   use squadron_extension_api::{Agent, Request, host};

   fn sign_in(account: &str) -> Result<(), String> {
       let url = format!(
           "https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id={CLIENT_ID}&scope={SCOPE}&access_type=offline&prompt=consent&redirect_uri={{{{redirect}}}}&state={{{{state}}}}"
       );
       let redirect = host::authorize(account, &url, "code")?;
       host::state_set("redirect", Some(&redirect));
       Ok(())
   }

   fn on_event(name: String, _agent: Option<Agent>, data: String) {
       let data: serde_json::Value = serde_json::from_str(&data).unwrap_or_default();
       if name == "account.authorized" && data["error"].is_null() {
           if let (Some(account), Some(redirect)) = (data["account"].as_str(), host::state_get("redirect")) {
               if let Err(e) = exchange(account, &redirect) {
                   host::notify("Google", &e);
               }
           }
       }
   }
   ```

   - `{{redirect}}` becomes `http://127.0.0.1:<port>/` and `{{state}}` a value Squadron checks when the browser comes back, both URL-encoded. A wrong `state` gets an error page and the wait goes on.
   - `url` is `https://`, to the account's `host` or a host of `permissions.network`, here `accounts.google.com`. The account must exist and `field` must be `captured`.
   - The call returns the redirect address at once: keep it for the exchange, whose `redirect_uri` must match. `account.authorized` comes once the browser is back, or with `error` when the service refused, after 5 minutes without answer, or when another `host::authorize` of the extension replaced this one.
   - PKCE stays in the extension: put `code_challenge` in `url` and keep the verifier in the state.
   - The service must accept a loopback redirect on any port, as Google's desktop clients do. A service that needs an exact registered redirect, port included, cannot use it: see [Pasting the code](#pasting-the-code).
3. **The exchange**, with a form body and `host::fetch_capture`, the code as `{{<account>.code}}`:

   ```rust
   fn exchange(account: &str, redirect: &str) -> Result<(), String> {
       let redirect: String = form_urlencoded::byte_serialize(redirect.as_bytes()).collect();
       let request = Request {
           method: "POST".into(),
           url: "https://oauth2.googleapis.com/token".into(),
           headers: vec![("Content-Type".into(), "application/x-www-form-urlencoded".into())],
           body: Some(format!(
               "grant_type=authorization_code&code={{{{{account}.code}}}}&client_id={CLIENT_ID}&client_secret={{{{client-secret}}}}&redirect_uri={redirect}"
           )),
       };
       let answer = host::fetch_capture(
           &request,
           account,
           &[
               ("refresh_token".into(), "refresh-token".into()),
               ("access_token".into(), "access-token".into()),
           ],
       )?;
       host::forget(account, "code")?;
       match answer.status {
           200 => Ok(()),
           status => Err(format!("Google answered {status}.")),
       }
   }
   ```

   Squadron percent-encodes the values it puts in a form body, not the rest: encode what the WebAssembly writes there itself, such as `redirect_uri`, here with the `form_urlencoded` crate. The code is single use: `host::forget` drops it once exchanged.
4. **The refresh**, the same way. Capture `access_token` again, or the new one would reach the WebAssembly in clear: a plain `host::fetch` only hides the secrets it sent. Capture `refresh_token` too, for a provider that rotates it; a key missing from the answer leaves the field as it was.

   ```rust
   fn refresh(account: &str) -> Result<(), String> {
       let request = Request {
           method: "POST".into(),
           url: "https://oauth2.googleapis.com/token".into(),
           headers: vec![("Content-Type".into(), "application/x-www-form-urlencoded".into())],
           body: Some(format!(
               "grant_type=refresh_token&refresh_token={{{{{account}.refresh-token}}}}&client_id={CLIENT_ID}&client_secret={{{{client-secret}}}}"
           )),
       };
       let answer = host::fetch_capture(
           &request,
           account,
           &[
               ("access_token".into(), "access-token".into()),
               ("refresh_token".into(), "refresh-token".into()),
           ],
       )?;
       match answer.status {
           200 => Ok(()),
           400 if answer.body.contains("invalid_grant") => {
               host::forget(account, "refresh-token")?;
               host::open_account(Some(account), "{}")?;
               Err("Google revoked the access: sign in again.".into())
           }
           status => Err(format!("Google answered {status}.")),
       }
   }
   ```

   `invalid_grant` means the service revoked the refresh token. Since 1.17.0, `host::forget` drops it from the account and the keyring, so the form shows it as not received yet and the extension asks for a new sign-in.
5. **The calls**: `("Authorization".into(), format!("Bearer {{{{{account}.access-token}}}}"))`. On a 401, call `refresh` and send again. This account has no `host` field, so its fields go to every host of `permissions.network`. An account with one, such as `oauth2.googleapis.com`, sends them only there: when the API answers on other hosts than the token endpoint, map them in `permissions.account-hosts` (see [Accounts](#accounts)) rather than keeping the token in the WebAssembly.

- `fields` pairs a top-level key of the JSON answer with a field id. Each field must be of kind `captured`, and the account must exist; otherwise the call fails before sending.
- Only a 2xx answer whose body is a JSON object is captured, each listed key that holds a non-empty string. The answer the WebAssembly gets has `[secret]` there, and wherever else the value appears, headers included.
- The form sums up the `captured` fields in one sign-in line, signed in or not yet; the user never types them, and saving the form keeps it. Removing the account removes it.
- Never keep a token in the state, a file or a panel, and never send one to the WebAssembly in a `panel.message`.
- `host::accounts()` does not tell whether a `captured` field is set: a request that uses it fails until it is. Since 1.17.0, `host::account_secrets(account)` gives the ids of the `secret` and `captured` fields that are set, never their values: check that `refresh-token` is there before using it, and lead the user to sign in otherwise.
- With `"check": true`, an account is tested before it is saved, so before any capture. Inside `check_account`, `host::account_secrets(&account.id)` answers for that account, saved or not: answer `Ok` ("Sign in after saving") when the token is not there yet, instead of sending a request and swallowing its error, or the form never saves.
- `host::forget(account, field)` removes a `captured` field only; a field of another kind fails. Since 1.17.0.

### Pasting the code

For a service that only accepts the exact redirect it has registered, port included, `host::authorize` cannot receive the code. The user signs in from an item with `url.open`, copies `code` from the address the provider redirects to, a page you host that shows it, or the address bar of a loopback redirect that nothing answers, and pastes it into a panel, which sends it with `squadron.send`. This is the one exception to the rule on secrets: the code is single use and short lived, and nothing without the client secret, which stays in the keyring. The exchange is step 3 with `code={code}`, the pasted code percent-encoded by the WebAssembly, and no `host::forget`.

### Opening the account form

`host::open_account` opens Settings on the extension's page with its account form unfolded, so a panel or a button can lead the user to add an account, or fix the one that failed. Since API 1.16.0, so declare `"squadron": ">=0.64.0"`.

```rust
fn run(action: String, _agent: Option<Agent>) -> Result<(), String> {
    match action.as_str() {
        "sign-in" => host::open_account(None, r#"{"email": "ada@example.com"}"#).map(|_| ()),
        _ => Err(format!("Unknown action {action}.")),
    }
}

fn on_event(name: String, _agent: Option<Agent>, data: String) {
    let data: serde_json::Value = serde_json::from_str(&data).unwrap_or_default();
    match name.as_str() {
        "account.form" => {
            if let Some(account) = data["account"].as_str() {
                if let Err(e) = sign_in(account) {
                    host::notify("Google", &e);
                }
            }
        }
        _ => {}
    }
}
```

Once the account is saved, `sign_in` opens the consent page with `host::authorize`, as in [Tokens from a service](#tokens-from-a-service). To ask something in a panel instead, open it and let it speak first, as in [Panels](#panels): the form is in Settings when it closes.

- `account`: `None` to add an account, `Some(id)` to edit that one. An unknown id fails.
- `values`: a JSON object of `text` and `host` fields to prefill. A `secret` or `captured` field fails: the user types secrets, the service sends captured ones.
- The call answers at once with the form's id. The answer comes later in `account.form`: `{ "form", "account" }` once saved, `{ "form", "error" }` once the user cancelled, closed Settings, or another `host::open_account` of the extension replaced the form. The extension keeps serving its events, tools and panels meanwhile; never wait for the answer in a loop.
- An extension without `contributes.accounts` gets an error.

### Files and images

`host::fetch_bytes` keeps the body as bytes: send an image to a panel as a `data:` URL, which the panel's policy allows. `host::download` writes a larger file, 200 MB at most, to the data folder, and `host::open_file` opens it for the user.

`host::upload(request, body)` sends bytes: an image, a PDF, or a `multipart/form-data` form the extension builds itself, giving the boundary in `Content-Type`. `{{…}}` is replaced in the headers, never in `body`, and `request.body` must be `None`, or the call fails. 200 MB sent at most, in 120 s. Since API 1.36.0, Squadron 0.94.0, so declare `"squadron": ">=0.94.0"`; an older Squadron does not load an extension that calls it. A file attached to a Jira issue:

```rust
let boundary = "squadron-7d9f1c2e";
let mut body = format!(
    "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: image/png\r\n\r\n"
)
.into_bytes();
body.extend_from_slice(&png);
body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());

let answer = host::upload(
    &Request {
        method: "POST".into(),
        url: format!("https://{site}/rest/api/3/issue/{key}/attachments"),
        headers: vec![
            ("Authorization".into(), format!("Basic {{{{base64:{0}.email:{0}.token}}}}", account.id)),
            ("Content-Type".into(), format!("multipart/form-data; boundary={boundary}")),
            ("X-Atlassian-Token".into(), "no-check".into()),
        ],
        body: None,
    },
    &body,
)?;
```

`host::save_file(name, bytes)` writes bytes the WebAssembly already has, such as an attachment it decoded from base64url, to `name` in the data folder and returns the path for `host::open_file`. `name` is a relative path of plain names, none starting with `.`, as for `host::download`; 200 MB at most; an existing file is replaced. Since API 1.23.0, Squadron 0.74.0, so declare `"squadron": ">=0.74.0"`.

`host::save_as(name, bytes)` lets the user pick where the file goes: it opens the Save dialog in Downloads and the event `file.saved` gives the path they chose, or `cancelled`. Call it while handling the `panel.message` of a click: the dialog only opens within 2 s of a message from one of the extension's panels or pages. `host::reveal_file(path)` shows a file of the data folder in the file manager. Since API 1.25.0, Squadron 0.75.0, so declare `"squadron": ">=0.75.0"`.

`host::tool_file` hands a file of the data folder to the agent with the tool's result, after its text: the agent sees it without a `Read` outside its project, which asks for permission per file. Since API 1.19.0, Squadron 0.66.0, so declare `"squadron": ">=0.66.0"`.

```rust
fn call_tool(name: String, input: String, _agent: Option<Agent>) -> Result<String, String> {
    let request = Request {
        method: "GET".into(),
        url: "https://tickets.example.com/attachments/42".into(),
        headers: vec![],
        body: None,
    };
    let saved = host::download(&request, "attachments/42.png")?;
    host::tool_file(&saved.path)?;
    Ok("Attachment 42, a screenshot of the error.".into())
}
```

- `path` is what `host::download` or `host::data_dir` gives, `~/…` included. It must stay inside the data folder.
- PNG, JPEG, GIF and WebP go as images, 5 MB at most each. The type comes from the file's content, not its name.
- A PDF goes as an embedded resource: Claude Code shows it whole only when the session allows it, otherwise it saves it and gives the agent its path.
- 8 files and 20 MB at most per call. Refused outside `call_tool`, and dropped when `call_tool` returns an error.

Since 1.17.0, a tool with a `command` receives no secret: Squadron no longer sets the `SQUADRON_<ID>` environment variables it got before. A tool that needs a secret has no `command`: Squadron calls `call_tool` in the WebAssembly, which uses `host::fetch` or `host::exec_input` with `{{…}}`. `host::exec` and `terminal.run` never receive secrets; `host::exec_input` receives them on the standard input only, see [Secrets for a program](#secrets-for-a-program).

## Native programs

A program the WebAssembly cannot be, such as a database client, ships as a native program that the registry compiles itself from the extension's Rust sources, for every system. Published archives never hold a binary the registry did not build.

1. Put a Rust crate in a folder of the extension, with a `[[bin]]` or a `src/main.rs`, and its `Cargo.lock` (CI builds with `--locked`). Keep it out of the root crate's workspace: the root is built for `wasm32-wasip2`.
2. Name it in `extension.json`:

   ```json
   "native": { "crate": "engine", "bin": "sq-db" },
   "squadron": ">=0.80.0"
   ```

3. List each build in `permissions.exec`, with `"secrets": true` when it reads secrets on its standard input:

   ```json
   "permissions": { "exec": [
     "./bin/sq-db-linux-x64", "./bin/sq-db-linux-arm64",
     "./bin/sq-db-macos-x64", "./bin/sq-db-macos-arm64",
     "./bin/sq-db-windows-x64.exe", "./bin/sq-db-windows-arm64.exe"
   ] }
   ```

4. Run the one of `host::platform()`:

   ```rust
   let platform = host::platform();
   let exe = if platform.starts_with("windows") { ".exe" } else { "" };
   let out = host::exec_input(&format!("./bin/sq-db-{platform}{exe}"), &[], Some(&host::data_dir()), &input)?;
   ```

The registry builds `bin/<bin>-<platform>` on GitHub's runners, at the tagged commit:

| Platform | Rust target |
| --- | --- |
| `linux-x64`, `linux-arm64` | `x86_64-unknown-linux-musl`, `aarch64-unknown-linux-musl`: static, they run on any distribution. |
| `macos-x64`, `macos-arm64` | `x86_64-apple-darwin`, `aarch64-apple-darwin`, signed ad hoc. |
| `windows-x64`, `windows-arm64` | `x86_64-pc-windows-msvc`, `aarch64-pc-windows-msvc`, with the C runtime linked in (`+crt-static`). |

- Every target must build. Your repository's workflow publishes as soon as Linux and Windows are built, then completes the release with macOS, whose runners can wait in GitHub's queue: see [Publishing as soon as you tag](#publishing-as-soon-as-you-tag). The hourly run of this repository publishes only when all six are built. Prefer pure Rust crates: `rustls` with the `ring` provider rather than OpenSSL or `native-tls`; `aws-lc-rs` needs CMake and NASM on Windows.
- The registry refuses a tag that commits a file under `bin/<bin>-`, and the crate's `src/`, `Cargo.toml`, `Cargo.lock` and `build.rs` stay out of the archive.
- Since Squadron 0.80.0, which keeps the programs executable: the registry refuses `native` without `"squadron": ">=0.80.0"` or later.
- A `./` program of `permissions.exec` that is not built from `native` must be a script, starting with `#!`: the registry refuses any other committed file there.
- To try it from **A folder on this computer**, build your own system into a git-ignored `bin/`: `cargo build --release --manifest-path engine/Cargo.toml && cp engine/target/release/sq-db bin/sq-db-linux-x64`. Squadron looks for the program only when it runs it.

[`examples/native`](../examples/native) holds the layout.

## Permissions and approval

```json
"permissions": { "exec": ["git"], "network": ["api.github.com"] }
```

- `exec`: program names that `host::exec` and `host::exec_input` may run, with any arguments. `claude` runs the Claude Code set up in Squadron, not the one on the `PATH`. Since 1.16.0, an entry can be `{ "program": "java", "secrets": true }`: the program may also receive secrets on its standard input through `host::exec_input`. Plain names and objects mix in the list; a Squadron older than 0.64.0 refuses the object form, so an extension that uses it must declare a `squadron` range starting at 0.64.0 or later (`">=0.64.0"`), or the registry refuses to publish it. Since Squadron 0.70.0, a path starting with `./` and made of plain names, `"./bin/review.sh"` or `{ "program": "./tool", "secrets": true }`, names a program shipped in the extension folder; Squadron resolves it there, symlinks included, and refuses it outside. It runs without a shell, so the file must be executable, with its shebang for a script. An older Squadron puts such an extension in error: declare `">=0.70.0"`.
- `network`: exact host names that `host::fetch`, `host::fetch_many`, `host::fetch_bytes`, `host::download` and `host::upload` may reach. The `host` field of an account needs no entry: the user typed it.
- `account-hosts`: a host of `network` mapped to a non-empty list of other hosts of `network`, such as `{ "oauth2.googleapis.com": ["sheets.googleapis.com"] }`: the fields of an account whose `host` field holds that host also go to those hosts. A key or a host of a list missing from `network` puts the extension in error. See [Accounts](#accounts). Since 1.32.0, so declare `"squadron": ">=0.86.0"`; an older Squadron ignores the key.
- `agents`: `read` for `host::agents`, since 1.24.0 `host::project_tabs` and, since 1.26.0, `host::set_project_item_hidden` and `host::item_hidden_projects`, since 1.30.0 `host::set_item_projects` and `host::item_projects`, `archive` for `host::archive_agent`. Since 1.1.0. `activity` for `host::all_agents`, `host::unread_agents` and the `agent.status`, `agent.started`, `agent.archived` and `agent.message` events; `show` for `host::show_agent`. Since 1.7.0. `read` also gives the `Agent` of events, actions and tools its folder as `dir` and `project`, as `exec` does.
- `projects`: `read` for `host::projects`, `host::groups`, since 1.29.0 `host::project_dirs` (with `agents: ["read"]` or `exec`), and the `project.added`, `project.changed`, `project.archived` and `groups.changed` events. Since 1.7.0.
- `usage`: `read` for `host::usage` and the `usage` event. Since 1.7.0. `stats` for `host::usage_stats`; the user approves it as "Sees your Claude Code statistics: tokens per hour, project folders, session titles, the large outputs and the plugins you installed". Since 1.21.0, so declare `"squadron": ">=0.72.0"`.

When an extension arrives or changes, Squadron shows the user what it asks for: the programs of `exec`, and for those with `"secrets": true` that they receive secrets on their standard input, the hosts of `network`, each pair of `account-hosts` ("Fields of an account on oauth2.googleapis.com also go to sheets.googleapis.com"), the access to agents, every `terminal.run` command, every tool `command` and the skills of `contributes.skills`. Until the user allows them, its buttons ask first, its tools stay hidden from agents, `host::exec` and `host::fetch` fail. Any new or changed command, host or `account-hosts` pair asks again.

Allowed commands run with the user's rights. Ask only for what you need, and say why in your description.

## Limits

| Limit | Value |
| --- | --- |
| Computation per call | 5 billion units of fuel; the call stops beyond it. |
| Memory | 64 MB. |
| State | 1 MB. |
| `host::exec`, tool commands | 120 s; tool commands return the last 30,000 characters. |
| `host::fetch`, `host::fetch_bytes` | 30 s, 8 MB of response. |
| `host::fetch_many` | 8 requests at a time, each 30 s and 8 MB. |
| `host::download` | 120 s, 200 MB. |
| `host::upload` | 120 s, 200 MB sent, 8 MB of response. |
| Answer to a click, a tool or a forge call | 150 s. |
| Forge calls at once | 4, each on its own instance with its own 64 MB. |
| Manifest | 256 KB. |
| Published archive | 50 MB, 2,000 files. |

An extension that crashes or passes a limit is restarted with a fresh instance, keeping its state, and its error shows in Settings › Extensions.

An extension built against a newer API than the installed Squadron fails to load. Declare the oldest Squadron that has the API you use in `squadron`:

| API | Squadron |
| --- | --- |
| 1.1.0 | `>=0.39.0` |
| 1.2.0 | `>=0.44.0` |
| 1.3.0 | `>=0.45.0` |
| 1.4.0 | `>=0.46.0` |
| 1.5.0 | `>=0.47.0` |
| 1.6.0 | `>=0.49.0` |
| 1.7.0 | `>=0.52.0` |
| 1.8.0 | `>=0.53.0` |
| 1.9.0 | `>=0.54.0` |
| 1.10.0 | `>=0.54.0` |
| 1.11.0 | `>=0.54.0` |
| 1.12.0 | `>=0.56.0` |
| 1.13.0 | `>=0.56.0` |
| 1.14.0 | `>=0.56.0` |
| 1.15.0 | `>=0.59.0` |
| 1.16.0 | `>=0.64.0` |
| 1.17.0 | `>=0.64.0` |
| 1.18.0 | `>=0.64.0` |
| 1.19.0 | `>=0.66.0` |
| 1.20.0 | `>=0.70.0` |
| 1.21.0 | `>=0.72.0` |
| 1.22.0 | `>=0.72.0` |
| 1.23.0 | `>=0.74.0` |
| 1.24.0 | `>=0.74.0` |
| 1.25.0 | `>=0.75.0` |
| 1.26.0 | `>=0.75.0` |
| 1.27.0 | `>=0.77.0` |
| 1.28.0 | `>=0.80.0` |

Squadron reads `squadron` since 0.46.0; older versions ignore it.

## Test and debug

- Load the folder with **A folder on this computer**; each build reloads it.
- Errors in the manifest, a missing `.wasm` file and crashes show on the extension's card (badge **Error**) and in its details.
- `host::log` writes to Squadron's log.
- An item's action error (from `run`) shows in a dialog.
- To try a tool, ask an agent to call `<extension>_<tool>`; agents already running see it too.

## Publish

Extensions are published from their own public GitHub repository, listed once in [`registry.json`](../registry.json):

1. Your extension needs: its `extension.json`, a `CHANGELOG.md`, a `Cargo.lock` if it has Rust code (CI builds with `--locked`), and a license.
2. Open a pull request that adds one entry:

   ```json
   "my-extension": {
     "repository": "https://github.com/you/my-extension"
   }
   ```

   Add `"path": "<folder>"` when `extension.json` is not at the root of the repository.
3. Once the pull request is reviewed and merged, the extension is listed: its versions come from your repository.

To publish a version, raise `version` in `extension.json`, add its section to `CHANGELOG.md`, commit, and push a tag `v<version>` (`v1.2.0`). Your repository's own workflow ([below](#publishing-as-soon-as-you-tag)) builds the tag and publishes it as a release of your repository, a minute later. Squadron reads `releases/latest/download/catalog.json` of every repository listed in `registry.json`, then the archive from the same release.

Before that workflow, and for Squadron versions that predate it, CI of this repository takes the newest tag of each listed repository every hour, builds it the same way, publishes the archive as a release of this repository and adds it to `index.json`. It keeps running; a tag your repository already released is built there too.

The workflow checks that `extension.json` has the registry's id and the tag's version, a `category` listed in `categories.json`, a valid `squadron` range, a range starting at 0.64.0 or later when `permissions.exec` has an object entry (an older Squadron would offer the extension, then refuse it at install), the rules of [Native programs](#native-programs), and a changelog section for the version, builds the Rust code and the native program, checks the archive against Squadron's limits (50 MB, 2,000 files, 200 MB unpacked), then fails the run with the reason when a check does not pass. Nothing is released then; fix the commit and move the tag, or push the next one.

The archive holds `extension.json`, the `.wasm` file, the `bin/<bin>-<platform>` builds of `native` and every file of the folder that is not Rust source (`src/`, `Cargo.toml`, `Cargo.lock`, `build.rs`, the same in the `native` crate). Squadron installs exactly what CI built from the tagged commit. Users get a notification and update in one click; a new command or host asks for their approval again.

`catalog.json` keeps the 10 newest versions of the extension under `versions`, newest first, so that a Squadron too old for the newest one still gets the newest it can run. The first release of a repository starts from the versions `index.json` already lists for its id.

### Publishing as soon as you tag

Copy [`examples/release-caller.yml`](../examples/release-caller.yml) to `.github/workflows/release.yml` in your extension's repository:

```yaml
name: Release

on:
  push:
    tags: ['v*']
  workflow_dispatch:
    inputs:
      tag:
        description: Existing tag to release
        required: true

jobs:
  release:
    permissions:
      contents: write
    uses: akki-team/squadron-extensions/.github/workflows/release.yml@main
```

No secret: the workflow publishes with the repository's own `GITHUB_TOKEN`, which `permissions: contents: write` allows. It replaces the `registry.yml` dispatch and the `SQUADRON_REGISTRY_TOKEN` secret, which you can delete.

Run it from the Actions tab with a `tag` to release a tag your repository already has without raising its version. Running it again for a tag already released replaces its two files.

The release holds `<id>-<version>.tar.gz` and `catalog.json`, and is marked latest. With a [native program](#native-programs), the release first holds `<id>-<version>-partial.tar.gz`, built without the two macOS programs, as soon as Linux and Windows are built; once macOS is built, `<id>-<version>.tar.gz` joins it with all six and `catalog.json` points to it. The partial archive stays, so that a Squadron that read the previous `catalog.json` still installs what it expects. Until then, your extension finds no program for `macos-x64` and `macos-arm64`: show the user a message for that case; a Mac that installs the version during that time keeps it until the next version. When macOS fails to build, the run fails and the version stays partial: fix the commit and push the next tag. When you push another tag before macOS is built, the earlier version stays partial so that the newer one remains the latest. An extension in a folder of a larger repository (`path` in `registry.json`, tags `<id>/v*`), like `hello` here, has no release of its own to read: it keeps going through the hourly run and `index.json`.

An extension hosted on GitLab or Bitbucket can't use that workflow, which runs on GitHub Actions only. Its own CI publishes the same two files, `<id>-<version>.tar.gz` and `catalog.json` (the shape of an `index.json` entry), at the URLs Squadron reads: `<repo>/-/releases/permalink/latest/downloads/catalog.json` on GitLab, `<repo>/downloads/catalog.json` on Bitbucket. The `archive` in `catalog.json` must sit under the repository: `<repo>/-/releases/<tag>/downloads/<file>` on GitLab (not a `/api/v4/.../packages/generic/...` URL), `<repo>/downloads/<file>` on Bitbucket. Users add it with **From a repository**; the official registry lists GitHub repositories only.

### Categories

[`categories.json`](../categories.json) lists the sections of Settings › Extensions, in display order, each with an id (lowercase letters, digits and dashes) and a translated name:

```json
{ "id": "forge", "name": { "en": "Forges", "fr": "Forges" } }
```

The registry copies it into `index.json` as `categories`, and gives every extension a `category`: the one in its `extension.json`, or the one derived from what it contributes. Squadron merges the `categories` of all its sources, the first source wins for an id, and adds `theme`, `forge` and `tools` at the end when a source leaves them out. To propose a new category, open a pull request that adds an entry to `categories.json`; once it is merged, extensions can declare it.

### Changelog

Squadron shows what changed in a version in **What's new**, on its update window, from a `CHANGELOG.md` next to `extension.json`.

```markdown
## 0.2.0 · 2026-11-10

- Options in Settings: what the panel lists, and ticket chips in messages.
- The `sprint` tool lists subtasks under their parent.

## 0.1.0 · 2026-11-02

- First version: the open sprint next to your agents.
```

- One `## <version> · <date>` section per published version, newest first. The version is the one of `extension.json`, the date is `YYYY-MM-DD`, the day you tag it.
- Under it, one `- ` line per change, written for the user: what they can do now, or what works differently. No commit hashes, no refactors, nothing they can't see. Inline code and links are fine; no images, HTML or deeper headings.
- At most 20 lines per version and 300 characters per line.
- English in `CHANGELOG.md`. A translation goes in `CHANGELOG.<language>.md` (`CHANGELOG.fr.md`), with the same sections; Squadron falls back on English for a version the translation lacks.
- The tagged commit needs the section of its version, with at least one line: CI refuses it otherwise.

CI copies the 20 newest sections into `index.json`, as `changelog: [{ "version", "date", "notes": { "en": [...], "fr": [...] } }]`. Squadron shows the versions between the one installed and the new one.

### Your own source

Users can add other sources than the official one, in **Settings › Extensions**, tab **All extensions**: the **Marketplaces** button adds a marketplace, **From a repository** adds a single extension. A source is the https URL of a GitHub, GitLab (gitlab.com or self-hosted, subgroups included) or Bitbucket repository, a GitHub `owner/repo`, or the https URL of a `.json` file (`registry.json`, `index.json` or `catalog.json`).

A marketplace is a repository organized like this one: on GitHub, fork it, enable GitHub Actions in the fork, empty `registry.json`, `rejected.json` (`{}`) and `index.json` (`{ "api": 1, "extensions": [] }`), and publish your extensions the same way. Squadron reads `registry.json` (or `index.json`) on the default branch, then the `catalog.json` of the latest release of each repository `registry.json` lists, except entries with `path`; a repository without one falls back to its `index.json` entry. Archives are downloaded only from the source's repository, or from the repository its `registry.json` lists for that id. Its extensions show as **Imported** and are not reviewed for Squadron; an extension updates only from the source it was installed from.
