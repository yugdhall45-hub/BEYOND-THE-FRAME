import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./local-auth";

const require = createRequire(import.meta.url);
let dbInstance: DatabaseSync | null = null;

function getDbPath(): string {
  const dataDir = path.join(process.cwd(), ".data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "beyond_the_frame.sqlite");
}

export function getLocalDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const { DatabaseSync: SqliteDb } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new SqliteDb(getDbPath());
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  initSchema(db);
  seedDatabaseIfEmpty(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users_auth (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users_auth(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY REFERENCES users_auth(id) ON DELETE CASCADE,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      is_private INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS photographs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL DEFAULT '4/5',
      category TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      date_captured TEXT,
      capture_prompt TEXT NOT NULL,
      personal_meaning TEXT NOT NULL DEFAULT '',
      meaning_revealed INTEGER NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'public',
      is_featured INTEGER NOT NULL DEFAULT 0,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      likes_count INTEGER NOT NULL DEFAULT 0,
      interpretations_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interpretations (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      emotion TEXT NOT NULL DEFAULT 'Contemplation',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES interpretations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS likes (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(photograph_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS follows (
      id TEXT PRIMARY KEY,
      follower_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_private INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collection_items (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      photograph_id TEXT NOT NULL REFERENCES photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(collection_id, photograph_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      photograph_id TEXT REFERENCES photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES interpretations(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );
  `);
}

function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) as count FROM profiles").get() as { count: number };
  if (row.count > 0) return;

  const demoPasswordHash = hashPassword("beyondtheframe");
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const users = [
    {
      id: "11111111-1111-4111-8111-111111111101",
      email: "elena@beyondtheframe.art",
      username: "elena_vance",
      display_name: "Elena Vance",
      bio: "Collecting quiet architectures of light, stairwells, and pauses between destinations. Based in Lisbon.",
      avatar_url: "/seed-images/avatar-elena.jpg",
      location: "Lisbon, Portugal",
      created_at: hoursAgo(400),
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      email: "marcus@beyondtheframe.art",
      username: "marcus_chen",
      display_name: "Marcus Chen",
      bio: "35mm street observer drawn to rain-slicked reflections, nocturnal bus stops, and fleeting strangers.",
      avatar_url: "/seed-images/avatar-marcus.jpg",
      location: "Taipei / London",
      created_at: hoursAgo(380),
    },
    {
      id: "11111111-1111-4111-8111-111111111103",
      email: "sora@beyondtheframe.art",
      username: "sora_takahashi",
      display_name: "Sora Takahashi",
      bio: "Everyday stillness, ceramic cups, linen curtains, and domestic morning light.",
      avatar_url: "/seed-images/avatar-sora.jpg",
      location: "Kyoto, Japan",
      created_at: hoursAgo(360),
    },
    {
      id: "11111111-1111-4111-8111-111111111104",
      email: "julian@beyondtheframe.art",
      username: "julian_mercer",
      display_name: "Julian Mercer",
      bio: "Architectural shadows, weathered stone, and places that remember who walked through them.",
      avatar_url: "",
      location: "Vienna, Austria",
      created_at: hoursAgo(340),
    },
  ];

  const insertAuth = db.prepare(
    "INSERT INTO users_auth (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
  );
  const insertProfile = db.prepare(
    "INSERT INTO profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)"
  );
  const insertCollection = db.prepare(
    "INSERT INTO collections (id, user_id, name, description, is_private, created_at) VALUES (?, ?, ?, ?, 0, ?)"
  );

  for (const u of users) {
    insertAuth.run(u.id, u.email, demoPasswordHash, u.created_at);
    insertProfile.run(
      u.id,
      u.username,
      u.display_name,
      u.email,
      u.bio,
      u.avatar_url,
      u.location,
      u.created_at,
      u.created_at
    );
    insertCollection.run(
      crypto.randomUUID(),
      u.id,
      "Saved Moments",
      "Photographs that stayed with me.",
      u.created_at
    );
  }

  const photos = [
    {
      id: "22222222-2222-4222-8222-222222222201",
      user_id: users[0].id,
      title: "Four O'Clock Landing",
      description: "Concrete steps in an old apartment block just as the sun cleared the neighbouring roof.",
      image_url: "/seed-images/shadows-stairwell.jpg",
      aspect_ratio: "3/4",
      category: "Shadows & Light",
      location: "Alfama, Lisbon",
      date_captured: "2026-10-14",
      capture_prompt: "I heard footsteps stop one flight above me and looked up to see the geometry of the railing split the wall in half.",
      personal_meaning: "To me this frame holds the hesitation before knocking on a door you haven't visited in years—neither arriving nor leaving.",
      meaning_revealed: 1,
      is_featured: 1,
      created_at: hoursAgo(72),
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      user_id: users[1].id,
      title: "Through Steamed Glass",
      description: "Waiting out a November downpour inside a corner bakery after closing time.",
      image_url: "/seed-images/street-rain-window.jpg",
      aspect_ratio: "4/5",
      category: "Street Photography",
      location: "Clerkenwell, London",
      date_captured: "2026-11-02",
      capture_prompt: "The condensation softened every hard edge of the street until the amber lamp looked like a watercolour.",
      personal_meaning: "Being indoors while someone else walks through the storm reminded me how thin the pane between solitude and connection really is.",
      meaning_revealed: 0,
      is_featured: 1,
      created_at: hoursAgo(60),
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      user_id: users[2].id,
      title: "The Unfinished Page",
      description: "Sunday kitchen table at 7:40 AM, five minutes after someone stepped away to answer a phone call.",
      image_url: "/seed-images/everyday-morning-table.jpg",
      aspect_ratio: "4/3",
      category: "Everyday Moments",
      location: "Sakyo Ward, Kyoto",
      date_captured: "2026-10-28",
      capture_prompt: "The shadow of the ceramic cup stretched almost to the edge of the open book, marking time faster than a clock.",
      personal_meaning: "It was the last morning in this house before packing boxes. Everything ordinary suddenly felt ceremonial.",
      meaning_revealed: 1,
      is_featured: 1,
      created_at: hoursAgo(48),
    },
    {
      id: "22222222-2222-4222-8222-222222222204",
      user_id: users[3].id,
      title: "Silence Above the Waterline",
      description: "First mist rising off an alpine lake before the wind woke up.",
      image_url: "/seed-images/nature-misty-pine.jpg",
      aspect_ratio: "3/4",
      category: "Nature",
      location: "Hallstatt, Austria",
      date_captured: "2026-09-19",
      capture_prompt: "The fog erased the opposite mountain completely, leaving only one pine floating in pale grey air.",
      personal_meaning: "When context disappears, you stop comparing yourself to the horizon and simply stand where you are rooted.",
      meaning_revealed: 0,
      is_featured: 0,
      created_at: hoursAgo(42),
    },
    {
      id: "22222222-2222-4222-8222-222222222205",
      user_id: users[3].id,
      title: "Concrete Meridian",
      description: "Museum courtyard mid-afternoon when the crowds had moved indoors.",
      image_url: "/seed-images/architecture-courtyard.jpg",
      aspect_ratio: "1/1",
      category: "Architecture",
      location: "Basel, Switzerland",
      date_captured: "2026-10-05",
      capture_prompt: "One narrow ribbon of sun found the stone bench just as I lowered my camera.",
      personal_meaning: "Built geometry feels cold until light treats it like a sundial—suddenly stone has a pulse.",
      meaning_revealed: 1,
      is_featured: 0,
      created_at: hoursAgo(36),
    },
    {
      id: "22222222-2222-4222-8222-222222222206",
      user_id: users[0].id,
      title: "After the Harvest",
      description: "My grandmother resting her hands on the kitchen linen after sorting dried chamomile.",
      image_url: "/seed-images/people-sunlit-hands.jpg",
      aspect_ratio: "4/5",
      category: "People",
      location: "Alentejo, Portugal",
      date_captured: "2026-08-22",
      capture_prompt: "She didn't notice the camera—she was listening to the radio from the next room while the afternoon sun warmed her knuckles.",
      personal_meaning: "Hands keep every story the voice forgets to tell.",
      meaning_revealed: 0,
      is_featured: 0,
      created_at: hoursAgo(30),
    },
    {
      id: "22222222-2222-4222-8222-222222222207",
      user_id: users[2].id,
      title: "Breath on Plaster",
      description: "An open guest-room window at 3 PM in late summer.",
      image_url: "/seed-images/abstract-linen-shadow.jpg",
      aspect_ratio: "3/2",
      category: "Abstract",
      location: "Naoshima, Japan",
      date_captured: "2026-09-09",
      capture_prompt: "A warm breeze lifted the curtain for half a second and painted the wall with fig-leaf shadows.",
      personal_meaning: "A photograph of wind—the only thing you cannot actually see, only notice by what it moves.",
      meaning_revealed: 0,
      is_featured: 0,
      created_at: hoursAgo(22),
    },
    {
      id: "22222222-2222-4222-8222-222222222208",
      user_id: users[1].id,
      title: "Km 47, Heading South",
      description: "Shot blind from a commuter train seat without pressing the viewfinder to my eye.",
      image_url: "/seed-images/random-dusk-train.jpg",
      aspect_ratio: "16/10",
      category: "Random Captures",
      location: "Between Taipei & Hsinchu",
      date_captured: "2026-11-11",
      capture_prompt: "A single warm kitchen light flickered behind the power lines and made me wonder whose dinner I had just passed at 90 km/h.",
      personal_meaning: "We spend so much of life passing illuminated windows we will never step inside.",
      meaning_revealed: 1,
      is_featured: 0,
      created_at: hoursAgo(15),
    },
    {
      id: "22222222-2222-4222-8222-222222222209",
      user_id: users[1].id,
      title: "Ochre Wall & Olive Shade",
      description: "Left outside a shuttered tailor shop during siesta.",
      image_url: "/seed-images/street-bicycle-wall.jpg",
      aspect_ratio: "1/1",
      category: "Street Photography",
      location: "Girona, Spain",
      date_captured: "2026-10-18",
      capture_prompt: "The shadow of the olive branch looked like ink brushed onto sun-baked plaster.",
      personal_meaning: "A small pause in a loud afternoon.",
      meaning_revealed: 0,
      is_featured: 0,
      created_at: hoursAgo(10),
    },
    {
      id: "22222222-2222-4222-8222-222222222210",
      user_id: users[0].id,
      title: "Waiting Room for One",
      description: "Empty studio corner before the movers arrived.",
      image_url: "/seed-images/shadows-empty-chair.jpg",
      aspect_ratio: "3/4",
      category: "Shadows & Light",
      location: "Porto, Portugal",
      date_captured: "2026-11-20",
      capture_prompt: "The blinds turned an ordinary wooden chair into a quiet stage set.",
      personal_meaning: "Emptiness isn't absence—it is space holding its breath for whatever happens next.",
      meaning_revealed: 0,
      is_featured: 0,
      created_at: hoursAgo(5),
    },
  ];

  const insertPhoto = db.prepare(`
    INSERT INTO photographs (
      id, user_id, title, description, image_url, aspect_ratio, category,
      location, date_captured, capture_prompt, personal_meaning, meaning_revealed,
      visibility, is_featured, moderation_status, likes_count, interpretations_count, saves_count,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', ?, 'approved', 0, 0, 0, ?, ?)
  `);

  for (const p of photos) {
    insertPhoto.run(
      p.id,
      p.user_id,
      p.title,
      p.description,
      p.image_url,
      p.aspect_ratio,
      p.category,
      p.location,
      p.date_captured,
      p.capture_prompt,
      p.personal_meaning,
      p.meaning_revealed,
      p.is_featured,
      p.created_at,
      p.created_at
    );
  }

  const interpretations = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      photograph_id: photos[0].id,
      user_id: users[1].id,
      emotion: "Solitude",
      content: "I see someone rehearsing an apology on the stairs—counting the steps just to buy ten more seconds of courage.",
      created_at: hoursAgo(50),
    },
    {
      id: "33333333-3333-4333-8333-333333333302",
      photograph_id: photos[0].id,
      user_id: users[2].id,
      emotion: "Quiet Hope",
      content: "To me it feels uplifting, like stepping out of winter shadow into late-day warmth right at the top landing.",
      created_at: hoursAgo(44),
    },
    {
      id: "33333333-3333-4333-8333-333333333303",
      photograph_id: photos[0].id,
      user_id: users[3].id,
      emotion: "Contemplation",
      content: "The diagonal shadow cuts the frame almost like an hourglass. Whoever is standing there isn't lost—they are listening to the building.",
      created_at: hoursAgo(38),
    },
    {
      id: "33333333-3333-4333-8333-333333333304",
      photograph_id: photos[1].id,
      user_id: users[0].id,
      emotion: "Longing",
      content: "It looks like watching an old friend leave after a conversation you wished had lasted twenty minutes longer.",
      created_at: hoursAgo(41),
    },
    {
      id: "33333333-3333-4333-8333-333333333305",
      photograph_id: photos[1].id,
      user_id: users[3].id,
      emotion: "Warmth",
      content: "Funny—I don't feel lonely looking at this. The steamed glass makes the inside feel deeply sheltered and safe.",
      created_at: hoursAgo(32),
    },
    {
      id: "33333333-3333-4333-8333-333333333306",
      photograph_id: photos[2].id,
      user_id: users[0].id,
      emotion: "Nostalgia",
      content: "It reminds me of childhood Sundays at my uncle's house—waking up late to find everyone already out in the garden, leaving traces of morning behind.",
      created_at: hoursAgo(35),
    },
    {
      id: "33333333-3333-4333-8333-333333333307",
      photograph_id: photos[2].id,
      user_id: users[1].id,
      emotion: "Serenity",
      content: "Half an espresso and an open page feels like the purest definition of unhurried time.",
      created_at: hoursAgo(26),
    },
    {
      id: "33333333-3333-4333-8333-333333333308",
      photograph_id: photos[3].id,
      user_id: users[2].id,
      emotion: "Serenity",
      content: "Like a breath held peacefully. Not emptiness—just enough space to hear your own thoughts without echo.",
      created_at: hoursAgo(28),
    },
    {
      id: "33333333-3333-4333-8333-333333333309",
      photograph_id: photos[5].id,
      user_id: users[1].id,
      emotion: "Warmth",
      content: "Even without seeing a face, you can sense an entire lifetime of care and patience in the posture of those fingers.",
      created_at: hoursAgo(18),
    },
    {
      id: "33333333-3333-4333-8333-333333333310",
      photograph_id: photos[7].id,
      user_id: users[0].id,
      emotion: "Melancholy",
      content: "Dusk from a train always feels like leaving a version of yourself behind at every station you don't get off at.",
      created_at: hoursAgo(9),
    },
    {
      id: "33333333-3333-4333-8333-333333333311",
      photograph_id: photos[9].id,
      user_id: users[2].id,
      emotion: "Wonder",
      content: "The striped shadows look like sheet music waiting for someone to sit down and play it.",
      created_at: hoursAgo(2),
    },
  ];

  const insertInterp = db.prepare(`
    INSERT INTO interpretations (id, photograph_id, user_id, content, emotion, moderation_status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'approved', ?, ?)
  `);
  for (const i of interpretations) {
    insertInterp.run(i.id, i.photograph_id, i.user_id, i.content, i.emotion, i.created_at, i.created_at);
  }

  // Comments
  const insertComment = db.prepare(`
    INSERT INTO comments (id, photograph_id, interpretation_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertComment.run(
    crypto.randomUUID(),
    photos[0].id,
    interpretations[0].id,
    users[0].id,
    "Reading that gave me chills—that hesitation is actually very close to why I raised the camera.",
    hoursAgo(46)
  );
  insertComment.run(
    crypto.randomUUID(),
    photos[1].id,
    interpretations[3].id,
    users[1].id,
    "The steamed glass did half the storytelling for me.",
    hoursAgo(30)
  );

  // Likes
  const likePairs: Array<[string, string]> = [
    [photos[0].id, users[1].id],
    [photos[0].id, users[2].id],
    [photos[0].id, users[3].id],
    [photos[1].id, users[0].id],
    [photos[1].id, users[2].id],
    [photos[2].id, users[0].id],
    [photos[2].id, users[1].id],
    [photos[2].id, users[3].id],
    [photos[3].id, users[0].id],
    [photos[4].id, users[1].id],
    [photos[5].id, users[2].id],
    [photos[7].id, users[0].id],
    [photos[9].id, users[3].id],
  ];
  const insertLike = db.prepare(
    "INSERT INTO likes (id, photograph_id, user_id, created_at) VALUES (?, ?, ?, ?)"
  );
  for (const [pid, uid] of likePairs) {
    insertLike.run(crypto.randomUUID(), pid, uid, hoursAgo(12));
  }

  // Follows
  const insertFollow = db.prepare(
    "INSERT INTO follows (id, follower_id, following_id, created_at) VALUES (?, ?, ?, ?)"
  );
  insertFollow.run(crypto.randomUUID(), users[1].id, users[0].id, hoursAgo(100));
  insertFollow.run(crypto.randomUUID(), users[2].id, users[0].id, hoursAgo(90));
  insertFollow.run(crypto.randomUUID(), users[0].id, users[1].id, hoursAgo(80));
  insertFollow.run(crypto.randomUUID(), users[3].id, users[2].id, hoursAgo(70));

  // Recalculate aggregate counts cleanly
  db.exec(`
    UPDATE photographs SET
      likes_count = (SELECT COUNT(*) FROM likes WHERE likes.photograph_id = photographs.id),
      interpretations_count = (SELECT COUNT(*) FROM interpretations WHERE interpretations.photograph_id = photographs.id AND moderation_status <> 'hidden'),
      saves_count = (SELECT COUNT(*) FROM collection_items WHERE collection_items.photograph_id = photographs.id);
  `);

  // Sample notifications for Elena
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);
  insertNotif.run(
    crypto.randomUUID(),
    users[0].id,
    users[1].id,
    "interpretation",
    photos[0].id,
    interpretations[0].id,
    'marcus_chen shared a Solitude perspective on "Four O\'Clock Landing"',
    hoursAgo(50)
  );
  insertNotif.run(
    crypto.randomUUID(),
    users[0].id,
    users[2].id,
    "interpretation",
    photos[0].id,
    interpretations[1].id,
    'sora_takahashi felt Quiet Hope in "Four O\'Clock Landing"',
    hoursAgo(44)
  );
}
