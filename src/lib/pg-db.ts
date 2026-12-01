import crypto from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "./local-auth";

let poolInstance: Pool | null = null;
let initPromise: Promise<void> | null = null;

export function getPgPool(): Pool {
  if (poolInstance) return poolInstance;
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const useSsl =
    connectionString.includes("oregon-postgres.render.com") ||
    connectionString.includes("render.com") ||
    connectionString.includes("sslmode=require");

  poolInstance = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
  });
  return poolInstance;
}

export async function ensurePgReady(): Promise<Pool> {
  const pool = getPgPool();
  if (!initPromise) {
    initPromise = initAndSeedPg(pool).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return pool;
}

async function initAndSeedPg(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS beyond_the_frame;

    CREATE TABLE IF NOT EXISTS beyond_the_frame.users_auth (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.users_auth(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.profiles (
      id TEXT PRIMARY KEY REFERENCES beyond_the_frame.users_auth(id) ON DELETE CASCADE,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      is_private BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.photographs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL DEFAULT '4/5',
      category TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      date_captured TEXT,
      capture_prompt TEXT NOT NULL,
      personal_meaning TEXT NOT NULL DEFAULT '',
      meaning_revealed BOOLEAN NOT NULL DEFAULT false,
      visibility TEXT NOT NULL DEFAULT 'public',
      is_featured BOOLEAN NOT NULL DEFAULT false,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      likes_count INTEGER NOT NULL DEFAULT 0,
      interpretations_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.interpretations (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      emotion TEXT NOT NULL DEFAULT 'Contemplation',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.comments (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES beyond_the_frame.interpretations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.likes (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(photograph_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.follows (
      id TEXT PRIMARY KEY,
      follower_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.collections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_private BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.collection_items (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES beyond_the_frame.collections(id) ON DELETE CASCADE,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(collection_id, photograph_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.notifications (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      photograph_id TEXT REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES beyond_the_frame.interpretations(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.media_files (
      id TEXT PRIMARY KEY,
      bucket TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(bucket, filename)
    );
  `);

  const countRes = await pool.query<{ count: string }>(
    "SELECT COUNT(*) AS count FROM beyond_the_frame.profiles"
  );
  if (Number(countRes.rows[0]?.count ?? 0) > 0) return;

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

  for (const u of users) {
    await pool.query(
      "INSERT INTO beyond_the_frame.users_auth (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [u.id, u.email, demoPasswordHash, u.created_at]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $8) ON CONFLICT DO NOTHING`,
      [u.id, u.username, u.display_name, u.email, u.bio, u.avatar_url, u.location, u.created_at]
    );
    await pool.query(
      "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, $3, $4, false, $5)",
      [crypto.randomUUID(), u.id, "Saved Moments", "Photographs that stayed with me.", u.created_at]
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
      meaning_revealed: true,
      is_featured: true,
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
      meaning_revealed: false,
      is_featured: true,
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
      meaning_revealed: true,
      is_featured: true,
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
      meaning_revealed: false,
      is_featured: false,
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
      meaning_revealed: true,
      is_featured: false,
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
      meaning_revealed: false,
      is_featured: false,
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
      meaning_revealed: false,
      is_featured: false,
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
      meaning_revealed: true,
      is_featured: false,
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
      meaning_revealed: false,
      is_featured: false,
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
      meaning_revealed: false,
      is_featured: false,
      created_at: hoursAgo(5),
    },
  ];

  for (const p of photos) {
    await pool.query(
      `INSERT INTO beyond_the_frame.photographs (
        id, user_id, title, description, image_url, aspect_ratio, category,
        location, date_captured, capture_prompt, personal_meaning, meaning_revealed,
        visibility, is_featured, moderation_status, likes_count, interpretations_count, saves_count,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'public', $13, 'approved', 0, 0, 0, $14, $14)
      ON CONFLICT DO NOTHING`,
      [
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
      ]
    );
  }

  const interpretations = [
    ["33333333-3333-4333-8333-333333333301", photos[0].id, users[1].id, "Solitude", "I see someone rehearsing an apology on the stairs—counting the steps just to buy ten more seconds of courage.", hoursAgo(50)],
    ["33333333-3333-4333-8333-333333333302", photos[0].id, users[2].id, "Quiet Hope", "To me it feels uplifting, like stepping out of winter shadow into late-day warmth right at the top landing.", hoursAgo(44)],
    ["33333333-3333-4333-8333-333333333303", photos[0].id, users[3].id, "Contemplation", "The diagonal shadow cuts the frame almost like an hourglass. Whoever is standing there isn't lost—they are listening to the building.", hoursAgo(38)],
    ["33333333-3333-4333-8333-333333333304", photos[1].id, users[0].id, "Longing", "It looks like watching an old friend leave after a conversation you wished had lasted twenty minutes longer.", hoursAgo(41)],
    ["33333333-3333-4333-8333-333333333305", photos[1].id, users[3].id, "Warmth", "Funny—I don't feel lonely looking at this. The steamed glass makes the inside feel deeply sheltered and safe.", hoursAgo(32)],
    ["33333333-3333-4333-8333-333333333306", photos[2].id, users[0].id, "Nostalgia", "It reminds me of childhood Sundays at my uncle's house—waking up late to find everyone already out in the garden, leaving traces of morning behind.", hoursAgo(35)],
    ["33333333-3333-4333-8333-333333333307", photos[2].id, users[1].id, "Serenity", "Half an espresso and an open page feels like the purest definition of unhurried time.", hoursAgo(26)],
    ["33333333-3333-4333-8333-333333333308", photos[3].id, users[2].id, "Serenity", "Like a breath held peacefully. Not emptiness—just enough space to hear your own thoughts without echo.", hoursAgo(28)],
    ["33333333-3333-4333-8333-333333333309", photos[5].id, users[1].id, "Warmth", "Even without seeing a face, you can sense an entire lifetime of care and patience in the posture of those fingers.", hoursAgo(18)],
    ["33333333-3333-4333-8333-333333333310", photos[7].id, users[0].id, "Melancholy", "Dusk from a train always feels like leaving a version of yourself behind at every station you don't get off at.", hoursAgo(9)],
    ["33333333-3333-4333-8333-333333333311", photos[9].id, users[2].id, "Wonder", "The striped shadows look like sheet music waiting for someone to sit down and play it.", hoursAgo(2)],
  ] as const;

  for (const [id, pid, uid, emotion, content, createdAt] of interpretations) {
    await pool.query(
      `INSERT INTO beyond_the_frame.interpretations (id, photograph_id, user_id, content, emotion, moderation_status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'approved', $6, $6) ON CONFLICT DO NOTHING`,
      [id, pid, uid, content, emotion, createdAt]
    );
  }

  await pool.query(
    "INSERT INTO beyond_the_frame.comments (id, photograph_id, interpretation_id, user_id, content, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [
      crypto.randomUUID(),
      photos[0].id,
      interpretations[0][0],
      users[0].id,
      "Reading that gave me chills—that hesitation is actually very close to why I raised the camera.",
      hoursAgo(46),
    ]
  );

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
  for (const [pid, uid] of likePairs) {
    await pool.query(
      "INSERT INTO beyond_the_frame.likes (id, photograph_id, user_id, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [crypto.randomUUID(), pid, uid, hoursAgo(12)]
    );
  }

  await pool.query(
    "INSERT INTO beyond_the_frame.follows (id, follower_id, following_id, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
    [crypto.randomUUID(), users[1].id, users[0].id, hoursAgo(100)]
  );
  await pool.query(
    "INSERT INTO beyond_the_frame.follows (id, follower_id, following_id, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
    [crypto.randomUUID(), users[2].id, users[0].id, hoursAgo(90)]
  );
  await pool.query(
    "INSERT INTO beyond_the_frame.follows (id, follower_id, following_id, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
    [crypto.randomUUID(), users[0].id, users[1].id, hoursAgo(80)]
  );

  await pool.query(`
    UPDATE beyond_the_frame.photographs p SET
      likes_count = (SELECT COUNT(*) FROM beyond_the_frame.likes l WHERE l.photograph_id = p.id),
      interpretations_count = (SELECT COUNT(*) FROM beyond_the_frame.interpretations i WHERE i.photograph_id = p.id AND i.moderation_status <> 'hidden'),
      saves_count = (SELECT COUNT(*) FROM beyond_the_frame.collection_items ci WHERE ci.photograph_id = p.id)
  `);

  await pool.query(
    `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
     VALUES ($1, $2, $3, 'interpretation', $4, $5, $6, false, $7)`,
    [
      crypto.randomUUID(),
      users[0].id,
      users[1].id,
      photos[0].id,
      interpretations[0][0],
      'marcus_chen shared a Solitude perspective on "Four O\'Clock Landing"',
      hoursAgo(50),
    ]
  );
}
