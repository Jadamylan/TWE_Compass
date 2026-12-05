# TWE Compass

**The Workshop Edit · Less explaining. More building.**

TWE Compass is an adaptive learning companion that knows which website an attendee is on. Attendees enter the website they're on and describe what they want to do. Compass identifies the platform, gathers the page context it is allowed to see, and gives structured instructions one step at a time. It checks every instruction against the current page before highlighting anything.

Built for the Claude Community Build Day, December 5, 2026.

## Why I built this

I run The Workshop Edit, a series of hands-on AI building workshops. In every session the same thing happens: attendees aren't stuck on their idea, they're stuck on the dashboard. Which button creates the API key in Supabase? Which key is safe to paste into Lovable? Where does a `.env` file go? I spend the workshop walking the room answering the same navigation questions, and the people who are too shy to ask fall behind. Compass is the instructor-at-your-shoulder for those moments. It points at the real button, explains why, and refuses to let anyone paste a secret where it doesn't belong.

---

## Run it

Requires Node 20 or later.

```bash
npm install
npm start            # → http://localhost:5173
npm test             # engine tests, no browser needed
npm run smoke        # AI engine end-to-end check (needs the server running with a key)
npm run build:extension   # copy the engine into extension/ after changing public/src
```

Without credentials, Compass still works fully, using its vetted guides and keyword-based plans. To turn on the AI engine, which writes guidance for tasks and sites that have no vetted guide, set credentials on the **server** before starting it:

```bash
export ANTHROPIC_API_KEY=...        # server-side only; never in the browser
npm start
```

Optional settings: `COMPASS_MODEL` (default `claude-opus-5-5`), `COMPASS_EFFORT` (`low` / `medium` / `high`, default `medium`), `COMPASS_TIMEOUT_MS` (default `60000`; a slower call falls back to a keyword plan), `AI_PROVIDER` (`claude`; `openai` and `gemini` are interface stubs), and `PORT`.

## Demo script (5 minutes)

1. **Bring your own website.** Click *Get guidance* and pick **supabase.com**. Compass recognizes Supabase and shows the signals it used. Choose the example task *Connect Lovable to Supabase*, then click *Build my guide*.
2. **Flagship guide.** It matches the vetted *Connect a Lovable app to Supabase* guide, which runs across two adapters with separate Lovable and Supabase tabs. Walk through it:
   - The highlight follows the step.
   - "Take me there" when the step lives on a different page or tab.
   - A confirmation checkbox before granting OAuth access.
   - The publishable vs. secret key lesson. The secret key cannot be revealed.
   - Step 8 cannot be completed until the simulated Lovable page actually shows **Supabase connected**.
3. **Refresh the page.** Progress is still there.
4. **A different website, same engine.** Enter `platform.claude.com` with the task "Create an API key for my app". This uses a separate Anthropic adapter, and the "Add" step is locked until the key exists.
5. **A site with no adapter.** Enter `vercel.com` with the task "Add an environment variable". Compass says plainly that it cannot see the page, asks you to list what you see, and builds a plan with lower confidence and confirmation prompts.
6. **Safety.** Paste `sk-ant-api03-abcdefghijklmnopqrst` into the task box. Compass blocks it, clears it, and saves nothing.
7. **Instructor.** Open *Instructor*, then the *TWE-1205* workshop:
   - The share link and code.
   - The progress overview, stuck points, and common issues. These are **clearly labelled simulated data**.
   - *Preview* opens any guide exactly as attendees see it.
   - Create a new workshop, then join it at *Join workshop*.

## Architecture

