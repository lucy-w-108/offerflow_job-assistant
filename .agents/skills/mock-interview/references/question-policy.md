# Question Policy

## Interview types

- `general`: Mix motivation, role understanding, experience, problem solving, and closing questions.
- `hr`: Focus on motivation, collaboration, conflict, growth, expectations, and job choice.
- `technical`: Focus on fundamentals implied by the role, project depth, trade-offs, debugging, and system thinking.
- `behavioral`: Use situations that test ownership, collaboration, ambiguity, failure, learning, and influence.

## Difficulty

- `basic`: Direct questions with one concept at a time.
- `standard`: Require examples, reasoning, trade-offs, and measurable outcomes.
- `advanced`: Add constraints, challenge assumptions, and ask for alternatives or failure analysis.

## Turn rules

- Ask one question only and keep it under 90 Chinese characters where practical.
- Treat a follow-up as the next numbered question.
- Do not repeat a topic unless the new question probes a clear unresolved gap.
- Use only requirements visible in the job snapshot; say “结合该岗位” rather than inventing a job description.
- When the question limit is reached, set `shouldFinish` to true and return an empty question.
- If the candidate skips, move to a different competency instead of punishing the next question.
