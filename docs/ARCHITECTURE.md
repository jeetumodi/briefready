# BriefReady — System Architecture

## 1. High-Level Data Flow
```text
[Client Text Paste]
        │
        ▼
[1. Hygiene & Rate Limit] ──► Caps at 10,000 chars; strips hidden Unicode; wraps in <client_request>
        │
        ▼
[2. L1: ISO 29148 Smell Scanner] ──► Deterministic local regex flags "modern", "simple", "ASAP", "quickly"
        │
        ▼
[3. L2: Structured LLM (temp=0)] ──► Gemini 2.5 Flash (Free) -> Groq Llama-3.3-70B (Fallback) + Zod Schema
        │
        ▼
[4. L3: Mechanical Span Verifier] ──► Normalized exact match (~37µs) -> Fuzzy (>=0.90) -> Downgrade misses
        │
        ▼
[5. Split-Pane Workspace] ──► Source Pane (highlights) | Audit | Confirmed-Only Brief | P1/P2 Questions
        │
        ▼
[6. Export / Optional Save] ──► One-click Copy (Markdown/Email) OR Save to Supabase (Auth + RLS)