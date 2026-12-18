# Chapter 7 (draft): Evaluation

The SRS promises a *measurable* improvement in cybersecurity awareness. This
chapter reports a within-subjects pre-test / post-test study run inside the
game. **Every number in 7.4 must come from Admin → Study and its CSV export
after the study has been run. Do not fill them in by estimate.**

## 7.1 Research question and hypotheses

- **RQ:** Does a 30-minute CyberCity session improve players' ability to
  recognise and respond to everyday cyber attacks?
- **H0:** The mean post-test score equals the mean pre-test score.
- **H1:** The mean post-test score differs from the mean pre-test score
  (two-tailed, α = 0.05).

## 7.2 Method

| Item | Design |
|---|---|
| Design | Within-subjects, pre-test → intervention → post-test |
| Participants | New accounts that have not finished any attack; **TODO: who was recruited (e.g. BS students of the department), how, n, age range** |
| Consent | In-app consent screen before the first play: purpose, data stored, anonymised export, voluntary, withdrawal at any time from the profile (`CONSENT_VERSION 2026-12`). **TODO: department approval if required** |
| Instrument | 15 multiple-choice questions (`server/content/studyQuiz.js`, Appendix D), one per topic: phishing ×2, smishing, vishing, passwords, MFA fatigue, QR codes, skimmers, public Wi-Fi, ransomware, removable media, deepfakes, fake updates, oversharing, ICS segmentation. Four options each, one correct |
| Administration | Same 15 questions both times, in a random order per player and test with shuffled options; never shown during gameplay; answers revealed only after the post-test |
| Intervention | Free play of CyberCity; the post-test unlocks after ≥ 30 minutes **and** ≥ 3 finished attacks since the pre-test (checked on the server) |
| Scoring | Server-side; 1 point per correct answer (0–15) |
| Analysis | Mean, median, SD per test; paired t-test on (post − pre); effect size Cohen's d_z = mean difference / SD of differences; per-question correct rates. Computed on the server (`services/stats.js`, unit-tested against t-tables) and reproducible from the CSV |
| Data protection | Stored in `studyResults/{uid}` (server-only by Firestore rules); exports use codes P001…, dates without times, no names, e-mails or ids; withdrawn participants are excluded everywhere |

**Threats to validity** (discuss in the report): practice effect from repeating
the same questions (mitigated by order shuffling and no feedback before the
post-test); no control group; self-selected participants; the short interval
measures immediate, not long-term, retention.

## 7.3 Procedure

1. Participant registers and opens CyberCity; the consent screen appears.
2. After agreeing, the pre-test (about 5 minutes).
3. Free play; the dashboard shows progress towards the post-test.
4. Post-test; then the participant sees both scores and the correct answers.
5. The researcher exports the CSV from *Admin → Study → Export CSV*.

## 7.4 Results — TODO (from Admin → Study)

**Table 7.1 Participation**

| Offered | Agreed | Declined | Withdrew | Took pre-test | Completed both (n) |
|---|---|---|---|---|---|
| | | | | | |

**Table 7.2 Scores (out of 15)**

| | n | Mean | Median | SD | Min | Max |
|---|---|---|---|---|---|---|
| Pre-test | | | | | | |
| Post-test | | | | | | |
| Improvement | | | | | | |

**Table 7.3 Paired t-test**

| Mean difference | SD of differences | t | df | p (two-tailed) | Cohen's d_z | Significant at 0.05 |
|---|---|---|---|---|---|---|
| | | | | | | |

The admin page also prints a one-sentence result, e.g. "Post-test scores were
higher by … points on average (paired t(…) = …, p = …, Cohen's d_z = …)".

**Table 7.4 Correct answers per question (paired participants)**

| Question | Topic | Pre % | Post % | Change |
|---|---|---|---|---|
| q01 | phishing | | | |
| q02 | phishing | | | |
| q03 | smishing | | | |
| q04 | vishing | | | |
| q05 | passwords | | | |
| q06 | mfa | | | |
| q07 | qr | | | |
| q08 | skimmer | | | |
| q09 | wifi | | | |
| q10 | ransomware | | | |
| q11 | malware | | | |
| q12 | deepfake | | | |
| q13 | updates | | | |
| q14 | privacy | | | |
| q15 | ics | | | |

**Figure 7.1:** screenshot of the per-question chart on *Admin → Study*.

## 7.5 Gameplay analytics (supporting evidence)

From *Admin → Analytics* for the study period: success rate by attack type, time
to detect, most-missed red flags. **TODO:** two or three observations, e.g.
which attack types players found hardest, compared with the per-question gains.

## 7.6 Discussion — TODO

Interpret the effect size (≈0.2 small, 0.5 medium, 0.8 large), relate the
largest per-question gains to the scenarios that teach them, and state the
limitations above.
