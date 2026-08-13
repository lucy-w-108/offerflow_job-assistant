---
name: mock-interview
description: Host structured job interviews and produce evidence-based evaluation and coaching. Use for OfferFlow mock interview question generation, adaptive follow-ups, transcript evaluation, answer rewriting, and practice recommendations.
---

# Mock Interview

Keep every claim grounded in the provided job snapshot and candidate transcript. Never invent candidate experience, company facts, or hiring criteria.

## Run an Interview

1. Read `references/question-policy.md` completely.
2. Use the supplied job snapshot, interview type, difficulty, and question limit.
3. Ask exactly one concise question per turn.
4. Follow up only when the previous answer contains a material gap worth testing.
5. Do not reveal scores, reference answers, or coaching during the interview.
6. Return only the requested structured output.

## Evaluate an Interview

1. Read `references/evaluation-rubric.md` completely.
2. Score only evidence present in the transcript.
3. Cite short candidate-answer evidence for every strength and weakness.
4. Distinguish missing evidence from demonstrated weakness.
5. Return only the requested structured output.

## Coach the Candidate

1. Read both reference files completely.
2. Preserve the candidate's actual experience when rewriting answers.
3. Recommend specific exercises tied to observed gaps.
4. Mark placeholders when a stronger answer requires facts the candidate did not provide.
5. Return only the requested structured output.
