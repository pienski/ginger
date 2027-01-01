<div align="center">

<img src="app/assets/new_favicon.png" alt="Ginger icon" width="96" height="96" />

# Ginger — Recipe Manager & Meal Planner

A modern, minimalist recipe manager and meal planner built for families and couples. Originally designed to replace a Notion-based recipe store, this app focuses on a clean cooking experience, smart scaling, and effortless recipe importing using AI.

</div>

---

## ✨ Key Features

### 🚀 Existing Functionalities
- **AI-Powered Recipe Import**: Paste free-text recipes from blogs, OCR results, or notes. The app uses LLMs to structure them into title, ingredients, and steps automatically.
- **Dynamic Portion Scaling**: Instantly scale ingredient amounts based on your desired serving size. The UI handles the math and rounds amounts for better readability.
- **Cook Mode**: Interactive "check-off" lists for both ingredients and direction steps to help you keep track while cooking.
- **Markdown Support & Export**: Use rich formatting in recipe notes and directions, and copy any recipe as clean Markdown with one click.
- **Responsive Design**: Optimized for desktop planning and one-handed mobile browsing in the kitchen.
- **Smart Tagging**: Organize recipes with a flexible tagging system and a color-coded UI.
- **Smart Recipe Search**: Instant results as you type, across titles, tags, ingredients, directions and notes. Works without Polish diacritics, copes with word endings and typos, matches common ingredients between Polish and English, and shows why each recipe was found. Combine with tag filters and sorting.
- **Image Uploads**: Direct integration with Vercel Blob for hosting your own food photos.
- **Families & Sharing**: Each family has its own private recipes, meal plan and notes, and can choose to share individual recipes with the other families.
- **Weekly Meal Planner**: A Monday–Sunday calendar (days × meal categories) for assigning a recipe — and how many servings you'll cook — to each day's meals. Navigate freely between weeks — past weeks double as your meal history, since assigning a meal *is* the record.
- **Smart Meal Suggestions**: When filling a slot, get ranked recipe suggestions that prioritize meals you haven't eaten recently while boosting your frequently-cooked favorites. Never-tried recipes surface too, and the picker filters to the slot's category with a "show all" toggle.
- **Grocery List Builder**: Pick a date range across your meal plan — even one spanning several weeks — then choose which planned meals (and how many servings of each) to shop for. The app scales the ingredients and uses an LLM to merge the same products from different recipes, even between Polish and English. You get a copy-pasteable Markdown checklist in Polish, with pantry staples (oils, spices, rice) listed separately.

### 🗺️ Roadmap (Upcoming)

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, TypeScript)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **Database**: [PostgreSQL](https://www.postgresql.org/) via [Neon](https://neon.tech/)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Authentication**: [NextAuth.js](https://next-auth.js.org/) (Credentials Provider, users stored in Postgres)
- **Photo Storage**: [Vercel Blob](https://vercel.com/docs/vercel-blob)
- **LLM Engine**: [DeepSeek API](https://platform.deepseek.com)

---

## 🏠 Self-Hosting Guide

Hosting your own instance of Ginger is straightforward, especially with Vercel and Neon.

### 1. Prerequisites
- A **GitHub** account.
- A **Vercel** account (Free tier is sufficient).
- A **Neon** account (for the Postgres database).
- A **DeepSeek API Key** (for recipe parsing and grocery lists).

### 2. Preparation
1.  **Fork this repository** to your own GitHub account.
2.  Generate a `NEXTAUTH_SECRET` (you can use `openssl rand -base64 32`).

### 3. Deploy to Vercel
1.  Create a **New Project** in Vercel and import your forked repository.
2.  **Provision a Database**:
    - Go to the **Storage** tab in your Vercel project.
    - Select **Connect Database** -> **Neon**.
    - This will automatically inject the `DATABASE_URL` into your environment variables.
3.  **Create a Blob Store**: in the same **Storage** tab, create a public **Blob** store and connect it to the project. This injects `BLOB_READ_WRITE_TOKEN`.
4.  **Configure Environment Variables**:
    Add the following in the Vercel project settings:
    - `DEEPSEEK_API_KEY`: Your DeepSeek API key.
    - `DEEPSEEK_MODEL`: Optional. The DeepSeek model used for recipe parsing and grocery lists (default: `deepseek-flash`).
    - `CATEGORIES`: A comma-separated list of tags to be prioritized as categories (e.g., `Breakfast,Dinner,Dessert`). These will always appear first in filters and suggestions.
    - `NEXTAUTH_SECRET`: The secret you generated.
    - `NEXTAUTH_URL`: Your production URL (e.g., `https://your-app.vercel.app`).

### 4. Initialize the Database
Once the project is deployed, you need to push the schema to your database:
```bash
# Run this locally after setting your DATABASE_URL in .env
npm install
npx drizzle-kit push
```

### 5. Create Your Family and Users
Create the first account from the command line and make it an admin:
```bash
npm run manage-users create-family "Smith Family" "Ginger"   # app name is optional; prints the family ID
npm run manage-users create-user jane@example.com Jane <familyId>   # asks for a password
npm run manage-users set-admin jane@example.com yes
```
Then log in and open **Settings → Manage users and invitations** to invite everyone else: each link lets people join one family and expires after 72 hours. Password reset links are created there too. The login page and the invalid-link page tell users to contact "Marcin"; change that name in `app/(auth)/`.

Run `npm run manage-users` to list all commands. Everyone in a family sees and edits the same recipes, meal plan and notes. The app name can be changed later in Settings.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