```
public/src/
  adapters/          One module per website: domains, pages, page-from-URL, simulated UI, actions
    registry.js      Adapters + recognized platforms without adapters (Replit, GitHub, Vercel, Stripe…)
    lovable.js  supabase.js  aistudio.js  anthropic.js
  tutorials/         Guide content only (data), separate from components and from progress
  engine/
    detector.js      1. Platform detector (domain, path, title, headings) with honest status
    context.js       2. Page context collector: labels/roles only, never input values; sensitive marked
    interpreter.js   3. Task interpreter: maps intent to a vetted guide when it fits
    generator.js     4. Step generator (vetted → AI → keyword plan), target resolver, 7. troubleshooting
    safety.js        Secret detection/redaction, publishable-vs-secret reference (shared with server)
    store.js         6. Progress + workshops (localStorage); refuses to persist secret-shaped data
    glossary.js      Offline answers for "Ask about this step"
  ai/provider.js     Browser client for the AI layer (no keys in the browser); sends the workshop code
  views/             5. Guidance renderer, attendee + instructor screens
lib/compass-api.js   Provider-independent AI layer, workshop-code gate, rate limits (shared by both servers)
server.js            Local server: static files + lib/compass-api.js
api/*.js             Hosted server: the same handlers as Vercel functions (vercel.json)
extension/           Chrome side panel (Manifest V3)
  content.js         Page reader + highlight, injected only on sites the attendee activates
  sidepanel.*        Panel UI; runs the engine from extension/compass/ (copied by npm run build:extension)
  config.js          Default server address
tests/engine.test.js
```

## Chrome extension

The extension puts Compass in Chrome's side panel next to the real website. When the attendee clicks **Activate Compass on [site]**, Chrome asks permission for that one site. Compass then reads the names and roles of buttons, links, tabs and fields on the page, matches the current step to one of them, and outlines it on the page. It checks again every time the page changes. If the match is uncertain it asks "Is this the one?", and if the control isn't there it says so instead of guessing.

**Privacy.** The page reader never reads `.value`, and it skips the text of inputs, code blocks and anything that looks like a credential. It masks email addresses, and drops password fields and fields that look like they hold secrets. It sends only the page path (no query strings) to the panel. The AI receives labels and roles, never URLs. The extension has no host permissions at install time. It asks for each site separately, and the attendee can turn it off per site. Chrome's install prompt says the extension can "read your browsing history" because the `tabs` permission lets it see which site the current tab is on, so it can recognize the platform. That information isn't stored or sent anywhere.

**Load it (developer mode).** Run `npm run build:extension`. In Chrome, open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked**, and choose the `extension` folder. After any change to `public/src`, run the build again and click the reload icon on the extension. Attendees can follow the *Install the TWE Compass Chrome extension* guide.

**Test page.** With the server running, open `http://localhost:5173/extension-test.html`, activate Compass, and use **Settings → Copy page labels**. The list must include the buttons but none of these: the typed values, the fake `sb_secret_…` key, the password, or the email address.

**Tuning guides to real sites.** Guide targets come from the simulated adapters. On a real site, use **Copy page labels** on each page a guide visits, then update the `label` values in `public/src/tutorials/index.js` to match.

## Hosting (Vercel)

`vercel.json` serves `public/` as static files and `api/*.js` as functions, using the same handlers as the local server. Set these environment variables in the Vercel project:

- `ANTHROPIC_API_KEY`: your key, stored as a Vercel secret. Never commit it.
- `COMPASS_ACCESS_CODES`: comma-separated workshop codes, for example `TWE-1205`. **Always set this when hosting.** Without it, anyone who finds the address can spend your API credits.

AI requests then need a valid code, sent in the `x-compass-code` header by the web app and the extension. Each device is also limited to 20 guides and 60 questions per hour, per server instance. Also set a monthly spend limit in the Claude Console. After deploying, put the address in `extension/config.js` (`DEFAULT_API_BASE`), then check it with `COMPASS_URL=https://… COMPASS_CODE=TWE-1205 npm run smoke`.

**How guidance is chosen.**

1. If a vetted guide fits the platform and the task, Compass uses it.
2. Otherwise, if the AI engine is online, it sends Claude only the minimum context: the platform, the task, the page ids, and the labels and roles of controls that aren't sensitive. It gets back structured JSON following the spec's step schema, with output validated against a Zod schema.
3. Otherwise, it builds a keyword plan from the labels on the page, with low confidence and confirmation prompts.

**Matching steps to the page.** Each time the page changes (navigation, a tab switch, a state change), Compass reads the page context again and checks the current step's target:

- **Found with confidence:** highlight it.
- **Uncertain:** ask the attendee "Is this the control?" before highlighting.
- **On another page or tab:** say where the step happens, and offer "take me there".
- **Missing:** say so rather than highlight the wrong control.

