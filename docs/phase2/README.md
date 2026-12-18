# Phase 2 report drafts

Drafts of every section of the Phase 1 document that changes, plus the new
chapters, written from the code as built (v1.0.0). They follow the Phase 1
document's structure and table formats so they can be pasted into the report
template and then edited.

| File | Replaces / adds in the report |
|---|---|
| [01-front-matter.md](01-front-matter.md) | Abstract, Technologies Used, 1.3 Objectives, 1.5.3 stack and its justification |
| [02-requirements.md](02-requirements.md) | FR-04, FR-05, FR-07 rewritten; new FR-15 to FR-19; requirement summary rows |
| [03-diagrams.md](03-diagrams.md) | Architecture, component, deployment, class (game systems) and state (attack lifecycle) diagrams as Mermaid source |
| [04-implementation.md](04-implementation.md) | Implementation chapter |
| [05-testing.md](05-testing.md) | Testing chapter: unit, integration, end-to-end, device and performance |
| [06-evaluation.md](06-evaluation.md) | Evaluation chapter: study method and result tables |
| [appendix-a-assets.md](appendix-a-assets.md) | Appendix: asset credits |
| [appendix-b-ai-prompts.md](appendix-b-ai-prompts.md) | Appendix: AI prompt templates |
| [appendix-c-scenario-schema.md](appendix-c-scenario-schema.md) | Appendix: scenario schema |
| [appendix-d-quiz.md](appendix-d-quiz.md) | Appendix: study questionnaire |

**Rendering the diagrams:** paste each Mermaid block into https://mermaid.live
(or the Mermaid plug-in of draw.io) and export PNG/SVG at 2× for the report.

## What the team still has to write or check by hand

Every place that needs real data or a human judgement is marked **TODO** in the
drafts. In short:

1. **Study results** (06-evaluation.md): run the study with real participants
   (target n ≥ 30), then copy the numbers from *Admin → Study* and the CSV.
   Nothing in the results tables may be invented.
2. **Device and performance numbers** (05-testing.md): fps on the test phone and
   on a desktop for each scene, from the in-game counter (`?fps=1`).
3. **Use-case chapter (3.x)**: the use cases for the new FRs (move/look, play an
   encounter, buy an upgrade, review AI variants, take the study) are not
   drafted here; write them in the Phase 1 use-case format.
4. **Existing solutions (1.4)** and references: unchanged, but check the links.
5. **Screenshots** for every figure: capture from the deployed build.
6. Supervisor review of the rewritten FRs' priorities and sources.
7. Ethics: confirm with the supervisor whether the study needs a signed
   consent form or department approval in addition to the in-app consent.
