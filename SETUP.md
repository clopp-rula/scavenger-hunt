# 📸 EPD Scavenger Hunt Slack Bot — Setup Guide

## What This Does

- `/hunt` — Opens a form to pick a hunt item, add a caption, then upload a photo via DM
- Every approved photo instantly posts to `#offsite-annual-epd-scavenger-hunt` with the submitter's name and caption
- Each photo = 1 raffle ticket (max 1 per hunt item per person = max 25 tickets)
- `/hunt-status` — Shows your tickets + remaining items (private, only you see it)
- `/hunt-leaderboard` — Posts the public ticket leaderboard
- `/hunt-help` — How to play instructions
- `/draw-winners` — **Admin only.** Draws 5 random winners, DMs each winner, DMs you a full summary, and announces in the channel

---

## Step 1: Create the Slack App

1. Go to **https://api.slack.com/apps** and click **Create New App**
2. Choose **From scratch**
3. Name it something like `Scavenger Hunt Bot`
4. Select your **Slack Enterprise workspace**
5. Click **Create App**

---

## Step 2: Configure Bot Permissions

In the left sidebar, go to **OAuth & Permissions** → **Scopes** → **Bot Token Scopes**.

Add these scopes:

| Scope | Why |
|---|---|
| `channels:read` | Find the #offsite channel |
| `channels:join` | Join the channel |
| `chat:write` | Post messages |
| `chat:write.public` | Post to channels bot isn't in |
| `commands` | Enable slash commands |
| `files:read` | Read uploaded files |
| `files:write` | Share files to channels |
| `im:history` | Read DMs to detect photo uploads |
| `im:read` | Read DM info |
| `im:write` | Send DMs |
| `users:read` | Get user name + avatar |

Then scroll up and click **Install to Workspace** (or request approval if required by your org).

Copy the **Bot User OAuth Token** (`xoxb-...`) — you'll need this.

---

## Step 3: Enable Events

1. In the left sidebar, go to **Event Subscriptions**
2. Toggle **Enable Events** ON
3. Set the **Request URL** to: `https://YOUR-DOMAIN.com/slack/events`
   - (You'll fill this in after deploying — see Step 6)
4. Under **Subscribe to bot events**, add:
   - `message.im` — to receive photo uploads via DM

---

## Step 4: Create Slash Commands

Go to **Slash Commands** in the left sidebar. Create each of these:

| Command | Request URL | Description |
|---|---|---|
| `/hunt` | `https://YOUR-DOMAIN.com/slack/events` | Submit a scavenger hunt photo |
| `/hunt-status` | `https://YOUR-DOMAIN.com/slack/events` | Check your raffle tickets |
| `/hunt-leaderboard` | `https://YOUR-DOMAIN.com/slack/events` | See the leaderboard |
| `/hunt-help` | `https://YOUR-DOMAIN.com/slack/events` | How to play |
| `/draw-winners` | `https://YOUR-DOMAIN.com/slack/events` | [Admin] Draw raffle winners |

For each: check **Escape channels, users, and links sent to your app**.

---

## Step 5: Enable Interactivity

1. Go to **Interactivity & Shortcuts** in the sidebar
2. Toggle **Interactivity** ON
3. Set the **Request URL** to: `https://YOUR-DOMAIN.com/slack/events`

---

## Step 6: Deploy the Bot (Free Options)

### Option A: Railway (Easiest — Free tier available)
1. Push the code to a GitHub repo
2. Go to **https://railway.app** → New Project → Deploy from GitHub
3. Add your environment variables (from `.env.example`)
4. Railway gives you a public URL automatically
5. Use that URL in all your Slack App Request URLs above

### Option B: Render (Free tier)
1. Push to GitHub
2. Go to **https://render.com** → New Web Service → Connect repo
3. Build command: `npm install`
4. Start command: `node app.js`
5. Add environment variables
6. Use the Render URL in Slack settings

### Option C: Run locally with ngrok (for testing)
```bash
npm install
cp .env.example .env
# Fill in your .env values
npm start

# In another terminal:
ngrok http 3000
# Use the https://xxxx.ngrok.io URL in Slack settings
```

---

## Step 7: Fill in Your `.env`

```bash
cp .env.example .env
```

Then edit `.env`:

```
SLACK_SIGNING_SECRET=   # Basic Information → App Credentials
SLACK_BOT_TOKEN=        # OAuth & Permissions → Bot User OAuth Token (xoxb-...)
ADMIN_SLACK_USER_ID=    # Your Slack user ID (click your profile → More → Copy member ID)
```

---

## Step 8: Invite the Bot to the Channel

In Slack, go to `#offsite-annual-epd-scavenger-hunt` and type:
```
/invite @Scavenger Hunt Bot
```

---

## Step 9: Test It

1. Type `/hunt-help` in any channel — you should see the help message
2. Type `/hunt` — the submission modal should open
3. Fill it out, then check your DMs from the bot and attach a photo
4. Verify the photo appears in `#offsite-annual-epd-scavenger-hunt`
5. Type `/hunt-status` to confirm your ticket was counted

---

## How to Draw Winners at End of Event

1. In any channel, type `/draw-winners`
2. The bot will:
   - Pick 5 random winners (weighted by tickets, one win per person)
   - Post the announcement in `#offsite-annual-epd-scavenger-hunt`
   - DM each winner with a congratulations message
   - DM **you** with a full summary of all winners + their stats

---

## Customizing Hunt Items

Edit the `CONFIG.HUNT_ITEMS` array at the top of `app.js`. The items are already set to your 25 offsite items.

---

## Submission Data

All submissions are stored in `submissions.json` in the project directory. This file auto-creates on first run. You can open it to see all entries, ticket counts, etc.

---

## Summary of User Experience

```
User types /hunt
    ↓
Modal opens: pick hunt item + write caption
    ↓
Bot DMs user: "Upload your photo here"
    ↓
User replies to DM with photo attached
    ↓
Photo instantly posts to #offsite-annual-epd-scavenger-hunt
(with user's name, avatar, hunt item label, and caption)
    ↓
Bot confirms: "✅ Submitted! You now have X tickets. Y items remaining."
```
