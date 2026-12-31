# Audio and video calling: plan

Status: proposal, 31 December 2026. Nothing is built yet.

## 1. What we are building

- Buyers and sellers can make audio and video calls to each other **inside the Android app**, without seeing each other's phone number.
- The phone rings like a normal call, even when the app is closed or the screen is locked.
- The **website shows the same call buttons**. Clicking one explains that calling works only in the app and links to Google Play.
- **Only signed-in users can chat or call.** The server enforces this, not just the screens.

Not in the first version: calling from the website, iPhone, group calls, call recording or conversation checking, and calls to normal phone numbers.

## 2. Rules

| Situation | What happens |
|---|---|
| Not signed in, in the app | Call and chat ask the person to sign in, as "Text Seller" does today |
| Not signed in, on the website | Chat asks them to sign in. Call shows the "get the app" message, which also says sign-in is needed |
| Who can be called | Only someone you already share a chat or an order with |
| Seller calling a buyer | Only if that buyer has messaged them or ordered from them, so sellers can't cold-call |
| Guest buyer (ordered on the website without an account) | Can't be called. The seller sees "this buyer has no app account, contact JBH support" |
| Buyer has an account but no calling-capable app | The caller is told straight away: "not available for calls, send a message" |
| Either person blocked the other | No calls |
| Frozen account | No calls, same as chat |
| Already on a call | The caller sees "busy" |
| No answer in 45 seconds | Call ends, and the other person gets a missed call notification |
| Repeated calls | 3 unanswered calls to the same person means a 10-minute wait. There is also an hourly limit |
| Longest call | 60 minutes |

## 3. Technology

| Part | Choice | Why |
|---|---|---|
| Audio and video | **LiveKit Cloud** | Official Expo and React Native SDK, Node SDK for our backend, and open source, so we can move to our own server later |
| Ringing | **expo-callkit-telecom** | Built for Expo. Uses Android's own call system and rings when the app is closed. Works with LiveKit and with the `expo-notifications` package we already use |
| Waking the phone | **Firebase**, already set up | Our backend already sends push directly through Firebase |

**Main technical risk:** we are on Expo 58 and React Native 0.88. The ringing library says it supports Expo 55 and later, but its published device tests cover only Expo 55. It is also young (first released May 2026). Phase 0 tests this before we build on it.

**If that test fails:** try `react-native-callkeep` for ringing, or a packaged service such as ZEGOCLOUD. The backend, rules and screens below stay mostly the same.

### Cost (LiveKit's published prices, checked 31 December 2026)

A one-to-one call uses 2 participant minutes for every minute of talking.

| Plan | Monthly | Included | About how much calling |
|---|---|---|---|
| Build | $0 | 5,000 participant minutes, 50 GB, 100 connections at once | 2,500 minutes |
| Ship | $50 | 150,000 participant minutes, 250 GB, 1,000 connections at once | 75,000 minutes of audio, or roughly 16,000 minutes of video |

Beyond the Ship plan it is $0.0005 per participant minute and $0.12 per GB. That is about **$0.001 per minute for audio** and **$0.003 per minute for video**. The video figures are my estimate, assuming about 1 Mbps in each direction.

The free plan is enough to build and pilot. Move to Ship before the full launch.

## 4. How a call works

1. The caller taps the audio or video button. The app asks our backend to start a call.
2. The backend checks sign-in, account status, blocks, shared chat or order, limits and busy state. It then creates the call record and a private LiveKit room.
3. The backend sends a high-priority push to the other person's calling-capable phones. Android shows the ringing screen.
4. **Answer:** the app asks the backend to accept, gets a short-lived pass for that room only, and connects.
   **Decline, cancel or timeout:** the backend closes the room and stops the ringing on the other side.
5. LiveKit tells our backend when people join and leave. Call length comes from those reports, not from the phones.

The push contains the caller's name, picture and call ID. It never contains a phone number or a room pass.

## 5. Backend work

### Database (one migration, locked to the backend like our other tables)

**`calls`**: `id`, `room_id` (chat, optional), `order_id` (optional), `caller_id`, `callee_id`, `kind` (audio/video), `status`, `created_at`, `answered_at`, `ended_at`, `duration_seconds`, `end_reason`, `ended_by`, `decline_token_hash`.

- Status flow: `ringing` → `active` → `ended`, or `ringing` → `declined` / `missed` / `cancelled` / `failed`.
- A `start_call` database function does the busy check and insert under a lock, so two people calling each other at once can't create two calls.
- Accepting is "first one wins", so answering on two phones can't both succeed.

**`device_push_tokens`**: add `supports_calls` (default false). Old app versions can't ring, so they must never be sent a call.

### API

