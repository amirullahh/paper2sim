# Paper2Sim

Paste a paper. Get a simulation you can argue with.

Live: https://paper2sim.deployhub.tech

Paper2Sim turns an arXiv paper into a small simulation that runs in the browser. Gemini reads the paper, extracts its equations, parameters and claims, and writes the model as code. You move the sliders, then type a hypothesis such as "Masks cut transmission by 45% from day 18". Gemini turns it into parameter changes, your browser runs both versions side by side, and Gemini judges the paper's claim from those numbers.

Four classic models open instantly: an SIR epidemic, predators and prey, a double pendulum and Schelling segregation.

## How it works

```
arXiv link ──► Worker ──► Gemini: read paper ──► Gemini: write simulation
                                                          │
   saved and shareable ◄── checks pass ◄── browser sandbox ◄──┐
                                 │ fail                       │
                                 └──► Gemini: repair (max 2) ─┘

hypothesis ──► Gemini: parameter changes ──► browser runs both versions ──► Gemini: verdict
```

- **Client:** React, Vite, TypeScript, Tailwind CSS, KaTeX
- **Server:** one Cloudflare Worker (Hono) with a D1 database
- **Gemini:** Interactions API with structured output. `gemini-helium` reads papers and writes code, `gemini-3.5-flash-lite` translates hypotheses and judges claims. If a model is busy or out of quota, the next one in the list takes over, and the trace in the app names the model that answered.

Gemini opens arXiv links itself, so the Worker stays within the free plan. Papers are not stored.

## Checks

A compiled simulation is published only after it passes these checks in the browser:

| Check | Passes when |
|---|---|
| Contract | Every required function exists |
| Finite | No NaN or infinity, every metric is present, and one run takes at most a second |
| Deterministic | Two runs with the same inputs match |
| Range | Every slider extreme runs, and at least one changes a result |
| Science | Conservation laws or known results hold, such as S + I + R = 1 |
| Reference | A number reported in the paper is reproduced. This one never blocks; a mismatch is shown |

A saved simulation opens with the report from its compile, so visitors do not wait for the checks again.

**Known limits.** For compiled papers, Gemini also writes the science check. It catches numerical errors, not a misread paper, so compare the equations and quotes with the source. Verdicts apply to the simplified model, not to the real world.

## Sandbox

Generated code runs in an `<iframe sandbox="allow-scripts">`, inside a Web Worker, with a content security policy that blocks all network access. A watchdog stops code that hangs. The frame has its own origin, so it cannot reach the page, cookies or storage.

## Run it locally

You need Node 24 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .dev.vars.example .dev.vars   # add GEMINI_API_KEY and a random IP_SALT
npm run db:local
npm run dev:api                  # API on port 8787
npm run dev                      # app on port 5173, in a second terminal
```

`npm run check` runs the type checker and the tests. They need no API key.

## Deploy your own

1. `npx wrangler d1 create paper2sim-db`, then put the ID and your domain in `wrangler.jsonc`.
2. `npm run db:remote`
3. `npx wrangler secret put GEMINI_API_KEY` and `npx wrangler secret put IP_SALT`
4. `npm run deploy`

On the Gemini free tier, `gemini-helium` answers only about 20 requests a day. After that the smaller models do the work, with simpler results.

Daily limits per visitor and in total are set in `wrangler.jsonc`. PDF upload is off by default, because encoding a PDF exceeds the CPU time of the Workers Free plan. Set `UPLOADS` to `on` with a paid plan.

## License

MIT. Paper2Sim is an educational tool and gives no medical or public-health advice. Thank you to arXiv for use of its open access interoperability.