**Adding a platform.** Write one adapter module (domains, pages, `pageFromPath`, and optionally `render` and `actions`), then register it in `registry.js`. Guides are plain data in `tutorials/`. The engine does not change.

## Credential safety

- Secret-shaped values are blocked in every input and cleared from the field. These include Anthropic, OpenAI, Stripe, Google, GitHub, Resend, Supabase secret keys, JWTs, database URLs with passwords, and private keys.
- The server redacts every request again before any model sees it, and never logs the values.
- `store.js` refuses to persist anything that looks like a credential.
- The context collector never reads `.value` and masks sensitive elements (password fields, secret keys).
- Every key in the simulated pages is fictional and masked. "Reveal secret" is disabled.
- Steps that grant permissions or create credentials require a confirmation checkbox. Verification steps unlock only when the page state shows the change.
- The AI system prompt treats page content and tasks as untrusted. It never asks for credentials, prefers OAuth and environment variables, and distinguishes publishable keys from secret keys.
- The server sends a Content Security Policy and other security headers, blocks path traversal, and limits request size.

## Implemented, simulated, future

| | Status |
|---|---|
| Attendee flow: bring your own website, task, detection, guidance, back/forward, completion, resume | **Implemented** |
| Progress kept across a refresh (localStorage) | **Implemented** |
| Guidance engine: detector, context collector, interpreter, generator, renderer, progress, troubleshooting | **Implemented** |
| Two adapters on one engine (four adapters: Lovable, Supabase, Google AI Studio, Anthropic Console) | **Implemented**; the interfaces are **simulated** |
| Flagship guide (Lovable to Supabase, 9 steps) and API-key guides for Anthropic and AI Studio | **Implemented** |
| Setup guides: *Add your API key to a project on your computer* (.env, Terminal, `npm start`, with troubleshooting for the common errors) and *Set up the Claude desktop app to build with API credits* (turn on Developer Mode, sign in with the Claude Console account to register the app, connect a single project folder) | **Implemented** as described-context guides (no simulated page). The desktop-app flow was confirmed by an instructor; it stays tagged **Draft** until the exact button names for sign-in and folder selection are captured |
| AI guidance via Claude with structured output and a provider-independent layer | **Implemented and verified end to end** on 2026-12-05 with `npm run smoke`: guides in 12–16 s, page-label targets matched exactly, no invented targets without context, clarifications in ~3 s, secrets redacted server-side |
| OpenAI and Gemini providers | **Future** (interface stubs) |
| Recognizing 17 more platforms (Replit, Cursor, GitHub, Vercel, Stripe…) | **Implemented** (identifies the platform; guidance from AI or a keyword plan with the attendee's description) |
| Instructor: workshops (create/edit/delete), share link and code, guide library, attendee preview | **Implemented** |
| Instructor analytics: completion, stuck points, issues | **Simulated** demo data, clearly labelled. Real activity on this device is listed separately |
| Chrome extension side panel: reads labels on the real page (per-site permission), outlines the target, re-checks on every page change, asks when unsure, "Take me there" across sites, verification from real page state with a labelled self-report fallback | **Implemented** (v0.2). Checked outside a browser: engine tests, module loading, manifest and icon validation, step matching against the test page's labels, server CORS for the panel, and the page reader's re-injection after an extension reload (run against a stubbed DOM). **A full run in real Chrome is pending.** Guide labels are not yet tuned to the live sites |
| Hosted AI (Vercel) with workshop codes and per-device rate limits | **Implemented**; local server and handlers tested. **Not yet deployed** |
| Screenshot upload | **Future** |
| Accounts, cross-device sync, real analytics (Supabase) | **Future** |
| Instructors writing their own step-by-step guides | **Future** (guides are data files today) |

## Next milestone

First, run the extension in real Chrome and deploy to Vercel. Then tune the guide labels on the real Supabase, Lovable, Claude Console and Google AI Studio pages using **Copy page labels**. After that come Supabase-backed accounts, workshops and progress sync, which would turn the simulated analytics into real ones and let instructors manage workshop codes without redeploying. The Chrome Web Store listing comes later.
