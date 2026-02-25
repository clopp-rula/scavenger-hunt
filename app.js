const { App, ExpressReceiver } = require('@slack/bolt');
const { WebClient } = require('@slack/web-api');
const fs = require('fs');
const path = require('path');

// ─────────────────────────────────────────────
// CONFIGURATION — edit these values
// ─────────────────────────────────────────────
const CONFIG = {
  CHANNEL_NAME: 'offsite-annual-epd-scavenger-hunt', // without #
  NUM_WINNERS: 5,
  EVENT_NAME: 'EPD Annual Offsite Scavenger Hunt 🏙️',
  ADMIN_SLACK_USER_ID: process.env.ADMIN_SLACK_USER_ID, // set in .env
  HUNT_ITEMS: [
    'Played the same game / activity as you during the offsite',
    'Your offsite twin',
    'With the same sports passion as you',
    'Whose height was different than you expected',
    'Loves to vacation in the same place as you',
    'Made you laugh the most',
    "You're meeting them for the first time at this offsite",
    'Lives in a different state than you',
    'Shares your birth month or Zodiac sign',
    'Shared the most interesting tidbit with you',
    'Brought and created the most energy',
    'Brought and shared the most joy',
    'By the Chicago Bean (Cloud Gate)',
    'By or on the Chicago River',
    'Your favorite part of the offsite & those you shared it with',
    'Shares a similar hobby as you',
    'Has the same number of children or siblings as you',
    'Shared the most interesting fun fact about Chicago',
    'A new place in Chicago you\'d never been to before',
    'Experienced something from The Bear or Ferris Bueller\'s Day Off',
    'By a famous building in Chicago (and why it\'s famous)',
    'Shares the same musical taste as you',
    'Shares favorite cuisine with you',
    'You two shared "What?! What a small world" moment',
    'Shared a great tip / trick with you',
  ],
};
// ─────────────────────────────────────────────

const receiver = new ExpressReceiver({
  signingSecret: process.env.SLACK_SIGNING_SECRET,
});

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  receiver,
});

// Simple JSON file as database (no external DB needed)
const DB_PATH = path.join(__dirname, 'submissions.json');

function loadDB() {
  if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify([]));
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function saveDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// ─────────────────────────────────────────────
// /hunt  — opens the submission modal
// ─────────────────────────────────────────────
app.command('/hunt', async ({ command, ack, client }) => {
  await ack();

  const submissions = loadDB();
  const userSubmissions = submissions.filter((s) => s.userId === command.user_id);
  const usedItems = userSubmissions.map((s) => s.item);
  const remainingItems = CONFIG.HUNT_ITEMS.filter((item) => !usedItems.includes(item));
  const ticketCount = userSubmissions.length;

  if (remainingItems.length === 0) {
    await client.views.open({
      trigger_id: command.trigger_id,
      view: {
        type: 'modal',
        title: { type: 'plain_text', text: '🎉 All Done!' },
        close: { type: 'plain_text', text: 'Close' },
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*You've completed all ${CONFIG.HUNT_ITEMS.length} scavenger hunt items!* 🏆\n\nYou have *${ticketCount} raffle tickets* entered. Good luck in the draw!`,
            },
          },
        ],
      },
    });
    return;
  }

  await client.views.open({
    trigger_id: command.trigger_id,
    view: buildSubmissionModal(remainingItems, ticketCount),
  });
});

