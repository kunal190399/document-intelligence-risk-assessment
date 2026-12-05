# Human-in-the-Loop Document Intelligence for Risk Assessment

Extract technical text with OCR, review explainable risk predictions, and update a Naive Bayes classifier through reviewer feedback.

![Project screenshot](media/risk.png)

[Watch the working demo](media/risk.webm)

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm start
```

Open http://127.0.0.1:4173. Set `PORT` to use a different port.

## How it works

Paste technical text or extract English text from a PNG or JPEG scan. Review each passage's risk label, model probability, and supporting words. Saving a correction adds a labeled passage to the model's training examples and reruns the assessment. Data is written locally and reloads on server restart. Scores are model probabilities from a small seeded vocabulary and have no empirical calibration.

Local records are stored in `.data/`. Set `ENGINEERING_DATA_DIR` to use another location.

## HTTP API

- `GET /api/samples` returns sample text.
- `POST /api/risk/ocr` accepts raw image bytes.
- `POST /api/risk` accepts JSON `{text}`.
- `POST /api/risk/feedback` accepts JSON `{text, label}` with a high, medium, or low label.

## Verify the browser workflow

```sh
npx playwright install chromium
npm run capture -- --verify
```

Run `npm run capture` to regenerate the screenshot and recording. The verification uses synthetic sample inputs.