| Endpoint | Purpose |
|---|---|
| `GET /calls/config` | Are audio and video switched on? Lets us turn calling off without an app release |
| `GET /calls/eligibility?roomId=` or `?orderId=` | Can this person be called, and if not, why |
| `POST /calls` | Start a call |
| `POST /calls/:id/accept` | Answer. Returns the room pass and stops ringing on the person's other phones |
| `POST /calls/:id/decline` | Decline. Also accepts a one-time decline code, because a closed app has no sign-in session available |
| `POST /calls/:id/end` | Cancel or hang up |
| `GET /calls/:id` | Current state, used when the app reopens or reconnects |
| `POST /webhooks/livekit` | Join and leave reports, signature checked |
| `GET /admin/calls` | Call log for the admin panel |

Every `/calls` endpoint requires a signed-in user, except the one-time decline code.

### Changes to existing code

- **`src/services/push.ts`**: add a data-only call push. Today every push has a visible notification part, which Android shows itself without waking the app, so it can't ring.
- **`src/worker.ts`**: missed-call timeouts need a background job, but the worker currently **sleeps completely while Pathao is off**. Change it so only Pathao jobs depend on the Pathao switch.
- **`src/app.ts`**: register the LiveKit webhook before the JSON parser, next to the Resend and Pathao ones.
- **`src/services/chat.ts`**: sending a message **doesn't check blocks today**. Only starting a new chat does, so a blocked person can keep writing in an old chat. Fix this and share one check between chat and calls.
- **Settings**: `CALLS_ENABLED`, `CALLS_VIDEO_ENABLED`, and the LiveKit URL, key and secret. The secret stays on the server.

## 6. App work

### Setup

- Add LiveKit, WebRTC and expo-callkit-telecom, then rebuild the native project.
- `app.json` **blocks the microphone and camera today**: `blockedPermissions` lists `RECORD_AUDIO`, and the image picker sets both `microphonePermission` and `cameraPermission` to `false`. All three must change or calls will be silent.
- Raise the minimum Android version from 7 to **8**, which the ringing library requires. Check Play Console first to see how many of our users are on Android 7. They would stop getting updates.

### Screens

| Screen | What it does |
|---|---|
| Chat header | Audio and video buttons |
| Buyer's and seller's order screens | "Call" button next to the support box |
| Product page | No call button. Chat first, which prevents nuisance calls |
| Outgoing call | Name, picture, "ringing", cancel |
| Incoming call | Android's own call screen when locked or closed |
| During a call | Timer, mute, speaker, camera on/off, switch camera, hang up, "reconnecting" message |
| Chat history | "Audio call, 3 min" and "Missed call" lines, with a call back button |

### Behaviour

- Ask for the microphone on the first call, and for the camera only on a video call. If refused, explain why and link to settings.
- Ask for notification permission before relying on ringing. Android 13 and later needs it.
- The microphone and camera start only **after** the other person answers.
- Audio uses the earpiece and video uses the speaker. Bluetooth headsets work.
- On weak networks, lower video quality first, then turn video off and keep the audio.
- Signing out ends any call and stops that phone from ringing.
- For phones that close background apps (often Xiaomi, Vivo, Oppo, Realme), show a one-time guide to allowing background activity.

## 7. Website work

- Show audio and video buttons in the chat header and on both order pages.
- Clicking opens a small window. It never tries to start a call:

> **কল করা যায় শুধু JBH অ্যাপে**
> অডিও ও ভিডিও কল করতে Google Play থেকে JBH অ্যাপটি ডাউনলোড করুন এবং আপনার অ্যাকাউন্টে সাইন ইন করুন।
> **[Google Play থেকে ডাউনলোড করুন]**  [এখন না]

- The button uses the Play Store link already in `lib/constants.ts`. If the app is installed, Google Play offers "Open".
- On iPhone, say the app is currently for Android only and offer chat instead.
- Guest order pages keep the support contact and get no call button, because a guest has no account to call from.
- Chat already requires sign-in on both the website and the server. Add a test so it stays that way.

This part needs no calling service, but **release it after the app can call**. Otherwise we send people to download a feature that isn't there.

## 8. Admin panel

- **Call log:** who called whom, when, how long, result, and the linked order or chat.
- **Useful warning sign:** orders cancelled soon after calls between the same two people. For review only, no automatic penalty.
- **Reports:** link a reported user to their recent calls.

## 9. Privacy, Google Play and legal