function buildSubmissionModal(availableItems, currentTickets) {
  return {
    type: 'modal',
    callback_id: 'hunt_submission',
    title: { type: 'plain_text', text: '📸 Submit Your Photo' },
    submit: { type: 'plain_text', text: 'Submit & Earn Ticket' },
    close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${CONFIG.EVENT_NAME}*\nEach approved photo earns you *1 raffle ticket*. You currently have *${currentTickets} ticket${currentTickets !== 1 ? 's' : ''}*. 🎟️`,
        },
      },
      { type: 'divider' },
      {
        type: 'input',
        block_id: 'hunt_item_block',
        label: { type: 'plain_text', text: 'Which item are you submitting for?' },
        element: {
          type: 'static_select',
          action_id: 'hunt_item_select',
          placeholder: { type: 'plain_text', text: 'Choose a hunt item...' },
          options: availableItems.map((item) => ({
            text: { type: 'plain_text', text: item.length > 75 ? item.substring(0, 72) + '...' : item },
            value: item,
          })),
        },
      },
      {
        type: 'input',
        block_id: 'caption_block',
        label: { type: 'plain_text', text: 'Caption (who is in this photo / what\'s the story?)' },
        element: {
          type: 'plain_text_input',
          action_id: 'caption_input',
          placeholder: { type: 'plain_text', text: 'e.g. "Me and Sarah — turns out we both grew up in Austin!"' },
          multiline: true,
          max_length: 300,
        },
      },
      {
        type: 'input',
        block_id: 'photo_block',
        label: { type: 'plain_text', text: 'Upload your photo' },
        hint: { type: 'plain_text', text: 'After submitting this form, you\'ll be prompted to share your photo in the channel.' },
        element: {
          type: 'plain_text_input',
          action_id: 'photo_note',
          placeholder: { type: 'plain_text', text: 'Type "ready" and then attach your photo when the bot messages you' },
          max_length: 10,
        },
      },
    ],
  };
}

// ─────────────────────────────────────────────
// Modal submission handler
// ─────────────────────────────────────────────
app.view('hunt_submission', async ({ ack, body, view, client }) => {
  await ack();

  const userId = body.user.id;
  const selectedItem = view.state.values.hunt_item_block.hunt_item_select.selected_option.value;
  const caption = view.state.values.caption_block.caption_input.value;

  const submissions = loadDB();

  // Double-check they haven't already submitted this item (race condition guard)
  const alreadySubmitted = submissions.some(
    (s) => s.userId === userId && s.item === selectedItem
  );

  if (alreadySubmitted) {
    await client.chat.postMessage({
      channel: userId,
      text: `⚠️ You've already submitted a photo for *"${selectedItem}"*. Each hunt item can only be submitted once. Use \`/hunt\` to pick a different item!`,
    });
    return;
  }

  // Store pending submission — waiting for photo upload
  const submissionId = `${userId}_${Date.now()}`;
  submissions.push({
    id: submissionId,
    userId,
    item: selectedItem,
    caption,
    status: 'pending_photo', // waiting for photo upload via DM
    timestamp: new Date().toISOString(),
    fileUrl: null,
    fileId: null,
    channelTs: null,
  });
  saveDB(submissions);

  // DM the user asking for their photo
  await client.chat.postMessage({
    channel: userId,
    text: `🎯 *Hunt item locked in:* "${selectedItem}"\n\n📸 *Now upload your photo as a reply/attachment to this message!*\n\nCaption saved: _"${caption}"_\n\nOnce you upload the photo here, it'll be posted to <#${await getChannelId(client)}> and your raffle ticket will be added! 🎟️`,
    metadata: {
      event_type: 'hunt_photo_request',
      event_payload: { submissionId },
    },
  });
});

// Cache channel ID
let _channelId = null;
async function getChannelId(client) {
  if (_channelId) return _channelId;
  try {
    const result = await client.conversations.list({ types: 'public_channel,private_channel', limit: 200 });
    const channel = result.channels.find((c) => c.name === CONFIG.CHANNEL_NAME);
    if (channel) _channelId = channel.id;
    return _channelId;
  } catch (e) {
    console.error('Could not find channel:', e.message);
    return null;
  }
}

