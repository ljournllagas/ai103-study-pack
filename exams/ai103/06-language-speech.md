# 06 — Text analysis and speech (10–15%)

**Covers blueprint §4.1 – 4.2.** Microsoft source: [What is Azure Speech?](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/overview)

The recurring question in this domain is **"LLM prompt or Foundry Tool?"** Get that decision right and most of the domain follows.

---

## 1. The core decision

| Task shape | Choose | Reason |
|---|---|---|
| Standard, repeatable, auditable (PII redaction, language ID, sentiment at scale) | **Foundry Tool** | deterministic, cheap, fast, per-task contract |
| Flexible schema, nuance, tone, several analyses in one call, domain reasoning | **LLM** | one prompt replaces five APIs |
| Task where the output feeds code | **LLM with structured outputs** *or* a Tool with a fixed schema | shape must be guaranteed |
| Translation of product strings at scale | **Azure Translator** | coverage, glossary, determinism |
| Translation + rewriting + tone in one step | **LLM flow** | the tool cannot rewrite |
| Speech in an agent | **Speech / Voice Live** | purpose-built, streaming, low latency |

> Rule of thumb: if the requirement can be expressed as *"for each item, label it X"*, use a tool. If it is *"read this and tell me what matters"*, use an LLM.

---

## 2. Language model text analysis

### What the exam asks you to produce

| Output | Prompting technique |
|---|---|
| Entities | ask for typed entities + spans, or use **Azure Language NER** for a fixed taxonomy |
| Topics | a short list with evidence, or key-phrase extraction |
| Summary | constrain length and audience ("3 bullets for an executive") |
| **Structured JSON** | **structured outputs with a strict JSON schema** — not "please return JSON" |
| Sentiment / tone | tone is not sentiment: ask for *tone* explicitly (formal, urgent, apologetic) |
| Safety issues | LLM judgement for nuance; **Content Safety** for a consistent, auditable threshold |
| Sensitive content | **Azure Language PII detection/redaction**, not an LLM, when compliance matters |
| Domain extraction (drug names, clause types, part numbers) | few-shot examples + schema, then **custom NER** or fine-tuning if volume justifies it |

### Structured output, done properly

```python
text={"format": {"type": "json_schema", "name": "ticket",
                 "schema": {"type": "object",
                            "properties": {"category": {"type": "string",
                                                        "enum": ["billing","outage","other"]},
                                           "urgency":  {"type": "integer"},
                                           "summary":  {"type": "string"}},
                            "required": ["category","urgency","summary"],
                            "additionalProperties": False},
                 "strict": True}}
```

Low temperature for extraction. Validate on your side — a schema guarantees **shape**, not **truth**.

### Azure Language in Foundry Tools

Language detection · named entity recognition (NER) · **PII detection and redaction** · key phrase extraction · sentiment analysis with **opinion mining** · summarisation (extractive and abstractive) · **custom NER** · **custom text classification** · conversational language understanding (CLU) · question answering.

Choose a fixed tool over an LLM whenever the answer must be **consistent across runs** or **auditable** — a regulator will not accept "the model felt like it".

### Customising for a domain

1. System prompt with glossary, rules, and refusal conditions.
2. Few-shot examples of the exact output you want.
3. A JSON schema for the output.
4. **Custom NER / custom classification** if the taxonomy is fixed and labelled data exists.
5. **Fine-tuning** only if prompts + schemas cannot hold quality, and you have hundreds of examples.

---

## 3. Translation