- **Privacy policy (website and app):** it currently says the app doesn't use the camera or microphone. Update it before release. Add LiveKit as a service provider, and say that we keep call records but don't record conversations.
- **Google Play forms:** full-screen call permission, foreground service (phone call, microphone, camera) with a short demo video, and Data safety. Google may decide calling isn't a core feature of a marketplace app. In that case users must allow the full-screen call screen themselves, and the app must still work with a normal ringing notification.
- **Bangladesh rules:** I found no clear BTRC rule either way on calls inside an app that never reach the phone network. **Ask a local lawyer or BTRC before public launch.**
- **Recording:** off. It needs its own legal check and consent from both people, as discussed earlier.

## 10. Phases

Each phase ends with something that can be checked. Don't start the next until it passes.

| Phase | Work | Done when |
|---|---|---|
| **0. Proof** | Small test build: LiveKit plus ringing on our Expo version | On real phones, a closed and locked app rings, answers with two-way sound, and stops ringing when the caller cancels. Existing order and chat notifications still work |
| **1. Backend** | Database, API, call push, worker change, block fix, webhook | Automated tests pass for every rule in section 2, including two people calling each other at once |
| **2. Audio calls** | App screens, permissions, chat history lines | The test list below passes on all test phones |
| **3. Video calls** | Camera, switching, weak-network handling | Same list with video, on 3G-speed internet too |
| **4. Website and admin** | Call buttons with the app message, call log | Checked on phone and desktop sizes, signed in and out |
| **5. Release** | Policy text, Play forms, internal test, then staged rollout | See below |

### Test list (real phones: Samsung, Xiaomi, Vivo or Oppo, and one older Android 8–10 phone)

- App open, in background, closed, phone locked, phone restarted
- Answer, decline, cancel, no answer, busy, blocked, signed out
- Switching between Wi-Fi and mobile data during a call
- A normal phone call arriving during an app call
- Bluetooth headset, speaker, mute
- The same account on two phones
- Microphone, camera or notification permission refused
- An old app version on the other side

An app the user has **force-stopped** from Android settings can't be woken by any push until they open it again. That is an Android limit, so the call will show as missed.

### Release order

1. Backend, with calling switched off
2. Updated privacy policy
3. App to internal testers, then 10%, 50% and 100% of users
4. Switch on audio, then video once audio is stable
5. Website buttons once the new app is at 100%

**To undo:** switch `CALLS_ENABLED` off. The buttons disappear without a new app release.

**Watch after launch:** share of calls that actually ring, share answered, calls that drop, and minutes used against the plan. Compare ringing by phone brand to spot background-app problems.

## 11. Decisions needed

| Question | My default |
|---|---|
| Audio and video together, or audio first? | Build both, switch on audio first |
| Can people call from any chat, or only with an active order? | Any existing chat or order |
| Drop Android 7? | Yes, if Play Console shows very few users |
| LiveKit account | You create it, so billing and ownership stay with JBH |
| Who asks the lawyer or BTRC? | You, during phases 0 to 2 |

## Sources

- LiveKit prices: https://livekit.com/pricing
- Ringing library: https://expo-callkit-telecom.mfairley.com/platform-notes and https://expo-callkit-telecom.mfairley.com/verified-against
- LiveKit Expo plugin: https://github.com/livekit/client-sdk-react-native-expo-plugin
- Google Play call screen and foreground service rules: https://support.google.com/googleplay/android-developer/answer/13392821
- Android foreground service types: https://developer.android.com/develop/background-work/services/fgs/service-types

## Build status (31 December 2026)

Sections 2–9 are built in all four repos. Calling is **off** until the steps below are done. Nothing has been run on a real phone yet, so Phase 0 is still to do.

### Switching it on

1. Create a LiveKit Cloud project. Copy its URL, API key and API secret.
2. In LiveKit, add a webhook: `https://<api domain>/api/v1/webhooks/livekit`, signed with the same API key.
3. Run `supabase/migrations/20261231_calls.sql` **before** deploying the backend.
4. Deploy the backend with `CALLS_ENABLED=false`. Restart both `jbh-api` and `jbh-worker`.
5. Publish the updated privacy policy (website and app).
6. Make a new app build (a native build; an over-the-air update is not enough).
7. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` and `CALLS_ENABLED=true` on a test server, and do the real-phone tests.
8. Later: `CALLS_VIDEO_ENABLED=true`, and `CALLS_WEB_BUTTONS=true` once the new app has reached everyone.

To turn calling off, set `CALLS_ENABLED=false` and restart both services.

### Check on real phones

- Ringing with the app closed and the screen locked, including Xiaomi, Vivo, Oppo and Realme.
- Answering and declining from the lock screen.
- Sound continuing when the app is in the background or the screen turns off.
- Earpiece, speaker and Bluetooth; the ringback tone the caller hears.
- Cheek touches during an audio call: there is no proximity screen-off yet.

### Play Console

The build asks for microphone, camera, full-screen notifications and phone-call foreground service. Declare them in the Play forms.