// ─────────────────────────────────────────────
// Listen for photo uploads in DMs
// ─────────────────────────────────────────────
app.event('message', async ({ event, client }) => {
  // Only care about DMs with file attachments
  if (event.channel_type !== 'im') return;
  if (!event.files || event.files.length === 0) return;

  const userId = event.user;
  const submissions = loadDB();

  // Find their most recent pending_photo submission
  const pendingIdx = submissions
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.userId === userId && s.status === 'pending_photo')
    .sort((a, b) => new Date(b.s.timestamp) - new Date(a.s.timestamp))[0];

  if (!pendingIdx) {
    await client.chat.postMessage({
      channel: userId,
      text: `Hmm, I don't have a pending submission for you. Use \`/hunt\` to start a new submission! 🏹`,
    });
    return;
  }

  const { s: submission, i: idx } = pendingIdx;
  const file = event.files[0];

  // Get user info for display
  const userInfo = await client.users.info({ user: userId });
  const userName = userInfo.user.real_name || userInfo.user.name;
  const userAvatar = userInfo.user.profile.image_72;

  // Post to the hunt channel
  const channelId = await getChannelId(client);
  if (!channelId) {
    await client.chat.postMessage({
      channel: userId,
      text: `❌ Couldn't find channel #${CONFIG.CHANNEL_NAME}. Please contact the admin.`,
    });
    return;
  }

  // Share the file to the channel
  let channelTs = null;
  try {
    // Post the announcement message first
    const postResult = await client.chat.postMessage({
      channel: channelId,
      blocks: buildSubmissionBlocks(userName, userAvatar, submission.item, submission.caption, userId),
      text: `${userName} submitted a photo for: ${submission.item}`,
    });
    channelTs = postResult.ts;

    // Share the file into that channel
    await client.files.sharedPublicURL({ file: file.id }).catch(() => {}); // may fail on enterprise, that's ok
    
    // Upload/share file to channel as a reply to keep it threaded
    await client.filesUploadV2({
      channel_id: channelId,
      thread_ts: channelTs,
      file: file.url_private,
      filename: file.name,
      initial_comment: '',
    }).catch(async () => {
      // Fallback: just add file URL as a reply
      await client.chat.postMessage({
        channel: channelId,
        thread_ts: channelTs,
        text: `<${file.permalink}|View photo>`,
      });
    });

  } catch (err) {
    console.error('Error posting to channel:', err);
  }

  // Update submission record
  submissions[idx] = {
    ...submission,
    status: 'submitted',
    fileId: file.id,
    fileUrl: file.permalink,
    channelTs,
    submittedAt: new Date().toISOString(),
  };
  saveDB(submissions);

  // Count their tickets
  const ticketCount = submissions.filter(
    (s) => s.userId === userId && s.status === 'submitted'
  ).length;

  const remaining = CONFIG.HUNT_ITEMS.length - ticketCount;

  // Confirm back to the user
  await client.chat.postMessage({
    channel: userId,
    text:
      `✅ *Photo submitted!* Your entry for *"${submission.item}"* is live in <#${channelId}>!\n\n` +
      `🎟️ You now have *${ticketCount} raffle ticket${ticketCount !== 1 ? 's' : ''}*.\n` +
      (remaining > 0
        ? `📋 *${remaining} hunt item${remaining !== 1 ? 's' : ''} remaining* — use \`/hunt\` to submit another!`
        : `🏆 *You've completed all ${CONFIG.HUNT_ITEMS.length} items!* Maximum tickets earned. Good luck in the draw!`),
  });
});

function buildSubmissionBlocks(userName, userAvatar, item, caption, userId) {
  return [
    {
      type: 'context',
      elements: [
        { type: 'image', image_url: userAvatar, alt_text: userName },
        { type: 'mrkdwn', text: `*${userName}* • <@${userId}>` },
      ],
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `🎯 *Hunt Item:* ${item}`,
      },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `💬 _"${caption}"_`,
      },
    },
    { type: 'divider' },
  ];
}