| Need | Service | Notes |
|---|---|---|
| Translate strings in real time, possibly many target languages in one call | **Azure Translator — text translation** | synchronous; NMT is billed per character |
| Translate whole documents, **preserve formatting** | **Translator — document translation** | **asynchronous**, source/target in **Blob Storage**, supports glossaries, managed identity |
| Company terminology must be respected | **glossary** (inline) or **Custom Translator** | train on parallel documents for a custom model |
| Tone, style, cultural adaptation, summarise-while-translating | **LLM-powered translation flow** (or Translator's own LLM option, below) | slower, costlier, better at nuance; summarising still needs a flow |
| Formal/informal/neutral variants or gender-specific output **inside Translator** | **Translator 2026-06-06 with an LLM deployment** | needs a Foundry resource; billed by tokens (NMT is billed by characters); LLM requests max 50 elements of 5,000 characters |
| Translate speech | **Speech translation** (speech→speech or speech→text) or STT → Translator → TTS | see below |

**Translator text translation, API 2026-06-06 (GA).** Breaking changes versus v3.0 (the request array is `inputs`, the response array `value`), so test before migrating. A request chooses **NMT** or an **LLM deployment**; the LLM option adds **tone** (formal, informal, neutral) and gender controls and **adaptive custom translation** (up to five reference translations, or an adaptive dataset index ID). Operations: **Languages** (no authentication), **Translate**, **Transliterate** (script conversion). Reserve the LLM for adaptive or tone needs and keep high-volume baseline traffic on NMT. The Translator **container** covers disconnected scenarios. Errors: 401 key, **403 valid credentials but unsupported operation/configuration**, 429 quota, 400 payload or language.

> **Trap:** "translate 400 Word documents and keep the layout" is **document translation**, not a loop of text-translation calls. The async + Blob + glossary detail is the tell.

---

## 4. Speech

### Speech to text — five modes, five triggers

| Mode | Trigger | API surface |
|---|---|---|
| **Real-time transcription** | live microphone, streaming, interim results | Speech SDK / streaming API |
| **Fast transcription** | pre-recorded **file**, synchronous, fast turnaround | fast transcription endpoint |
| ↳ **LLM-powered mode** | "best quality", "translate the audio too", "prompt-tune the output" | `transcribe` or **`translate`** on the fast-transcription endpoint (Azure LLM Speech) |
| **Batch transcription** | huge volumes, asynchronous, hours of audio | REST batch API |
| **Custom speech model** | domain jargon, accents, noise, own vocabulary | trained model, then used by the above |

**Accuracy troubleshooting ladder** — this order is examinable:

1. **Phrase list / custom vocabulary** — no training, instant, fixes product names and acronyms.
2. **Custom speech model** (acoustic / language / pronunciation data) — when accents, noise, or vocabulary still fail.
3. Better audio (microphone, sample rate, noise suppression) — often the real fix.

### Text to speech

- **Neural voices** — natural, out of the box.
- **SSML** controls **pronunciation, pauses, rate, pitch, volume, and speaking style**. If a question mentions any of those, the answer is SSML.
- **SSML rules the exam can ask:** at least one `voice` element in every `speak`; `mstts:backgroundaudio` (loop, fade in and out) goes **in front of all voice elements**; an `mstts:express-as` with a missing or invalid style is **ignored** (neutral speech, no error); unsupported `prosody` values (pitch of 1 MHz, volume 120) are **limited or substituted**; an `audio` element's file must be on an **internet-accessible HTTPS endpoint with a trusted certificate**; a requested output duration is **at most 300 s and within 0.5 to 2 times the original** (outside that it is clamped), and changing it again needs a **new voice element**.
- **Visemes** (the visual description of a phoneme): `mstts:viseme` with `redlips_front` (viseme ID and audio offset; en-US neural voices only) or `FacialExpression` (blend shapes; en-US and zh-CN).
- **Custom neural voice** — a brand voice; **limited access**, requires approval and responsible-AI review.
- **Avatar** — talking-head video, async or real-time.
- **Pronunciation assessment** — scoring a learner's speech (accuracy, fluency, completeness, prosody).

### Speech as an agent modality

| Architecture | Flow | Trade-off |
|---|---|---|
| **Native speech-to-speech** | caller audio → realtime model → spoken response | lowest latency, most natural; fewer text-model/voice choices |
| **Cascaded** | STT → text model → TTS | broad model and voice choice, explicit control of transcription/phrase lists/turn detection; each hop adds latency |

- **Voice Live** is the managed real-time layer: WebSocket, turn detection, barge-in, interruption handling, avatars, telephony channels.
- **Voice-based prompt agents** in Foundry use Voice Live under the hood; you configure model, instructions, audio, tools, and connect over a real-time WebSocket.
- **Barge-in** = the user interrupts; requires echo cancellation and turn detection. If a scenario says "the caller talks over the agent and the agent must stop", that is barge-in.
- **Turn detection** decides when the user has finished. Too aggressive → cuts people off; too lax → dead air.

### Reasoning over audio

- Multimodal/audio-input models can reason directly over audio (tone, background noise, speaker affect) — use when *how* something was said matters.
- When you need **structured facts** from a recording (KPI extraction from calls), use a **Content Understanding audio analyzer**: transcript + schema fields + confidence.
- When you need the **transcript only**, use speech to text.

### Speech translation

| Need | Answer |
|---|---|
| Live speech in language A → speech in language B | **Speech translation** (speech-to-speech) |
| Recorded audio → text in another language | **Azure LLM Speech `translate`** on fast transcription (single step), or STT → Translator |
| Subtitles/captions in another language | STT → Translator → caption output |
| Translated audio with your brand voice | STT → Translator → TTS with a custom voice |

> **Correcting a common community claim:** it is **not** true that "audio → text in another language is impossible in one step". Azure LLM Speech on the fast-transcription endpoint exposes a `translate` operation, and Speech translation supports speech→speech and speech→text. See `10-source-conflicts.md`.

---

## 5. Speech decisions in one page

Use this when a speech stem gives you a constraint and you need the service, not the theory.

| Constraint in the stem | Choose | Why |
|---|---|---|
| Live microphone, agent must reply in under a second | **Voice Live** (native speech-to-speech) | One real-time WebSocket, turn detection and barge-in built in |
| Live microphone, but you need your own text model, phrase list or explicit transcript control | **Cascaded STT -> text model -> TTS** | You own each hop; latency is higher but control is explicit |
| Short uploaded file, synchronous result | **Fast transcription** | One request, result returned directly |
| Thousands of stored recordings, hours long | **Batch transcription** | Asynchronous job, handles volume and long audio |
| Domain words are misrecognised ("Contoso", part numbers) | **Phrase list first** | Free, immediate, no training; use a custom model only if that is not enough |
| Accent/noise still poor after a phrase list | **Custom speech** | Train an acoustic/language model on your audio and transcripts, then deploy an endpoint |
| Need transcript + structured fields + confidence | **Content Understanding audio analyzer** | Returns schema fields with confidence, not just text |
| Need emotion, tone or background noise | **Multimodal audio input** | The model reasons over *how* it was said; a transcript loses that |
| Need speech in another language | **Speech translation** for live speech; LLM Speech `translate` or STT -> Translator for recordings | One step or two, depending on the input |
| Need a different pace, pitch, pause or pronunciation | **SSML** | `prosody`, `break`, `say-as`, `phoneme`; a new voice is not the fix |
| Need a brand voice or avatar | **Custom neural voice / avatar** | Limited access and extra training/hosting cost |

**Custom speech lifecycle, in order:** collect audio plus exact transcripts -> upload to the custom-speech project's storage -> create/train the model -> test with a held-out set -> deploy an endpoint -> point the app at that endpoint. A base model expires two years after the quarter Microsoft created it; a deployed custom endpoint does not disappear just because the base model expires, but requests for an expired base model fail with a 4xx. The custom-speech project ID is not the Foundry project ID.

**Voice Live checklist:** WebSocket connection from your backend (never expose the key in the browser), model + instructions + voice, turn detection tuned so pauses are not cut off, echo cancellation so the agent does not hear itself, barge-in so the caller can interrupt, and an avatar only if the scenario asks for a visual identity. Voice Live is billed by the model you choose, not by a separate "tier".

**Three traps that decide answers:**
1. "Least effort" almost always means **phrase list** before custom speech, **prebuilt** before custom, **Translator** before a translated fine-tune.
2. If the stem says "the caller interrupts", the answer involves **barge-in / echo cancellation / turn detection**, not a better microphone.
3. If the stem says "extract fields from calls", the answer is **Content Understanding audio**, not plain transcription and not a chat model reading a transcript.

---

## 6. Traps in this domain

1. **Tone ≠ sentiment.** Sentiment is positive/negative/neutral; tone is formal/casual/urgent/apologetic.
2. **PII redaction belongs to Azure Language**, not to a clever prompt, when compliance is involved.
3. **Document translation is asynchronous** and uses Blob Storage. Text translation is synchronous.
4. **Phrase list before custom model.** It is free and instant; the exam rewards the least-effort fix.
5. **Custom neural voice is limited access** — if an option requires "approval" that may be exactly why it is correct *or* why it is wrong, depending on whether the question allows a gated feature.
6. **SSML is the answer for pronunciation/pause/rate/pitch/style.** Not "a different voice".
7. **Voice Live is the low-latency answer**; STT→LLM→TTS is the flexible one.
8. **Batch transcription is asynchronous** and for large volumes; fast transcription is for single files.
9. **LLM translation is for nuance**; Translator is for scale and determinism.
10. Multimodal audio understanding is for *paralinguistic* information (emotion, environment), not for getting a transcript.
