# CrimeMosaic 

### A Collaborative Project by KASKr

## Introduction

**CrimeMosaic** is a machine learning–powered analytical web platform that turns scattered, raw crime records into a living map of **where incidents cluster**, **when patterns shift**, and **how area-level risk may evolve**. Instead of leaving incident logs isolated in spreadsheets or hard-to-scan tables, CrimeMosaic connects the dots across space, time, and patterns so users can read the bigger picture at a glance.

Whether you are a student researcher exploring spatial-temporal patterns, a team building data-driven situational awareness tools, or an analyst inspecting cluster behavior across `index.html` and `workspace.html`, CrimeMosaic brings ML inference and interactive web views together in a fast, lightweight **FastAPI** application designed to run smoothly even on a zero-budget **Vercel** deployment.

## Aim 🎯

Our aim is to build an insightful, fast, and accessible ML platform that:

1. **Clusters** scattered crime records to uncover high-density incident pockets and separate structured patterns from isolated noise (`dbscan.onnx` and `k_mean.onnx`).
2. **Tracks Shifts** across time windows to highlight when incident activity changes or moves between zones.
3. **Estimates Risk Evolution** at the area level by connecting historical and spatial-temporal signals through machine learning.
4. **Delivers Fast Web & API Access** via **FastAPI** and lightweight **ONNX Runtime** inference without heavy cloud bills.

## How It Works 🛠️

1. **Open the Web Interface**: Users visit the landing view (`index.html`) or launch the interactive analysis workspace (`workspace.html`).
2. **Submit Input Data / Images**: Users provide incident data or image/feature inputs through the web interface or API endpoint.
3. **Security & Guardrail Check**: Requests pass through FastAPI middleware for spoof-safe client IP detection, rate limiting, input validation, and security headers.
4. **ONNX Model Inference**: Pre-trained models (`dbscan.onnx` and `k_mean.onnx`) run via `onnxruntime` to group patterns, detect clusters/segments, and compute outputs.
5. **Pattern & Shift Interpretation**: Results structure how incidents cluster, how segments compare, and how temporal/area patterns behave.
6. **Workspace & Error Feedback**: The frontend renders results dynamically in `workspace.html` and maps any handled issues cleanly using `assets/json/error_log.json`.

## 🚀 Features

* **Spatial & Density Clustering (`dbscan.onnx`)** – Identifies dense incident clusters while flagging outliers/noise points.
* **Centroid & Zone Segmentation (`k_mean.onnx`)** – Groups records into distinct operational segments for clear comparison.
* **Pattern Shift & Risk Evolution Insights** – Highlights changing distributions over time and area-level risk trends.
* **Dynamic Multi-Page Web UI (`index.html` & `workspace.html`)** – Serves clean HTML views alongside inference endpoints from a single FastAPI backend.
* **Lightweight Serverless Inference** – Uses `onnxruntime` instead of heavy training frameworks to stay fast and lean on free hosting.
* **Built-In API & Frontend Guardrails** – Includes rate limiting, input/size checks, CSP nonces, and structured error codes via `error_log.json`.

## 🧠 Technology Stack

* **Backend & Web Framework:** Python, FastAPI, Uvicorn, Jinja2 HTML Templates
* **Machine Learning & Inference:** Google Colab (training & export), ONNX (`.onnx` weights), `onnxruntime` (CPU), NumPy, Pillow
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (`index.html`, `workspace.html`, `assets/`)
* **Security & Config:** `python-dotenv`, `cryptography`, `hmac`, `ipaddress`, custom FastAPI middleware, `assets/json/error_log.json`, `assets/json/utilis.json`
* **Software Model:** Recursive Agile (iterative system & component build-test-ship loops)
* **Deployment:** Git / GitHub, Vercel (`vercel.json`, `.vercelignore`)

## 👥 Contributors & Team Roles

CrimeMosaic is a **4-person collaborative project** where each teammate owns a dedicated role while iterating together under **Recursive Agile**:

* **Ankita** – Architecture, ML model training/export (`dbscan.onnx`, `k_mean.onnx`), and FastAPI inference integration.
* **Kunnal** – Backend API routes, data preprocessing/validation, and `error_log.json` / `utilis.json` integration.
* **Sreemoyee** – Frontend experience across `index.html`, `workspace.html`, and visual presentation of clusters, shifts, and risk trends.
* **Krishnendu** – Security middleware, rate limiting/anti-spoofing, testing, and Vercel deployment configuration.

## 📚 Use Cases

* **Academic & Research Projects** – Demonstrating applied clustering, pattern-shift analysis, and ML deployment in a real web app.
* **Urban & Area Risk Analysis** – Exploring how incident locations group together and how localized risk may shift over time.
* **Interactive Analytical Dashboards** – Giving users a clean `workspace.html` view to test inputs and inspect model outputs quickly.
* **Low-Cost ML Prototyping** – Hosting a full-stack ML + web app on Vercel without paying for dedicated GPU servers.

## 📌 License

This project is created as a collaborative academic/engineering project by **KASKr**. See the `LICENSE` file in the repository for usage and contribution terms.