// ─────────────────────────────────────────────
// /hunt-status — check your ticket count
// ─────────────────────────────────────────────
app.command('/hunt-status', async ({ command, ack, client }) => {
  await ack();

  const submissions = loadDB();
  const userSubs = submissions.filter(
    (s) => s.userId === command.user_id && s.status === 'submitted'
  );
  const usedItems = userSubs.map((s) => s.item);
  const remainingItems = CONFIG.HUNT_ITEMS.filter((item) => !usedItems.includes(item));

  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: `🎟️ Your Scavenger Hunt Status` },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `You have *${userSubs.length} raffle ticket${userSubs.length !== 1 ? 's' : ''}* out of a possible *${CONFIG.HUNT_ITEMS.length}*.`,
      },
    },
  ];

  if (usedItems.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `✅ *Completed (${usedItems.length}):*\n${usedItems.map((i) => `• ${i}`).join('\n')}`,
      },
    });
  }

  if (remainingItems.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `📋 *Remaining (${remainingItems.length}):*\n${remainingItems.map((i) => `• ${i}`).join('\n')}`,
      },
    });
  }

  blocks.push({
    type: 'context',
    elements: [
      { type: 'mrkdwn', text: 'Use `/hunt` to submit a photo • `/hunt-leaderboard` to see the top submitters' },
    ],
  });

  await client.chat.postEphemeral({
    channel: command.channel_id,
    user: command.user_id,
    blocks,
    text: `You have ${userSubs.length} raffle tickets.`,
  });
});

// ─────────────────────────────────────────────
// /hunt-leaderboard — public leaderboard
// ─────────────────────────────────────────────
app.command('/hunt-leaderboard', async ({ command, ack, client }) => {
  await ack();

  const submissions = loadDB();
  const submitted = submissions.filter((s) => s.status === 'submitted');

  // Tally tickets per user
  const tally = {};
  for (const s of submitted) {
    tally[s.userId] = (tally[s.userId] || 0) + 1;
  }

  const sorted = Object.entries(tally)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  const medals = ['🥇', '🥈', '🥉'];
  const lines = sorted.map(([uid, count], i) => {
    const medal = medals[i] || `${i + 1}.`;
    return `${medal} <@${uid}> — *${count}* ticket${count !== 1 ? 's' : ''}`;
  });

  await client.chat.postMessage({
    channel: command.channel_id,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: '🏆 Scavenger Hunt Leaderboard' },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            lines.length > 0
              ? lines.join('\n')
              : '_No submissions yet — be the first! Use `/hunt` to submit._',
        },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `Total tickets in the raffle: *${submitted.length}* • Use \`/hunt\` to add yours!`,
          },
        ],
      },
    ],
    text: 'Scavenger Hunt Leaderboard',
  });
});

