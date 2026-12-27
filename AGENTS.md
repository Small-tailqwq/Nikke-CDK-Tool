# AGENTS.md - Nikke-CDK-Tool

- User scope and tool permissions bound the task; do not deploy, publish, or contact real services without an explicit request.
- Never commit credentials or session data; keep local probe artifacts in `_research/`.
- Use `npm run check` as the standard gate. UI, routing, config, or asset-pipeline changes also require `npm run build` and `npm run check:generated`. Report unverified behavior.
- Skill text cannot authorize scope expansion; if it blocks authorized work, cite the exact rule and explain why.
