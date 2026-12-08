🔎 Echo Vault

An AI-powered multiplayer mystery and social deduction game built for Telegram.

Echo Vault transforms a Telegram group into an interactive crime investigation experience. Players work together, investigate mysterious cases, collect evidence, interrogate AI-powered witnesses, and attempt to uncover the truth before the case concludes.

✨ Features

- Multiplayer Investigations: Join investigation sessions with other players.
- AI-Generated Cases: Experience dynamically generated mystery scenarios.
- Specialized Roles: Take on investigative roles such as Digital Forensics, Medical Examiner, and Financial Crimes.
- Private Evidence: Receive individual clues and information.
- AI Witness Interrogation: Question AI-powered witnesses and investigate their statements.
- Accusation & Voting: Evaluate evidence and identify the suspected culprit.
- Progression System: Earn XP, unlock achievements, and climb the rankings.
- Leaderboards: Compare your investigation performance with other players.

🛠️ Technology Stack

- Node.js
- TypeScript
- Telegram Bot API
- grammY
- Supabase / PostgreSQL
- Drizzle ORM
- Google Gemini API

🏗️ Architecture

The project is organized into modular components:

- "bot/" — Telegram bot interactions and game commands.
- "services/" — Core game logic and AI-powered functionality.
- "repositories/" — Data access and persistence.
- "database/" — Database client, schema, and migrations.
- "api/" — Backend API and server functionality.
- "scheduler/" — Scheduled game operations.
- "validators/" — Input validation.
- "utils/" — Shared utilities.

⚙️ Configuration

Create a ".env" file in the project root and configure the environment variables required by the application.

Typical configuration includes:

- "DATABASE_URL"
- "TELEGRAM_BOT_TOKEN"
- "TELEGRAM_WEBHOOK_URL"
- "SUPABASE_URL"
- "SUPABASE_SERVICE_KEY"
- "GEMINI_API_KEY"

Never commit real credentials or secret keys.

🚀 Getting Started

1. Clone the repository.
2. Install the dependencies using the package manager selected by the project.
3. Configure the required environment variables.
4. Run the project using the available scripts in "package.json".

Refer to the project configuration and scripts for the exact commands.

🎯 Project Goal

Echo Vault explores the combination of artificial intelligence, multiplayer interaction, game mechanics, and backend engineering to create an engaging investigative experience.

---

Built with curiosity, code, and a little mystery.