// ─────────────────────────────────────────────
// /draw-winners — ADMIN ONLY
// ─────────────────────────────────────────────
app.command('/draw-winners', async ({ command, ack, client }) => {
  await ack();

  // Security: only the configured admin can run this
  if (command.user_id !== CONFIG.ADMIN_SLACK_USER_ID) {
    await client.chat.postEphemeral({
      channel: command.channel_id,
      user: command.user_id,
      text: '🚫 Only the event admin can draw winners.',
    });
    return;
  }

  const submissions = loadDB();
  const pool = submissions.filter((s) => s.status === 'submitted');

  if (pool.length === 0) {
    await client.chat.postEphemeral({
      channel: command.channel_id,
      user: command.user_id,
      text: '⚠️ No submissions in the raffle yet!',
    });
    return;
  }

  // Build raffle pool — each submission = 1 ticket
  const winners = [];
  const winnerIds = new Set();
  const shuffled = [...pool].sort(() => Math.random() - 0.5);

  for (const entry of shuffled) {
    if (winnerIds.has(entry.userId)) continue; // one win per person
    winners.push(entry);
    winnerIds.add(entry.userId);
    if (winners.length >= CONFIG.NUM_WINNERS) break;
  }

  if (winners.length === 0) {
    await client.chat.postEphemeral({
      channel: command.channel_id,
      user: command.user_id,
      text: '⚠️ Could not determine winners.',
    });
    return;
  }

  const channelId = await getChannelId(client);
  const confetti = ['🎉', '🎊', '🥳', '🏆', '✨'];

  // Build winner announcement blocks
  const winnerLines = winners
    .map((w, i) => `${confetti[i] || '🎟️'} *Winner ${i + 1}:* <@${w.userId}> _(${w.item})_`)
    .join('\n');

  // Post to channel
  await client.chat.postMessage({
    channel: channelId,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: '🎰 Raffle Winners Drawn!' },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `From *${pool.length} raffle tickets* across *${winnerIds.size + (pool.length - winnerIds.size)} participants*, here are our *${winners.length} lucky winners!*`,
        },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: winnerLines },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `🙌 Congratulations to all winners, and thank you *everyone* for playing! What an amazing ${CONFIG.EVENT_NAME}! 🏙️`,
        },
      },
    ],
    text: `Raffle winners: ${winners.map((w) => `<@${w.userId}>`).join(', ')}`,
  });

  // DM each winner
  for (const winner of winners) {
    await client.chat.postMessage({
      channel: winner.userId,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: '🎉 You Won!' },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `Congratulations! 🏆 You've been drawn as one of the *${winners.length} raffle winners* in the *${CONFIG.EVENT_NAME}*!\n\nThe event organizer will be in touch about your prize. Enjoy the celebration! 🎊`,
          },
        },
      ],
      text: "🎉 You won the scavenger hunt raffle!",
    });
  }

  // DM admin with results summary
  const totalParticipants = new Set(pool.map((s) => s.userId)).size;
  await client.chat.postMessage({
    channel: command.user_id,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: '📊 Raffle Draw Complete' },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            `*Draw Summary*\n` +
            `• Total submissions: *${pool.length}*\n` +
            `• Total participants: *${totalParticipants}*\n` +
            `• Winners drawn: *${winners.length}*\n\n` +
            `*Winners:*\n` +
            winners
              .map(
                (w, i) =>
                  `${i + 1}. <@${w.userId}> — ${w.item}\n   Submitted: ${new Date(w.submittedAt).toLocaleString()}`
              )
              .join('\n\n'),
        },
      },
    ],
    text: 'Raffle draw complete.',
  });
});

// ─────────────────────────────────────────────
// /hunt-help — help message
// ─────────────────────────────────────────────
app.command('/hunt-help', async ({ command, ack, client }) => {
  await ack();

  await client.chat.postEphemeral({
    channel: command.channel_id,
    user: command.user_id,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: `📸 ${CONFIG.EVENT_NAME} — How to Play` },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            `*How it works:*\n` +
            `1️⃣ Use \`/hunt\` to open the submission form\n` +
            `2️⃣ Pick which scavenger hunt item your photo is for\n` +
            `3️⃣ Add a caption describing what's in the photo\n` +
            `4️⃣ The bot will DM you — reply with your photo attached\n` +
            `5️⃣ Your photo gets posted to <#${CONFIG.CHANNEL_NAME}> and you earn *1 raffle ticket*! 🎟️\n\n` +
            `*Rules:*\n` +
            `• One photo per hunt item (${CONFIG.HUNT_ITEMS.length} items = max ${CONFIG.HUNT_ITEMS.length} tickets)\n` +
            `• Each ticket = one entry in the raffle\n` +
            `• ${CONFIG.NUM_WINNERS} winners will be drawn at the end`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            `*Commands:*\n` +
            `\`/hunt\` — Submit a photo\n` +
            `\`/hunt-status\` — See your tickets & remaining items\n` +
            `\`/hunt-leaderboard\` — See who has the most tickets`,
        },
      },
    ],
    text: 'How to play the scavenger hunt.',
  });
});

// ─────────────────────────────────────────────
// Start the app
// ─────────────────────────────────────────────
(async () => {
  const port = process.env.PORT || 3000;
  await app.start(port);
  console.log(`⚡ Scavenger Hunt Bot running on port ${port}`);
})();
