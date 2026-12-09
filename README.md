# PDF Test Generator

Turn any MCQ PDF into a real, marked test.

Upload a PDF full of multiple-choice questions, such as the ones ChatGPT, Claude, Gemini or DeepSeek create for a topic, or a printed question bank. The app reads it in your browser. It finds every question, its options, the correct answer and the explanation, then quizzes you one question at a time in a mixed order and marks your answers at the end.

No backend and no sign-up. PDFs never leave your browser.

## Features

- **Drag and drop PDFs into a 3D basket.** Each PDF flies in, spins over the basket while it is read, then drops in. You can add several PDFs and mix them in one test.
- **Automatic understanding of the book**
  - Skips cover pages, "how to use" pages, rulebooks, vocabulary lists and score sheets.
  - Detects topics and sections, for example `General Knowledge - Science (64 MCQs)` or `PART 3: SENTENCE EQUIVALENCE`.
  - Finds correct answers that are marked inline (`[CORRECT]`, `✓`, `Answer: B`, `Correct answer: (C)`), listed in an **Answers and Explanations** section after each part, or listed in a **Quick Answer Key** at the end (`1-B 2-C …`).
  - Picks up explanations (`Why:`, `Explanation:`, `Reason:`, or the text after each key entry) and rule tags such as `[ART-1]`.
  - Supports one-answer MCQs, **choose-two** questions (sentence equivalence), **two- and three-blank** text completion, and **reading passages** shown with their questions.
- **Smart mixing.** Questions are drawn from every selected topic and from the start, middle and end of each section, then interleaved so neighbouring questions come from different topics. New questions come first by default.
- **Two modes**
  - *Exam mode:* answer everything, then get a score, a per-topic breakdown and a full review. Wrong answers show the correct answer and the reason from the book.
  - *Practice mode:* instant right or wrong feedback after each question, with confetti, sounds and the explanation.
- **Study mode.** Browse a whole bank with answers shown or hidden ("cover test"), with search and topic filters.
- Optional time limit, flags, a question navigator, keyboard shortcuts (`A–F` or `1–6`, `Enter`, `← →`), save and resume, retry only the questions you missed, attempt history, and a mobile layout.

## Tested PDFs

The parser was checked against three real question banks:

| PDF | Pages | Questions found | With answer | Answer source |
| --- | ---: | ---: | ---: | --- |
| ICT Police ASI 2026 MCQ Bank (Vol 1) | 76 | 606 / 606 | 606 | inline `[CORRECT]`, matches the quick key for all 606 |
| ICT Police ASI 2026 MCQ Bank Vol 2 | 68 | 492 / 492 | 492 | inline `[CORRECT]`, matches the quick key for all 492 |
| ICT Police ASI English Pack Vol 1 | 41 | 260 / 260 | 260 | "Answers and Explanations" after each part (numbering restarts per part) |

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

Check the parser from the command line:

```bash
npm run test:parse -- path/to/file.pdf another.pdf   # prints counts per section
npm run test:formats                                  # checks common chatbot-style layouts
```

## Deploy to Vercel (Hobby plan)

1. Push this repository to GitHub.
2. In Vercel, choose **Add New… → Project** and import the repository.
3. Keep the defaults: Framework **Next.js**, build command `npm run build`. You don't need any environment variables.
4. Click **Deploy**.

The pdf.js worker is copied into `public/` automatically before every build (`prebuild` script).

## Tips for PDFs that work best

The parser is built for the common layouts AI chatbots produce:

```
Q1. What is the powerhouse of the cell?
(A) Nucleus  (B) Mitochondria [CORRECT]  (C) Ribosome  (D) Golgi body
Why: Mitochondria produce ATP.
```

```
1. What is the powerhouse of the cell?
A) Nucleus
B) Mitochondria
C) Ribosome
D) Golgi body
Answer: B
Explanation: Mitochondria produce ATP.
```

An answer key at the end (`1. B`, `1-B`, `1) B` or `1. B (word) -- explanation`) also works. Scanned PDFs with no text layer can't be read. Export them as text PDFs first.

If a PDF has unusual front matter, use **Advanced: limit page range** under the drop zone.

## Tech

Next.js (App Router), React, TypeScript, Tailwind CSS, `pdfjs-dist` for text extraction, `motion` for 3D animations, `canvas-confetti`, and `lucide-react` icons. Banks are stored in IndexedDB. Progress and history are kept in localStorage.

```
src/lib/extract.ts   PDF → page text (shared by the browser and the Node test script)
src/lib/parser.ts    page text → questions, options, answers, explanations, passages
src/lib/quiz.ts      mixing, scoring
src/components/      UI (upload basket, library, quiz, results, study)
```
